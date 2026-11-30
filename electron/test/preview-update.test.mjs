import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const up = require("../lib/preview-update.js");
const { DefaultBrowser, DESKTOP } = require("../lib/default-browser.js");

const rel = (tag, ver, extra = {}) => ({
  tag_name: tag,
  prerelease: true,
  draft: false,
  html_url: `https://github.com/warthog-network/hog-browser/releases/tag/${tag}`,
  assets: [{ name: `hog-chromium-preview_${ver}_amd64.deb` }, { name: `hog-chromium-preview_${ver}_x86_64.AppImage` }],
  ...extra,
});

test("preview versions order previews before the plain release", () => {
  assert.equal(up.compareVersions("0.1.40-preview.3", "0.1.40-preview.2"), 1);
  assert.equal(up.compareVersions("0.1.40-preview.9", "0.1.41-preview.1"), -1);
  assert.equal(up.compareVersions("0.1.40", "0.1.40-preview.9"), 1);
  assert.equal(up.compareVersions("junk", "0.1.40"), 0);
});

test("only newer preview pre-releases count; normal releases and drafts never do", () => {
  const releases = [
    { ...rel("v0.1.41", "0.1.41"), prerelease: false },
    rel("preview-0.1.40-2", "0.1.40-preview.2"),
    rel("preview-0.1.40-5", "0.1.40-preview.5"),
    rel("preview-0.1.40-9", "0.1.40-preview.9", { draft: true }),
    rel("other-0.1.40-8", "0.1.40-preview.8"),
    rel("preview-0.1.40-7", "0.1.40-preview.7", { html_url: "https://evil.example/" }),
  ];
  const best = up.pickUpdate(releases, "0.1.40-preview.3");
  assert.equal(best.version, "0.1.40-preview.5");
  assert.equal(best.tag, "preview-0.1.40-5");
  assert.equal(up.pickUpdate(releases, "0.1.40-preview.5"), null);
  assert.equal(up.pickUpdate(null, "0.1.40-preview.3"), null);
  assert.ok(!up.RELEASES_URL.includes("/latest"));
});

test("default browser: set remembers the previous browser, clear restores it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hogdb-"));
  let current = "hog-browser.desktop";
  const calls = [];
  const runner = async (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === "xdg-settings" && args[0] === "get") return { code: 0, stdout: `${current}\n`, stderr: "" };
    if (cmd === "xdg-settings" && args[0] === "set") current = args[2];
    return { code: 0, stdout: "", stderr: "" };
  };
  const db = new DefaultBrowser(dir, { runner, installed: () => true });
  let p = await db.set();
  assert.equal(p.ok, true);
  assert.equal(p.defaultBrowser, true);
  assert.equal(p.defaultBrowserPrevious, "hog-browser.desktop");
  assert.equal(current, DESKTOP);
  p = await db.clear();
  assert.equal(current, "hog-browser.desktop");
  assert.equal(p.defaultBrowser, false);
  const missing = new DefaultBrowser(dir, { runner, installed: () => false });
  assert.equal((await missing.set()).ok, false);
  assert.equal((await missing.status()).defaultBrowserAvailable, false);
});

test("one-click update: SHA256SUMS, package check, pkexec hand-off", async () => {
  const crypto = await import("node:crypto");
  const { EventEmitter } = await import("node:events");
  const deb = Buffer.from("not really a deb but bytes");
  const hex = crypto.createHash("sha256").update(deb).digest("hex");
  const name = "hog-chromium-preview_0.1.40-preview.5_amd64.deb";
  assert.equal(up.hashFor(`${hex}  ${name}\nffff  other`, name), hex);
  assert.equal(up.hashFor(`${hex} *${name}`, name), hex);
  assert.equal(up.hashFor("junk", name), "");
  assert.equal(up.debianVersion("0.1.40-preview.5"), "0.1.40~preview.5");
  assert.equal(up.canInstallDeb({ isPackaged: false, execPath: "/x" }).ok, false);
  assert.equal(up.canInstallDeb({ isPackaged: true, execPath: "/opt/Hog (Chromium preview)/hog-chromium-preview", env: { APPIMAGE: "/a" } }).ok, false);
  assert.equal(up.canInstallDeb({ isPackaged: true, execPath: "/opt/Hog (Chromium preview)/hog-chromium-preview", env: {}, exists: () => true }).ok, true);

  const base = `${up.DOWNLOAD_PREFIX}preview-0.1.40-5/`;
  const found = { version: "0.1.40-preview.5", deb: name, debUrl: base + name, sumsUrl: `${base}SHA256SUMS` };
  const fetchWith = (sums, body) => async (url) => (url.endsWith("SHA256SUMS") ? new Response(sums) : new Response(body, { headers: { "content-length": String(body.length) } }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hogup-"));
  let progress = 0;
  const file = await up.downloadVerified(found, path.join(dir, "a"), { fetchImpl: fetchWith(`${hex}  ${name}\n`, deb), onProgress: () => (progress += 1) });
  assert.deepEqual(fs.readFileSync(file), deb);
  assert.ok(progress > 0);
  await assert.rejects(up.downloadVerified(found, path.join(dir, "b"), { fetchImpl: fetchWith(`${"0".repeat(64)}  ${name}\n`, deb) }), /does not match/);
  assert.ok(!fs.existsSync(path.join(dir, "b", name)));
  await assert.rejects(up.downloadVerified({ ...found, sumsUrl: "" }, dir, { fetchImpl: fetchWith("", deb) }), /SHA256SUMS/);
  await assert.rejects(up.downloadVerified({ ...found, debUrl: "https://evil.example/x.deb" }, dir, { fetchImpl: fetchWith("", deb) }), /no preview \.deb/);

  const fields = (out) => async () => ({ code: 0, stdout: out, stderr: "" });
  await up.checkDebFields("/x.deb", "0.1.40-preview.5", fields("Package: hog-chromium-preview\nVersion: 0.1.40~preview.5\n"));
  await assert.rejects(up.checkDebFields("/x.deb", "0.1.40-preview.5", fields("Package: hog-browser\nVersion: 0.1.40~preview.5\n")), /not hog-chromium-preview/);
  await assert.rejects(up.checkDebFields("/x.deb", "0.1.40-preview.5", fields("Package: hog-chromium-preview\nVersion: 0.1.40~preview.4\n")), /expected/);

  const calls = [];
  const fakeSpawn = (code, stderr = "") => (cmd, args) => {
    calls.push([cmd, ...args]);
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdout = new EventEmitter();
    setImmediate(() => {
      if (stderr) child.stderr.emit("data", Buffer.from(stderr));
      child.emit("close", code);
    });
    return child;
  };
  const helperThere = () => true;
  const quietEnv = { DISPLAY: ":0", WAYLAND_DISPLAY: "wayland-0", XDG_RUNTIME_DIR: "/run/user/1000" };
  assert.deepEqual(await up.installDeb("/tmp/d/x.deb", fakeSpawn(0), helperThere, quietEnv), { ok: true });
  assert.deepEqual(calls[0], [
    "/usr/bin/systemd-run", "--user", "--pipe", "--wait", "--collect", "--quiet",
    "--setenv=DISPLAY=:0", "--setenv=WAYLAND_DISPLAY=wayland-0", "--setenv=XDG_RUNTIME_DIR=/run/user/1000",
    "/usr/bin/pkexec", up.UPDATE_HELPER, "/tmp/d/x.deb",
  ]);
  assert.match((await up.installDeb("/tmp/d/x.deb", fakeSpawn(126), helperThere, {})).error, /cancelled/);
  assert.match((await up.installDeb("/tmp/d/x.deb", fakeSpawn(126, "pkexec must be setuid root\n"), helperThere, {})).error, /cannot start from inside Hog/);
  assert.match((await up.installDeb("/tmp/d/x.deb", fakeSpawn(127, "Error executing command as another user: Not authorized\n"), helperThere, {})).error, /Not authorized/);
  assert.match((await up.installDeb("/tmp/d/x.deb", fakeSpawn(1, "pkexec must be setuid root\n"), (p) => p === up.UPDATE_HELPER, {})).error, /cannot start from inside Hog/);
  assert.deepEqual(calls.at(-1), ["/usr/bin/pkexec", up.UPDATE_HELPER, "/tmp/d/x.deb"]);
  assert.match((await up.installDeb("/tmp/d/x.deb", fakeSpawn(0), () => false, {})).error, /helper is not installed/);
  assert.equal((await up.installDeb("x.deb", fakeSpawn(0), helperThere, {})).ok, false);
  assert.equal(up.canInstallDeb({
    isPackaged: true,
    execPath: "/opt/Hog (Chromium preview)/hog-chromium-preview",
    env: {},
    exists: (p) => p !== up.UPDATE_HELPER,
  }).ok, false);
});

test("pickUpdate carries the download and SHA256SUMS links", () => {
  const r = rel("preview-0.1.40-5", "0.1.40-preview.5");
  r.assets = [
    { name: "hog-chromium-preview_0.1.40-preview.5_amd64.deb", browser_download_url: `${up.DOWNLOAD_PREFIX}preview-0.1.40-5/hog-chromium-preview_0.1.40-preview.5_amd64.deb` },
    { name: "SHA256SUMS", browser_download_url: `${up.DOWNLOAD_PREFIX}preview-0.1.40-5/SHA256SUMS` },
  ];
  const best = up.pickUpdate([r], "0.1.40-preview.4");
  assert.ok(up.validDownloadUrl(best.debUrl));
  assert.ok(best.sumsUrl.endsWith("/SHA256SUMS"));
});

test("regular Updates section payload: idle, available, busy, installed", () => {
  const version = "0.1.40-preview.7";
  const found = {
    version: "0.1.40-preview.8",
    deb: "hog-chromium-preview_0.1.40-preview.8_amd64.deb",
    url: "https://github.com/warthog-network/hog-browser/releases/tag/preview-0.1.40-8",
  };
  const idle = up.uiPayload({ version, canInstall: { ok: true, why: "" } });
  assert.equal(idle.currentVersion, version);
  assert.equal(idle.updateAvailable, false);
  assert.equal(idle.updateCanInstall, false);
  assert.equal(idle.updateRestart, false);
  assert.match(idle.notice, /Chromium preview 0\.1\.40-preview\.7/);
  assert.equal(idle.releaseUrl, up.RELEASES_PAGE);
  assert.ok(!idle.releaseUrl.endsWith("/latest"));

  const ready = up.uiPayload({ version, found, status: `Preview ${found.version} is available (${found.deb}).`, canInstall: { ok: true, why: "" } });
  assert.equal(ready.updateAvailable, true);
  assert.equal(ready.updateCanInstall, true);
  assert.equal(ready.latestVersion, "0.1.40-preview.8");
  assert.equal(ready.releaseUrl, found.url);
  assert.equal(ready.manualCommand, `sudo apt install ./${found.deb}`);
  assert.match(ready.notice, /Preview 0\.1\.40-preview\.8 is available/);

  const busy = up.uiPayload({ version, found, status: "Downloading… 10%", busy: true, canInstall: { ok: true, why: "" } });
  assert.equal(busy.updateCanInstall, false);
  assert.equal(busy.updateAvailable, true);
  assert.equal(busy.notice, "Downloading… 10%");

  const unpacked = up.uiPayload({ version, found, canInstall: { ok: false, why: "Only the installed .deb can update itself. Download the new build from the release page." } });
  assert.equal(unpacked.updateCanInstall, false);
  assert.equal(unpacked.updateHelperReady, false);
  assert.match(unpacked.updateHelperReason, /installed \.deb/);
  assert.equal(unpacked.updateAvailable, true);

  const done = up.uiPayload({ version, found, status: "Preview 0.1.40-preview.8 is installed. Restart the preview to use it.", installed: true, canInstall: { ok: true, why: "" } });
  assert.equal(done.updateAvailable, false);
  assert.equal(done.updateCanInstall, false);
  assert.equal(done.updateRestart, true);
  assert.equal(done.ok, true);

  const fail = up.uiPayload({ version, error: "GitHub answered 500", canInstall: { ok: true, why: "" } });
  assert.equal(fail.ok, false);
  assert.equal(fail.error, "GitHub answered 500");
});

test("windows preview updates use the NSIS setup, not the .deb", async () => {
  const crypto = await import("node:crypto");
  const { EventEmitter } = await import("node:events");
  const version = "0.1.40-preview.37";
  const name = `hog-chromium-preview_${version}_setup_x64.exe`;
  const debName = `hog-chromium-preview_${version}_amd64.deb`;
  const tag = "preview-0.1.40-37";
  const base = `${up.DOWNLOAD_PREFIX}${tag}/`;
  const release = {
    tag_name: tag,
    prerelease: true,
    draft: false,
    html_url: `https://github.com/warthog-network/hog-browser/releases/tag/${tag}`,
    assets: [
      { name: debName, browser_download_url: base + debName },
      { name, browser_download_url: base + name },
      { name: "SHA256SUMS", browser_download_url: `${base}SHA256SUMS` },
      { name: "SHA256SUMS-windows", browser_download_url: `${base}SHA256SUMS-windows` },
    ],
  };
  const linux = up.pickUpdate([release], "0.1.40-preview.36", "linux");
  assert.equal(linux.deb, debName);
  assert.equal(linux.sumsUrl, `${base}SHA256SUMS`);
  const win = up.pickUpdate([release], "0.1.40-preview.36", "win32");
  assert.equal(win.version, version);
  assert.equal(win.deb, name);
  assert.equal(win.sumsUrl, `${base}SHA256SUMS-windows`);
  assert.equal(up.pickUpdate([release], version, "win32"), null);
  assert.equal(up.canInstallWin({ isPackaged: false, execPath: "hog-chromium-preview.exe", platform: "win32" }).ok, false);
  assert.equal(up.canInstallWin({ isPackaged: true, execPath: "C:\\Apps\\electron.exe", platform: "win32" }).ok, false);
  const installed = path.join("C:\\Apps", "hog-chromium-preview.exe");
  assert.equal(up.canInstall({ isPackaged: true, execPath: installed, platform: "win32" }).ok, true);

  const bytes = Buffer.from("MZ-setup");
  const hex = crypto.createHash("sha256").update(bytes).digest("hex");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hogwin-"));
  const updates = path.join(root, "hog-chromium-preview", "updates");
  fs.mkdirSync(updates, { recursive: true });
  const fetchWith = (sums, body) => async (url) => (String(url).endsWith("SHA256SUMS-windows") ? new Response(sums) : new Response(body, { headers: { "content-length": String(body.length) } }));
  const file = await up.downloadVerified(win, updates, { fetchImpl: fetchWith(`${hex}  ${name}\n`, bytes) });
  assert.equal(path.basename(file), name);
  up.checkWinInstaller(file, version);
  await assert.rejects(async () => up.checkWinInstaller(file, "0.1.40-preview.36"), /expected/);

  const calls = [];
  const fakeSpawn = () => {
    const child = new EventEmitter();
    return (cmd, args) => {
      calls.push([cmd, ...args]);
      return child;
    };
  };
  const exe = path.join(root, "Programs", "hog-chromium-preview.exe");
  const started = await up.installWin(file, exe, fakeSpawn());
  assert.deepEqual(started, { ok: true, quit: true });
  assert.deepEqual(calls[0], [file, "--updated", "/S", "--force-run", `/D=${path.dirname(exe)}`]);
  assert.equal((await up.installWin(path.join(updates, "other.exe"), exe, fakeSpawn())).ok, false);
  assert.equal((await up.installWin(file, path.join(root, "electron.exe"), fakeSpawn())).ok, false);
  const payload = up.uiPayload({ version: "0.1.40-preview.36", found: win, canInstall: { ok: true, why: "" } });
  assert.equal(payload.manualCommand, name);
  assert.equal(payload.updateCanInstall, true);
});

test("preview self-update helper refuses unexpected paths before it can run apt", () => {
  const helper = path.join(path.dirname(new URL(import.meta.url).pathname), "../packaging/hog-preview-self-update");
  const bad = spawnSync(helper, ["/tmp/evil.deb"], { encoding: "utf8" });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /expected updates folder/);
  const shaped = "/home/someone/.local/share/hog-chromium-preview/updates/hog-chromium-preview_0.1.40-preview.15_amd64.deb";
  const blocked = spawnSync(helper, [shaped], { encoding: "utf8" });
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /must run as root/);
});
