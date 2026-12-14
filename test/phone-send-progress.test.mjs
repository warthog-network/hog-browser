import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const src = readFileSync(new URL("../android/app/src/main/assets/web/app.js", import.meta.url), "utf8");
const start = src.indexOf("function size(n)");
const end = src.indexOf("function when(ms)");
const context = {};
vm.runInNewContext(`${src.slice(start, end)}\nthis.size = size;\nthis.sendProgressText = sendProgressText;`, context);

test("phone send progress names the file, the count, and the bytes", () => {
  const counting = context.sendProgressText({ phase: "count", current: "Movies", filesSeen: 2 });
  assert.equal(counting.name, "Counting files in Movies");
  assert.equal(counting.detail, "2 files so far");
  assert.equal(counting.percent, 0);

  const sending = context.sendProgressText({
    phase: "send",
    dest: "hog-1",
    current: "Movies/clip.mp4",
    filesDone: 0,
    filesTotal: 2,
    bytesDone: 40 * 1024 * 1024,
    bytesTotal: 80 * 1024 * 1024,
  });
  assert.equal(sending.name, "Movies/clip.mp4");
  assert.equal(sending.detail, "File 1 of 2 · 40 MB of 80 MB");
  assert.equal(sending.percent, 50);
  assert.equal(context.sendProgressText(null), null);
});

test("the phone page offers Send to and a progress bar", () => {
  assert.match(src, /text: "Send to…"/);
  assert.match(src, /native\.sendTo\(hog\.id, files\.root, rel\)/);
  const html = readFileSync(new URL("../android/app/src/main/assets/web/index.html", import.meta.url), "utf8");
  assert.match(html, /id="files-send"/);
  assert.match(html, /id="hog-load"/);
});
