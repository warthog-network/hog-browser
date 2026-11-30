import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pythonLaunch, windowsPythonCandidates } = require("../lib/guard.js");

test("an explicit Python interpreter is used as given", () => {
  const launch = pythonLaunch("C:\\Python\\python.exe");
  assert.equal(launch.command, "C:\\Python\\python.exe");
  assert.deepEqual(launch.prefix, []);
});

test("Windows prefers the newest per-user Python over the store stub", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hog-py-"));
  const older = path.join(root, "Programs", "Python", "Python312");
  const newer = path.join(root, "Programs", "Python", "Python313");
  fs.mkdirSync(older, { recursive: true });
  fs.mkdirSync(newer, { recursive: true });
  fs.writeFileSync(path.join(older, "python.exe"), "");
  fs.writeFileSync(path.join(newer, "python.exe"), "");
  const candidates = windowsPythonCandidates(root);
  assert.equal(candidates[0].command, "py");
  assert.deepEqual(candidates[0].prefix, ["-3"]);
  assert.equal(candidates[1].command, path.join(newer, "python.exe"));
  assert.equal(candidates[2].command, path.join(older, "python.exe"));
  assert.equal(candidates.at(-1).command, "python3");
});

test("Linux keeps python3 when no interpreter is named", () => {
  if (process.platform === "win32") return;
  const launch = pythonLaunch("");
  assert.equal(launch.command, "python3");
  assert.deepEqual(launch.prefix, []);
});
