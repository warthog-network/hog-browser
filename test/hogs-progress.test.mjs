import assert from "node:assert/strict";
import test from "node:test";
import { hogCardMark, sendProgressText } from "../public/hogs-view.js";

test("a Hog card pulses while files load and glows once they are in", () => {
  assert.deepEqual(hogCardMark("loading"), { state: "loading", label: "Loading files" });
  assert.deepEqual(hogCardMark("ready"), { state: "ready", label: "Files loaded" });
  assert.deepEqual(hogCardMark("error"), { state: "error", label: "Could not load files" });
  assert.equal(hogCardMark("idle").state, "loading");
});

test("folder send progress names the file, the count, and the bytes", () => {
  const counting = sendProgressText({ phase: "count", current: "Movies", filesSeen: 4 });
  assert.equal(counting.name, "Counting files in Movies");
  assert.equal(counting.detail, "4 files so far");
  assert.equal(counting.percent, 0);

  const looking = sendProgressText({ phase: "count", current: "Movies", filesSeen: 0 });
  assert.equal(looking.detail, "Looking through the folder");

  const sending = sendProgressText({
    phase: "send",
    label: "Sending to hog-5",
    current: "Movies/clip.mp4",
    filesDone: 2,
    filesTotal: 12,
    bytesDone: 40 * 1024 * 1024,
    bytesTotal: 887 * 1024 * 1024,
  });
  assert.equal(sending.name, "Movies/clip.mp4");
  assert.equal(sending.detail, "File 3 of 12 · 40.0 MB of 887 MB");
  assert.equal(sending.percent, 5);

  const between = sendProgressText({
    phase: "send",
    label: "Sending to hog-5",
    current: "",
    filesDone: 3,
    filesTotal: 12,
    bytesDone: 50 * 1024 * 1024,
    bytesTotal: 100 * 1024 * 1024,
  });
  assert.equal(between.name, "Sending to hog-5");
  assert.equal(between.detail, "File 3 of 12 · 50.0 MB of 100 MB");
  assert.equal(between.percent, 50);
  assert.equal(sendProgressText(null), null);
});
