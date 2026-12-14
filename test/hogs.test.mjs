import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { callRemote, createHogBook, createHogsHandler, remoteHostOk } from "../hogs.mjs";

test("remote hog addresses are tailnet names and 100.x only", () => {
  assert.equal(remoteHostOk("hog-1.tail314642.ts.net"), "hog-1.tail314642.ts.net");
  assert.equal(remoteHostOk("hog-1.tail314642.ts.net:4189"), "hog-1.tail314642.ts.net");
  assert.equal(remoteHostOk("100.72.197.80:4189"), "100.72.197.80");
  assert.equal(remoteHostOk("100.82.142.120"), "100.82.142.120");
  assert.equal(remoteHostOk("hog-1.tail314642.ts.net:80"), "");
  for (const bad of ["", "localhost", "127.0.0.1", "8.8.8.8", "192.168.1.20", "evil.example", "hog.ts.net.evil.com"]) {
    assert.equal(remoteHostOk(bad), "", bad);
  }
});

test("a tailnet name is resolved before the phone port is opened", async () => {
  let seen = null;
  const reply = await callRemote(
    { host: "hog-1.tail314642.ts.net:4189", token: "" },
    { method: "GET", path: "/m/v1/ping" },
    (options, callback) => {
      seen = options;
      const res = new PassThrough();
      res.statusCode = 200;
      queueMicrotask(() => {
        callback(res);
        res.end('{"ok":true}');
      });
      return { on() {}, destroy() {}, end() {} };
    },
    async () => "100.72.197.80",
  );
  assert.equal(reply.status, 200);
  assert.equal(reply.data.ok, true);
  assert.equal(seen.hostname, "100.72.197.80");
  assert.equal(seen.port, 4189);
  assert.equal(seen.headers.host, "hog-1.tail314642.ts.net");
  await assert.rejects(
    () => callRemote({ host: "hog-1.tail314642.ts.net" }, { path: "/m/v1/ping" }, () => {
      throw new Error("should not connect");
    }, async () => "8.8.8.8"),
    /could not find that Tailscale name/,
  );
});

test("the hog list never returns the pairing token", () => {
  const book = createHogBook({ file: join(mkdtempSync(join(tmpdir(), "hog-hogs-")), "hogs.json") });
  const added = book.put({ name: "hog-1", host: "hog-1.tail314642.ts.net", token: "a".repeat(40) });
  assert.equal(added.token, undefined);
  assert.equal(book.list()[0].name, "hog-1");
  assert.equal(book.get(added.id).token, "a".repeat(40));
  book.forget(added.id);
  assert.equal(book.list().length, 0);
});

function jsonReq(method, body) {
  const req = new PassThrough();
  req.method = method;
  req.headers = {};
  if (body !== undefined) req.end(JSON.stringify(body));
  else req.end();
  return req;
}

function jsonRes() {
  const res = new PassThrough();
  const chunks = [];
  res.on("data", (chunk) => chunks.push(chunk));
  res.writeHead = (status, headers) => {
    res.statusCode = status;
    res.headers = headers;
    res.headersSent = true;
  };
  const done = new Promise((resolve) => res.on("finish", () => {
    const raw = Buffer.concat(chunks).toString("utf8");
    let body = raw;
    try { body = raw ? JSON.parse(raw) : {}; } catch { /* a file download is not JSON */ }
    resolve({ status: res.statusCode, body });
  }));
  return { res, done };
}

test("pairing stores the token and the page only gets the name", async () => {
  const book = createHogBook({ file: join(mkdtempSync(join(tmpdir(), "hog-hogs-")), "hogs.json") });
  const calls = [];
  const handle = createHogsHandler({
    book,
    local: { info: async () => ({ name: "hog" }), call: async () => ({ ok: true }), files: async () => {} },
    call: async (hog, opts) => {
      calls.push({ host: hog.host, path: opts.path, origin: opts.headers?.origin, auth: Boolean(hog.token) });
      return { status: 200, data: { ok: true, token: "token-from-the-other-hog-123456", hog: { dnsName: "hog-1.tail314642.ts.net" } } };
    },
  });
  const req = jsonReq("POST", { action: "pair", host: "hog-1.tail314642.ts.net", code: "ABCD-2345" });
  const { res, done } = jsonRes();
  await handle(req, res, new URL("http://127.0.0.1/api/hogs"));
  const reply = await done;
  assert.equal(reply.status, 200);
  assert.equal(reply.body.hog.host, "hog-1.tail314642.ts.net");
  assert.equal(reply.body.hog.token, undefined);
  assert.equal(JSON.stringify(reply.body).includes("token-from-the-other-hog"), false);
  assert.equal(calls[0].path, "/m/v1/pair");
  assert.equal(calls[0].auth, false);
  assert.equal(book.get(reply.body.hog.id).token, "token-from-the-other-hog-123456");
});

test("a file list goes to that computer and a public address is refused", async () => {
  const book = createHogBook({ file: join(mkdtempSync(join(tmpdir(), "hog-hogs-")), "hogs.json") });
  const hog = book.put({ name: "hog-1", host: "100.82.142.120", token: "b".repeat(32) });
  const calls = [];
  const handle = createHogsHandler({
    book,
    local: { info: async () => ({}), call: async () => ({}), files: async () => {} },
    call: async (target, opts) => {
      calls.push({ auth: target.token, path: opts.path, search: opts.search, origin: opts.headers?.origin });
      return { status: 200, data: { ok: true, entries: [] } };
    },
  });
  const req = jsonReq("GET");
  const { res, done } = jsonRes();
  await handle(req, res, new URL(`http://127.0.0.1/api/hogs/${hog.id}/files/list?root=shares&path=`));
  const reply = await done;
  assert.equal(reply.body.ok, true);
  assert.equal(calls[0].path, "/m/v1/files/list");
  assert.equal(calls[0].auth, "b".repeat(32));
  assert.equal(calls[0].origin, undefined);
  assert.match(calls[0].search, /root=shares/);

  const bad = jsonReq("POST", { action: "pair", host: "8.8.8.8", code: "ABCD2345" });
  const refused = jsonRes();
  await handle(bad, refused.res, new URL("http://127.0.0.1/api/hogs"));
  const no = await refused.done;
  assert.equal(no.status, 400);
  assert.match(no.body.error, /Tailscale/);
});

test("this computer's files stay local", async () => {
  const book = createHogBook({ file: join(mkdtempSync(join(tmpdir(), "hog-hogs-")), "hogs.json") });
  let seen = "";
  const handle = createHogsHandler({
    book,
    local: {
      info: async () => ({ name: "hog" }),
      call: async () => ({ ok: true }),
      files: async (_req, res, sub) => {
        seen = sub;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, entries: [{ name: "notes" }] }));
      },
    },
    call: async () => { throw new Error("a remote call"); },
  });
  const { res, done } = jsonRes();
  await handle(jsonReq("GET"), res, new URL("http://127.0.0.1/api/hogs/self/files/list?root=shares"));
  const reply = await done;
  assert.equal(seen, "list");
  assert.equal(reply.body.entries[0].name, "notes");
});

test("a download is streamed and not parsed as JSON", async () => {
  const book = createHogBook({ file: join(mkdtempSync(join(tmpdir(), "hog-hogs-")), "hogs.json") });
  const hog = book.put({ name: "hog-1", host: "hog-1.tail314642.ts.net", token: "c".repeat(32) });
  const handle = createHogsHandler({
    book,
    local: { info: async () => ({}), call: async () => ({}), files: async () => {} },
    pipe: async () => {
      const incoming = new PassThrough();
      incoming.statusCode = 200;
      incoming.headers = { "content-type": "application/octet-stream", "content-length": "4" };
      queueMicrotask(() => incoming.end("hog!"));
      return incoming;
    },
  });
  const { res, done } = jsonRes();
  await handle(jsonReq("GET"), res, new URL(`http://127.0.0.1/api/hogs/${hog.id}/files/raw?root=shares&path=a.txt`));
  const reply = await done;
  assert.equal(reply.status, 200);
  assert.equal(reply.body, "hog!");
});
