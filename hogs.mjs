// Other Hogs, from this browser. Each remote computer is reached the same way
// the phone app is: plain HTTP on its tailnet address, port 4189, with a
// device token from that computer's pairing code. Tokens stay in a mode 0600
// file. The page only ever sees the name and address.
import { randomBytes } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { isIP } from "node:net";
import { dirname } from "node:path";
import { mobileHostAllowed, normalizeCode } from "./mobile.mjs";
import { isTailnetIpv4, isTailnetIpv6 } from "./tailnet.mjs";

export const HOG_API_PORT = 4189;
const MAX_HOGS = 8;
const JSON_LIMIT = 16_000;
const FILE_QUERY = ["root", "path", "dir", "rel", "id", "offset", "total", "q"];
const JSON_GET = new Set(["session", "mining", "containers", "ai"]);
const JSON_POST = new Set(["mining", "containers", "ai"]);
const FILE_GET = new Set(["roots", "list", "search", "info", "raw", "upload"]);
const FILE_POST = new Set(["mkdir", "rename", "trash", "restore", "move", "copy", "upload/cancel"]);

const MAGIC_DNS = "100.100.100.100";

/** Drop a trailing :4189. Any other port is refused. Raw IPv6 is left as-is. */
function splitHostPort(raw) {
  let host = String(raw || "").trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    if (end < 0) return { host: "", port: "" };
    const rest = host.slice(end + 1);
    if (rest && !/^:\d+$/.test(rest)) return { host: "", port: "" };
    return { host: host.slice(1, end), port: rest.slice(1) };
  }
  if (isIP(host) === 6) return { host, port: "" };
  const match = /^(.*):(\d+)$/.exec(host);
  if (!match) return { host, port: "" };
  return { host: match[1], port: match[2] };
}

/** A remote Hog address: a tailnet IP or a *.ts.net name. Never this computer. */
export function remoteHostOk(raw) {
  const split = splitHostPort(raw);
  if (split.port && Number(split.port) !== HOG_API_PORT) return "";
  const host = split.host;
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1") return "";
  if (!mobileHostAllowed(host)) return "";
  return host;
}

/** Ask Tailscale's resolver. This computer's normal DNS does not see *.ts.net. */
export async function resolveTailnetHost(raw, resolveName = resolveMagicName) {
  const name = remoteHostOk(raw);
  if (!name) throw Object.assign(new Error("Use a Tailscale name or a 100.x address."), { status: 400 });
  if (isIP(name)) return { name, address: name };
  let address = "";
  try {
    address = await resolveName(name);
  } catch {
    address = "";
  }
  if (!address || !(isTailnetIpv4(address) || isTailnetIpv6(address))) {
    throw Object.assign(new Error("This Hog could not find that Tailscale name."), { status: 502 });
  }
  return { name, address };
}

async function resolveMagicName(name) {
  const resolver = new Resolver({ timeout: 2500, tries: 1 });
  resolver.setServers([MAGIC_DNS]);
  try {
    const v4 = await resolver.resolve4(name);
    const ip = v4.find((item) => isTailnetIpv4(item));
    if (ip) return ip;
  } catch { /* try the tailnet IPv6 address */ }
  const v6 = await resolver.resolve6(name);
  return v6.find((item) => isTailnetIpv6(item)) || "";
}

function publicHog(item) {
  return {
    id: item.id,
    name: item.name,
    host: item.host,
    port: HOG_API_PORT,
  };
}

export function createHogBook({ file }) {
  function load() {
    try {
      const data = JSON.parse(readFileSync(file, "utf8"));
      const hogs = Array.isArray(data?.hogs) ? data.hogs : [];
      return hogs.filter((item) => item && remoteHostOk(item.host) && typeof item.token === "string" && /^[a-f0-9]{16}$/.test(item.id)).slice(0, MAX_HOGS);
    } catch {
      return [];
    }
  }

  function save(hogs) {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify({ hogs })}\n`, { mode: 0o600 });
    renameSync(tmp, file);
    try { chmodSync(file, 0o600); } catch { /* the write mode is already 0600 */ }
  }

  return {
    list() {
      return load().map(publicHog);
    },
    get(id) {
      return load().find((item) => item.id === id) || null;
    },
    put({ name, host, token }) {
      const cleanHost = remoteHostOk(host);
      if (!cleanHost) throw Object.assign(new Error("Use a Tailscale name or a 100.x address."), { status: 400 });
      if (typeof token !== "string" || token.length < 20 || token.length > 200) {
        throw Object.assign(new Error("That computer did not give a pairing token."), { status: 502 });
      }
      const hogs = load();
      const existing = hogs.find((item) => item.host === cleanHost);
      const row = {
        id: existing?.id || randomBytes(8).toString("hex"),
        name: String(name || cleanHost).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 48) || cleanHost,
        host: cleanHost,
        port: HOG_API_PORT,
        token,
        addedAt: existing?.addedAt || Date.now(),
      };
      const next = [row, ...hogs.filter((item) => item.host !== cleanHost)].slice(0, MAX_HOGS);
      if (!existing && hogs.length >= MAX_HOGS) {
        throw Object.assign(new Error("Eight computers is the limit. Forget one first."), { status: 400 });
      }
      save(next);
      return publicHog(row);
    },
    forget(id) {
      const hogs = load();
      const next = hogs.filter((item) => item.id !== id);
      if (next.length === hogs.length) throw Object.assign(new Error("That computer is not in the list."), { status: 404 });
      save(next);
    },
  };
}

function remoteHeaders(hog, extra = {}) {
  return {
    host: hog.host,
    accept: "application/json",
    ...(hog.token ? { authorization: `Bearer ${hog.token}` } : {}),
    ...extra,
  };
}

function remoteFail(error) {
  const code = error?.code || "";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "ENODATA") {
    return Object.assign(new Error("This Hog could not find that Tailscale name."), { status: 502 });
  }
  if (code === "ECONNREFUSED") {
    return Object.assign(new Error("That computer is on the tailnet, but its phone app is off."), { status: 502 });
  }
  if (code === "ETIMEDOUT" || code === "ECONNRESET") {
    return Object.assign(new Error("That computer did not answer."), { status: 504 });
  }
  return Object.assign(new Error("That computer did not answer."), { status: 502 });
}

/** One JSON call to a remote Hog. No Origin header, so the phone API accepts it. */
export function callRemote(hog, { method = "GET", path, search = "", headers = {}, body = null, timeoutMs = 20_000 } = {}, requestImpl = httpRequest, resolveName) {
  return resolveTailnetHost(hog.host, resolveName).then((target) => new Promise((resolve, reject) => {
    const req = requestImpl({
      hostname: target.address,
      port: HOG_API_PORT,
      method,
      path: `${path}${search || ""}`,
      headers: remoteHeaders({ ...hog, host: target.name }, headers),
      timeout: timeoutMs,
    }, (res) => {
      const chunks = [];
      let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > 2_000_000) {
          req.destroy();
          reject(Object.assign(new Error("That computer sent too much."), { status: 502 }));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        let data = {};
        try {
          data = raw ? JSON.parse(raw) : {};
        } catch {
          data = { ok: false, error: "That computer answered in an unexpected way." };
        }
        resolve({ status: res.statusCode || 0, data });
      });
    });
    req.on("timeout", () => {
      req.destroy();
      reject(Object.assign(new Error("That computer did not answer."), { status: 504 }));
    });
    req.on("error", (error) => reject(remoteFail(error)));
    if (body) req.end(body);
    else req.end();
  }));
}

/** Stream a file upload or download. The browser's Origin header is not forwarded. */
export function pipeRemote(hog, { method, path, search = "", req, timeoutMs = 0 } = {}, requestImpl = httpRequest, resolveName) {
  return resolveTailnetHost(hog.host, resolveName).then((target) => {
    const headers = remoteHeaders({ ...hog, host: target.name });
    if (method !== "GET" && method !== "HEAD") headers["x-hog-files"] = "1";
    const length = req?.headers?.["content-length"];
    const type = req?.headers?.["content-type"];
    if (length) headers["content-length"] = length;
    if (type) headers["content-type"] = type;
    return new Promise((resolve, reject) => {
      const out = requestImpl({
        hostname: target.address,
        port: HOG_API_PORT,
        method,
        path: `${path}${search || ""}`,
        headers,
        timeout: timeoutMs,
      }, (incoming) => resolve(incoming));
      out.on("timeout", () => {
        out.destroy();
        reject(Object.assign(new Error("That computer did not answer."), { status: 504 }));
      });
      out.on("error", (error) => reject(remoteFail(error)));
      if (method === "GET" || method === "HEAD") out.end();
      else req.pipe(out);
    });
  });
}

function cleanSearch(search) {
  const src = new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const out = new URLSearchParams();
  for (const key of FILE_QUERY) {
    const value = src.get(key);
    if (value != null && value.length <= 4096) out.set(key, value);
  }
  const text = out.toString();
  return text ? `?${text}` : "";
}

function sendJson(res, status, body) {
  if (res.headersSent) return;
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > JSON_LIMIT) throw Object.assign(new Error("Request body is too large."), { status: 413 });
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return value && typeof value === "object" ? value : {};
  } catch {
    throw Object.assign(new Error("That request was not JSON."), { status: 400 });
  }
}

function copyResponse(incoming, res) {
  const headers = {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  };
  if (incoming.headers["content-type"]) headers["content-type"] = String(incoming.headers["content-type"]).slice(0, 120);
  if (incoming.headers["content-length"]) headers["content-length"] = incoming.headers["content-length"];
  if (incoming.headers["content-disposition"]) headers["content-disposition"] = String(incoming.headers["content-disposition"]).slice(0, 300);
  res.writeHead(incoming.statusCode || 502, headers);
  if (typeof incoming.pipe === "function") incoming.pipe(res);
  else res.end();
}

async function probe(hog, call) {
  try {
    const reply = await call(hog, { method: "GET", path: "/m/v1/session", timeoutMs: 2500 });
    const name = String(reply.data?.hog?.dnsName || reply.data?.hog?.name || "").trim();
    return {
      online: reply.status === 200 && reply.data?.ok !== false,
      liveName: name.slice(0, 48),
      error: reply.status === 200 ? "" : String(reply.data?.error || "That computer refused the connection.").slice(0, 180),
    };
  } catch (error) {
    return { online: false, liveName: "", error: error instanceof Error ? error.message : "That computer did not answer." };
  }
}

/**
 * /api/hogs. The caller has already checked the local gate cookie.
 * `local.files` serves this computer. `local.call` serves its mining,
 * containers, and chat. Remotes go out over the tailnet.
 */
export function createHogsHandler({ book, local, call = callRemote, pipe = pipeRemote }) {
  return async function handle(req, res, url) {
    const method = String(req.method || "GET").toUpperCase();
    const parts = url.pathname.split("/").filter(Boolean); // api, hogs, id?, ...
    try {
      if (parts.length === 2 && method === "GET") {
        const self = await local.info();
        const rows = [];
        for (const item of book.list()) {
          const full = book.get(item.id);
          const state = await probe(full, call);
          rows.push({ ...item, online: state.online, error: state.error, liveName: state.liveName });
        }
        sendJson(res, 200, { ok: true, self, hogs: rows });
        return;
      }
      if (parts.length === 2 && method === "POST") {
        const body = await readJson(req);
        if (body.action === "forget") {
          book.forget(String(body.id || ""));
          sendJson(res, 200, { ok: true, hogs: book.list() });
          return;
        }
        if (body.action !== "pair") throw Object.assign(new Error("action must be pair or forget."), { status: 400 });
        const host = remoteHostOk(body.host);
        if (!host) throw Object.assign(new Error("Use a Tailscale name or a 100.x address."), { status: 400 });
        const code = normalizeCode(body.code);
        if (code.length !== 8) throw Object.assign(new Error("Enter the 8 character code from that computer."), { status: 400 });
        const reply = await call({ host, token: "" }, {
          method: "POST",
          path: "/m/v1/pair",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code, name: "Hog browser" }),
          timeoutMs: 15_000,
        });
        if (reply.status !== 200 || !reply.data?.token) {
          throw Object.assign(new Error(String(reply.data?.error || "That computer did not accept the code.").slice(0, 180)), { status: reply.status || 502 });
        }
        const named = String(body.name || reply.data?.hog?.dnsName || host).trim();
        const hog = book.put({ name: named, host, token: reply.data.token });
        sendJson(res, 200, { ok: true, hog });
        return;
      }

      const id = parts[2] || "";
      const route = parts.slice(3).join("/");
      if (!route || (id !== "self" && !/^[a-f0-9]{16}$/.test(id))) {
        sendJson(res, 404, { ok: false, error: "Not found" });
        return;
      }
      const file = route.startsWith("files/");
      const sub = file ? route.slice("files/".length) : route;
      if (file) {
        const allowed = method === "GET" || method === "HEAD" ? FILE_GET.has(sub) : method === "PUT" ? sub === "upload" : method === "POST" ? FILE_POST.has(sub) : false;
        if (!allowed) {
          sendJson(res, 404, { ok: false, error: "Not found" });
          return;
        }
      } else if (!((method === "GET" && JSON_GET.has(route)) || (method === "POST" && JSON_POST.has(route)))) {
        sendJson(res, 404, { ok: false, error: "Not found" });
        return;
      }

      if (id === "self") {
        if (file) {
          await local.files(req, res, sub, cleanSearch(url.search));
          return;
        }
        const body = method === "POST" ? await readJson(req) : null;
        sendJson(res, 200, await local.call(method, route, body));
        return;
      }

      const hog = book.get(id);
      if (!hog) {
        sendJson(res, 404, { ok: false, error: "That computer is not in the list. Pair it again." });
        return;
      }
      const search = cleanSearch(url.search);
      if (file && (sub === "raw" || method === "PUT")) {
        const incoming = await pipe(hog, { method, path: `/m/v1/files/${sub}`, search, req });
        copyResponse(incoming, res);
        return;
      }
      let payload = null;
      if (method === "POST") payload = JSON.stringify(await readJson(req));
      const timeoutMs = route === "ai" && method === "POST" ? 130_000 : route === "containers" || route === "mining" ? 95_000 : 20_000;
      const reply = await call(hog, {
        method,
        path: `/m/v1/${route}`,
        search,
        headers: {
          ...(payload ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) } : {}),
          ...(method !== "GET" && method !== "HEAD" ? { "x-hog-files": "1" } : {}),
        },
        body: payload,
        timeoutMs,
      });
      sendJson(res, reply.status >= 400 ? reply.status : 200, reply.data && typeof reply.data === "object" ? reply.data : { ok: false, error: "That computer answered in an unexpected way." });
    } catch (error) {
      const status = Number(error?.status) || 400;
      sendJson(res, status >= 400 && status < 600 ? status : 400, { ok: false, error: error instanceof Error ? error.message : "Request failed" });
    }
  };
}

