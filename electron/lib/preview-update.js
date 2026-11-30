"use strict";
// Update check for the Chromium preview channel only.
//
// It reads GitHub *pre-releases* tagged "preview-*" that carry a
// hog-chromium-preview_<version>_amd64.deb. The WebKit Hog's updater reads
// /releases/latest, which never returns pre-releases, and rejects drafts and
// pre-releases, so publishing preview builds this way cannot reach it.
// "Install update" (only on the user's click) downloads the .deb and the
// release's SHA256SUMS, checks the hash and the package name/version, then
// hands the file to `pkexec /usr/libexec/hog-preview-self-update` (Ubuntu's
// password prompt). The helper is the only command the polkit policy allows.
// An installed Windows setup instead downloads the matching
// hog-chromium-preview_<version>_setup_x64.exe, checks the same SHA256SUMS,
// and runs that file against the current install folder.
const RELEASES_URL = "https://api.github.com/repos/warthog-network/hog-browser/releases?per_page=30";
const DEB_RE = /^hog-chromium-preview_(\d+\.\d+\.\d+(?:-preview\.\d+)?)_amd64\.deb$/;
const WIN_SETUP_RE = /^hog-chromium-preview_(\d+\.\d+\.\d+(?:-preview\.\d+)?)_setup_x64\.exe$/;
const WIN_EXE = "hog-chromium-preview.exe";
const DOWNLOAD_PREFIX = "https://github.com/warthog-network/hog-browser/releases/download/";
const UPDATE_HELPER = "/usr/libexec/hog-preview-self-update";
// Hog's own process sets no_new_privs, so a pkexec it starts directly is not
// setuid and exits with "pkexec must be setuid root". systemd-run asks the
// user manager to start pkexec, and that process is allowed to be setuid.
const SYSTEMD_RUN = "/usr/bin/systemd-run";
const SESSION_ENV = ["DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS", "XDG_CURRENT_DESKTOP"];
const MAX_DEB = 400 * 1024 * 1024;
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { execFile, spawn } = require("node:child_process");

/** "0.1.40-preview.3" -> [0, 1, 40, 3]; plain "0.1.41" sorts after its previews. */
function parseVersion(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-preview\.(\d+))?$/.exec(String(text || "").trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? Infinity : Number(m[4])];
}

function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 4; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

function sumsAsset(rel, assetName) {
  const assets = Array.isArray(rel && rel.assets) ? rel.assets : [];
  const sums = assets.find((a) => a && a.name === "SHA256SUMS") || null;
  const windows = assets.find((a) => a && a.name === "SHA256SUMS-windows") || null;
  // Published preview releases keep the .deb hash in SHA256SUMS and the
  // setup hash in SHA256SUMS-windows. A Windows update must read the file
  // that names the setup.
  if (/\.exe$/i.test(String(assetName || ""))) return windows || sums;
  return sums || windows;
}

/** Newest preview pre-release newer than current, or null.
 *  Linux looks for the amd64 .deb. Windows looks for the x64 NSIS setup.
 *  Callers that omit platform keep the .deb search the existing tests use. */
function pickUpdate(releases, current, platform = "linux") {
  const assetRe = platform === "win32" ? WIN_SETUP_RE : DEB_RE;
  let best = null;
  for (const rel of Array.isArray(releases) ? releases : []) {
    if (!rel || rel.draft || !rel.prerelease || !/^preview-/.test(String(rel.tag_name || ""))) continue;
    for (const asset of Array.isArray(rel.assets) ? rel.assets : []) {
      const m = assetRe.exec(String(asset && asset.name));
      if (!m) continue;
      if (compareVersions(m[1], current) <= 0) continue;
      if (best && compareVersions(m[1], best.version) <= 0) continue;
      const page = String(rel.html_url || "");
      if (!page.startsWith("https://github.com/warthog-network/hog-browser/releases/")) continue;
      const sums = sumsAsset(rel, asset.name);
      best = {
        version: m[1],
        tag: rel.tag_name,
        url: page,
        deb: asset.name,
        debUrl: String(asset.browser_download_url || ""),
        sumsUrl: sums ? String(sums.browser_download_url || "") : "",
      };
    }
  }
  return best;
}

async function checkPreviewUpdate(current, fetchImpl = fetch, platform = process.platform) {
  const res = await fetchImpl(RELEASES_URL, { headers: { Accept: "application/vnd.github+json", "User-Agent": "hog-chromium-preview" } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return pickUpdate(await res.json(), current, platform);
}

/** "abc..  name" lines -> hash for name (lower-case hex) or "". */
function hashFor(sumsText, name) {
  for (const line of String(sumsText || "").split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line.trim());
    if (m && m[2].trim() === name) return m[1].toLowerCase();
  }
  return "";
}

/** electron-builder writes "0.1.40-preview.3" as Debian "0.1.40~preview.3". */
function debianVersion(version) {
  return String(version).replace("-preview.", "~preview.");
}

function canInstallDeb({ isPackaged, execPath, env = process.env, exists = fs.existsSync } = {}) {
  if (!isPackaged || env.APPIMAGE) return { ok: false, why: "Only the installed .deb can update itself. Download the new build from the release page." };
  if (!String(execPath || "").startsWith("/opt/Hog (Chromium preview)/")) return { ok: false, why: "This copy was not installed from the .deb." };
  if (!exists("/usr/bin/pkexec") || !exists("/usr/bin/apt-get")) return { ok: false, why: "pkexec and apt-get are needed to install updates." };
  if (!exists(UPDATE_HELPER)) return { ok: false, why: "The update helper is not installed yet. Install this build once from the release page, then later updates can use the password prompt." };
  return { ok: true, why: "" };
}

function canInstallWin({ isPackaged, execPath, platform = process.platform } = {}) {
  if (platform !== "win32") return { ok: false, why: "Windows setup updates run on Windows." };
  if (!isPackaged) return { ok: false, why: "Only the installed Windows preview can update itself. Download the new build from the release page." };
  if (path.basename(String(execPath || "")).toLowerCase() !== WIN_EXE) return { ok: false, why: "This copy was not installed from the Windows setup." };
  return { ok: true, why: "" };
}

function canInstall(opts = {}) {
  return (opts.platform || process.platform) === "win32" ? canInstallWin(opts) : canInstallDeb(opts);
}

/** The downloaded setup must sit in the preview's own updates folder. */
function inPreviewUpdatesDir(file) {
  const parts = path.resolve(String(file || "")).split(path.sep).filter(Boolean);
  return parts.at(-2) === "updates" && parts.at(-3) === "hog-chromium-preview";
}

function validDownloadUrl(url) {
  return typeof url === "string" && url.startsWith(DOWNLOAD_PREFIX) && !/[\s"'\\]/.test(url);
}

/** Downloads found.deb into dir and checks it against the release's SHA256SUMS.
 *  -> path of the verified .deb. Throws with a readable message. */
async function downloadVerified(found, dir, { fetchImpl = fetch, onProgress = () => {} } = {}) {
  if (!found || !validDownloadUrl(found.debUrl)) {
    throw new Error(String(found && found.deb || "").endsWith(".exe")
      ? "The release has no preview installer to download."
      : "The release has no preview .deb to download.");
  }
  if (!validDownloadUrl(found.sumsUrl)) throw new Error("The release has no SHA256SUMS, so the download cannot be checked.");
  const headers = { "User-Agent": "hog-chromium-preview" };
  const sumsRes = await fetchImpl(found.sumsUrl, { headers, redirect: "follow" });
  if (!sumsRes.ok) throw new Error(`SHA256SUMS: GitHub answered ${sumsRes.status}`);
  const sums = (await sumsRes.text()).slice(0, 65536);
  const want = hashFor(sums, found.deb);
  if (!want) throw new Error(`SHA256SUMS has no line for ${found.deb}.`);
  const res = await fetchImpl(found.debUrl, { headers, redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`Download: GitHub answered ${res.status}`);
  const total = Number(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
  if (total > MAX_DEB) throw new Error("The download is larger than expected.");
  fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
  const file = path.join(dir, found.deb);
  const out = fs.createWriteStream(file, { flags: "wx", mode: 0o644 });
  const hash = crypto.createHash("sha256");
  let got = 0;
  try {
    for await (const chunk of res.body) {
      got += chunk.length;
      if (got > MAX_DEB) throw new Error("The download is larger than expected.");
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((r) => out.once("drain", r));
      onProgress(got, total);
    }
    await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())));
  } catch (error) {
    out.destroy();
    fs.rmSync(file, { force: true });
    throw error;
  }
  const have = hash.digest("hex");
  if (have !== want) {
    fs.rmSync(file, { force: true });
    throw new Error("The download does not match SHA256SUMS; it was deleted.");
  }
  return file;
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000, ...opts }, (error, stdout, stderr) => resolve({ code: error ? error.code || 1 : 0, stdout: String(stdout || ""), stderr: String(stderr || "") }));
  });
}

/** Package and Version fields of the .deb must be the preview at that version. */
async function checkDebFields(file, version, runner = run) {
  const r = await runner("dpkg-deb", ["-f", file, "Package", "Version"]);
  if (r.code !== 0) throw new Error("The download is not a valid .deb.");
  const fields = Object.fromEntries(r.stdout.split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  if (fields.Package !== "hog-chromium-preview") throw new Error(`The .deb is ${fields.Package || "an unknown package"}, not hog-chromium-preview.`);
  if (fields.Version !== debianVersion(version)) throw new Error(`The .deb is version ${fields.Version}, expected ${debianVersion(version)}.`);
}

function promptFailure(code, output) {
  const text = String(output || "");
  // Exit 126 is also what pkexec uses when it is not setuid. The text wins,
  // so a Hog that still has no_new_privs is not reported as a cancelled prompt.
  if (/must be setuid root/i.test(text)) {
    return "Ubuntu's password prompt cannot start from inside Hog. Install the .deb from the release page in a terminal.";
  }
  if (/No authentication agent/i.test(text) || /textual authentication agent/i.test(text)) {
    return "Ubuntu could not show the password prompt. Install the .deb from the release page in a terminal.";
  }
  if (/Request dismissed/i.test(text) || code === 126) return "The password prompt was cancelled.";
  const last = text.trim().split("\n").filter((l) => l && !/^W:/.test(l)).pop();
  if (last) return last.slice(0, 200);
  if (code === 127) return "The password prompt was not authorized.";
  return `The updater exited with ${code}`;
}

/** Arguments that start pkexec outside Hog, so the setuid bit still applies. */
function installCommand(file, exists = fs.existsSync, env = process.env) {
  const pkexec = ["/usr/bin/pkexec", UPDATE_HELPER, file];
  if (!exists(SYSTEMD_RUN)) return pkexec;
  const cmd = [SYSTEMD_RUN, "--user", "--pipe", "--wait", "--collect", "--quiet"];
  for (const key of SESSION_ENV) {
    const value = env[key];
    if (typeof value === "string" && value && !/[\s\n"'\\]/.test(value)) cmd.push(`--setenv=${key}=${value}`);
  }
  cmd.push(...pkexec);
  return cmd;
}

/** pkexec shows Ubuntu's password prompt; the helper installs the checked .deb. */
function installDeb(file, spawnImpl = spawn, exists = fs.existsSync, env = process.env) {
  return new Promise((resolve) => {
    if (!path.isAbsolute(file) || !file.endsWith(".deb")) return resolve({ ok: false, error: "Bad package path." });
    if (!exists(UPDATE_HELPER)) return resolve({ ok: false, error: "The update helper is not installed. Download the .deb from the release page and install it with apt." });
    let output = "";
    const command = installCommand(file, exists, env);
    const child = spawnImpl(command[0], command.slice(1), { stdio: ["ignore", "pipe", "pipe"] });
    const take = (d) => (output = (output + d).slice(-2000));
    if (child.stdout) child.stdout.on("data", take);
    if (child.stderr) child.stderr.on("data", take);
    child.on("error", (error) => resolve({ ok: false, error: error.message }));
    child.on("close", (code) => {
      if (code === 0) return resolve({ ok: true });
      resolve({ ok: false, error: promptFailure(code, output) });
    });
  });
}

function readMagic(file) {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(2);
    const n = fs.readSync(fd, buf, 0, 2, 0);
    return n === 2 ? buf.toString("ascii") : "";
  } finally {
    fs.closeSync(fd);
  }
}

/** The setup file name must be this preview version, and the bytes must be a Windows program. */
function checkWinInstaller(file, version) {
  const base = path.basename(String(file || ""));
  const m = WIN_SETUP_RE.exec(base);
  if (!m) throw new Error("The download is not the Windows preview setup.");
  if (m[1] !== version) throw new Error(`The setup is version ${m[1]}, expected ${version}.`);
  if (readMagic(file) !== "MZ") throw new Error("The download is not a Windows program.");
}

/** Start the checked NSIS setup. It closes Hog, replaces this install, and reopens it.
 *  /D= is the current install folder and must stay the last argument, unquoted. */
function installWin(file, execPath, spawnImpl = spawn) {
  return new Promise((resolve) => {
    const resolved = path.resolve(String(file || ""));
    if (!inPreviewUpdatesDir(resolved) || !WIN_SETUP_RE.test(path.basename(resolved))) {
      return resolve({ ok: false, error: "Bad installer path." });
    }
    if (readMagic(resolved) !== "MZ") return resolve({ ok: false, error: "The download is not a Windows program." });
    if (path.basename(String(execPath || "")).toLowerCase() !== WIN_EXE) {
      return resolve({ ok: false, error: "This copy was not installed from the Windows setup." });
    }
    const dir = path.dirname(path.resolve(execPath));
    if (!dir || /["\r\n]/.test(dir)) return resolve({ ok: false, error: "The install folder cannot be used." });
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    let child;
    try {
      child = spawnImpl(resolved, ["--updated", "/S", "--force-run", `/D=${dir}`], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        windowsVerbatimArguments: true,
      });
    } catch (error) {
      return done({ ok: false, error: error.message });
    }
    if (child && typeof child.unref === "function") child.unref();
    if (child && typeof child.on === "function") child.on("error", (error) => done({ ok: false, error: error.message }));
    done({ ok: true, quit: true });
  });
}


const RELEASES_PAGE = "https://github.com/warthog-network/hog-browser/releases";

/** Shape expected by the regular Updates section (window.__hogUpdate / paintUpdate). */
function uiPayload({
  version,
  found = null,
  status = "",
  error = "",
  busy = false,
  installed = false,
  canInstall = { ok: false, why: "" },
} = {}) {
  const latest = (found && found.version) || "";
  const available = Boolean(found && found.version) && !installed;
  const helperOk = Boolean(canInstall && canInstall.ok);
  const notice = status || (available
    ? `Preview ${latest} is available (${found.deb}).`
    : `This is the Chromium preview ${version}.`);
  const page = (found && found.url) || RELEASES_PAGE;
  return {
    ok: !error,
    error: error || "",
    notice,
    currentVersion: version || "",
    latestVersion: latest,
    updateAvailable: available,
    releaseUrl: page,
    assetName: (found && found.deb) || "",
    manualCommand: found && found.deb ? (String(found.deb).endsWith(".exe") ? found.deb : `sudo apt install ./${found.deb}`) : "",
    updateCanInstall: Boolean(helperOk && available && !busy),
    updateHelperReady: helperOk,
    updateHelperReason: helperOk ? "" : (canInstall && canInstall.why) || "",
    updateLog: "",
    updateRestart: Boolean(installed),
  };
}

module.exports = {
  RELEASES_URL,
  RELEASES_PAGE,
  DOWNLOAD_PREFIX,
  UPDATE_HELPER,
  SYSTEMD_RUN,
  installCommand,
  parseVersion,
  compareVersions,
  pickUpdate,
  checkPreviewUpdate,
  hashFor,
  debianVersion,
  canInstallDeb,
  canInstallWin,
  canInstall,
  inPreviewUpdatesDir,
  validDownloadUrl,
  downloadVerified,
  checkDebFields,
  checkWinInstaller,
  installDeb,
  installWin,
  uiPayload,
};
