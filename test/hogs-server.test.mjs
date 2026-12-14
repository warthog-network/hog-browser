import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const base = realpathSync(mkdtempSync(join(tmpdir(), "hog-hogs-srv-")));
const shares = join(base, "hog-shares");
mkdirSync(shares, { recursive: true });
mkdirSync(join(base, "data"), { recursive: true });
writeFileSync(join(shares, "hello.txt"), "hi there");
process.env.HOG_SHARES_DIR = shares;
process.env.HOG_FILES_CONFIG = join(base, "data", "files.json");
process.env.HOG_DATA = join(base, "data");
process.env.HOG_HOGS_CONFIG = join(base, "data", "hogs.json");
process.env.HOG_MOBILE_NO_TAILNET = "1";
const { startServer } = await import("../server.mjs");

function gateFrom(response) {
  const list = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") || ""];
  const match = list.join(";").match(/hog_gate=[^;]+/);
  assert.ok(match, "gate cookie");
  return match[0];
}

test("Hogs API lists this computer and sends a file through the same gate as Files", async () => {
  const server = await startServer(0);
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  try {
    const bare = await fetch(`${origin}/api/hogs`);
    assert.equal(bare.status, 403);
    const page = await fetch(`${origin}/`);
    const html = await page.text();
    assert.match(html, /id="hogs-view"/);
    assert.match(html, /Send files here/);
    assert.match(html, /id="hogs-selbar"/);
    assert.match(html, /id="hogs-progress"/);
    assert.match(html, /id="hogs-progress-label"/);
    assert.match(html, /data-hogs-act="download"/);
    assert.match(html, /data-hogs-act="send"/);
    assert.match(html, /data-hogs-act="trash"/);
    assert.match(html, /id="hogs-sort"/);
    assert.match(html, /Filter this folder/);
    const viewJs = await (await fetch(`${origin}/hogs-view.js`)).text();
    assert.match(viewJs, /export function createHogsView/);
    assert.match(viewJs, /export function sendProgressText/);
    assert.match(viewJs, /export function hogCardMark/);
    assert.match(viewJs, /className = "hogs-dot"/);
    const css = await (await fetch(`${origin}/app.css`)).text();
    assert.match(css, /hogs-dot-pulse/);
    assert.match(css, /data-load="ready"/);
    assert.match(viewJs, /function runFileAction/);
    assert.match(viewJs, /sortEntries/);
    const cookie = gateFrom(page);
    const other = await fetch(`http://localhost:${port}/api/hogs`, { headers: { cookie } });
    assert.equal(other.status, 403);

    const listed = await fetch(`${origin}/api/hogs`, { headers: { cookie } });
    assert.equal(listed.status, 200);
    const body = await listed.json();
    assert.equal(body.ok, true);
    assert.equal(body.hogs.length, 0);
    assert.equal(JSON.stringify(body).includes("token"), false);
    assert.ok(body.self && (body.self.name || body.self.dnsName));

    const files = await fetch(`${origin}/api/hogs/self/files/list?root=shares&path=`, { headers: { cookie, origin } });
    assert.equal(files.status, 200);
    const folder = await files.json();
    assert.deepEqual(folder.entries.map((entry) => entry.name), ["hello.txt"]);

    const blocked = await fetch(`${origin}/api/hogs/self/files/upload?root=shares&dir=&rel=note.txt&id=0123456789abcdef0123456789abcdef&offset=0&total=4`, {
      method: "PUT",
      headers: { cookie, origin, "content-type": "application/octet-stream" },
      body: "hogs",
    });
    assert.equal(blocked.status, 403);
    const sent = await fetch(`${origin}/api/hogs/self/files/upload?root=shares&dir=&rel=note.txt&id=0123456789abcdef0123456789abcdef&offset=0&total=4`, {
      method: "PUT",
      headers: { cookie, origin, "x-hog-files": "1", "content-type": "application/octet-stream" },
      body: "hogs",
    });
    assert.equal(sent.status, 200);
    const raw = await fetch(`${origin}/api/hogs/self/files/raw?root=shares&path=note.txt`, { headers: { cookie, origin } });
    assert.equal(raw.headers.get("content-length"), "4");
    assert.equal(await raw.text(), "hogs");

    const made = await fetch(`${origin}/api/hogs/self/files/mkdir`, {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json", "x-hog-files": "1" },
      body: JSON.stringify({ root: "shares", path: "", name: "box" }),
    });
    assert.equal(made.status, 200);
    const moved = await fetch(`${origin}/api/hogs/self/files/move`, {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json", "x-hog-files": "1" },
      body: JSON.stringify({ root: "shares", paths: ["hello.txt"], dest: { root: "shares", path: "box" } }),
    });
    assert.equal(moved.status, 200);
    assert.equal((await moved.json()).done.length, 1);
    const again = await fetch(`${origin}/api/hogs/self/files/mkdir`, {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json", "x-hog-files": "1" },
      body: JSON.stringify({ root: "shares", path: "", name: "box" }),
    });
    assert.equal(again.status, 409);
    assert.match((await again.json()).error, /already there/);
    const nested = await fetch(`${origin}/api/hogs/self/files/upload?root=shares&dir=&rel=box/inner/note.txt&id=abcdef0123456789abcdef0123456789&offset=0&total=4`, {
      method: "PUT",
      headers: { cookie, origin, "x-hog-files": "1", "content-type": "application/octet-stream" },
      body: "fold",
    });
    assert.equal(nested.status, 200);
    const inside = await fetch(`${origin}/api/hogs/self/files/list?root=shares&path=box/inner`, { headers: { cookie, origin } });
    const nestedList = await inside.json();
    assert.deepEqual(nestedList.entries.map((entry) => entry.name), ["note.txt"]);

    const refused = await fetch(`${origin}/api/hogs`, {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json", "x-hog-files": "1" },
      body: JSON.stringify({ action: "pair", host: "8.8.8.8", code: "ABCD2345" }),
    });
    assert.equal(refused.status, 400);
    const bad = await refused.json();
    assert.equal(bad.token, undefined);
    assert.match(bad.error, /Tailscale/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
