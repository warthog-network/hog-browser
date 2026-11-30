"use strict";
// Talks to guard-bridge.py (Hog's guard.py) over JSON lines. Settings ->
// Containers, Tailscale, Samba, Jellyfin and SSH tabs all go through guard.py,
// exactly like the WebKit shell.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");

function windowsPythonCandidates(localAppData = process.env.LOCALAPPDATA) {
  const candidates = [{ command: "py", prefix: ["-3"] }];
  if (localAppData) {
    const root = path.join(localAppData, "Programs", "Python");
    try {
      const versions = fs.readdirSync(root).filter((entry) => fs.existsSync(path.join(root, entry, "python.exe")));
      versions.sort().reverse();
      for (const entry of versions) {
        candidates.push({ command: path.join(root, entry, "python.exe"), prefix: [] });
      }
    } catch {
      /* no per-user Python install */
    }
  }
  candidates.push({ command: "python", prefix: [] }, { command: "python3", prefix: [] });
  return candidates;
}

function pythonLaunch(explicit) {
  const chosen = explicit || "";
  if (chosen) return { command: chosen, prefix: [] };
  if (process.platform !== "win32") return { command: "python3", prefix: [] };
  const candidates = windowsPythonCandidates();
  for (const candidate of candidates) {
    try {
      const probe = spawnSync(
        candidate.command,
        [...candidate.prefix, "-c", "import sys; raise SystemExit(0 if sys.version_info[0] >= 3 else 1)"],
        { windowsHide: true, timeout: 4000, stdio: "ignore" },
      );
      if (!probe.error && probe.status === 0) return candidate;
    } catch {
      /* try the next interpreter */
    }
  }
  return { command: "python", prefix: [] };
}

class GuardBridge {
  constructor({ root, dataDir, origin, python = process.env.HOG_PYTHON || "", log = console.log }) {
    const launch = pythonLaunch(python);
    this.root = root;
    this.dataDir = dataDir;
    this.origin = origin;
    this.python = launch.command;
    this.pythonPrefix = launch.prefix;
    this.log = log;
    this.child = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  ensure() {
    if (this.child) return this.child;
    const child = spawn(this.python, [...this.pythonPrefix, path.join(this.root, "guard-bridge.py")], {
      cwd: this.root,
      env: { ...process.env, HOG_DATA: this.dataDir, HOG_ORIGIN: this.origin, PYTHONDONTWRITEBYTECODE: "1" },
      stdio: ["pipe", "pipe", "inherit"],
      windowsHide: true,
    });
    this.child = child;
    readline.createInterface({ input: child.stdout }).on("line", (line) => this.onLine(line));
    child.on("error", (error) => {
      this.log(`Hog preview: guard bridge failed: ${error.message}`);
      this.failAll(`Hog could not start ${this.python} for this: ${error.message}`);
      if (this.child === child) this.child = null;
    });
    child.on("exit", () => {
      if (this.child === child) this.child = null;
      this.failAll("Hog's container helper stopped.");
    });
    return child;
  }

  failAll(message) {
    for (const [, entry] of this.pending) entry.onDone({ ok: false, error: message, items: [] });
    this.pending.clear();
  }

  onLine(line) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object" || msg.ready) return;
    const entry = this.pending.get(msg.id);
    if (!entry) return;
    if (msg.done) {
      this.pending.delete(msg.id);
      entry.onDone(msg.payload);
    } else if (entry.onProgress) {
      entry.onProgress(msg.payload);
    }
  }

  send(obj, onDone, onProgress) {
    const id = this.nextId++;
    this.pending.set(id, { onDone, onProgress });
    try {
      this.ensure().stdin.write(`${JSON.stringify({ ...obj, id })}\n`);
    } catch (error) {
      this.pending.delete(id);
      onDone({ ok: false, error: String(error.message || error), items: [] });
    }
  }

  handle(action, name, image, onDone, onProgress) {
    this.send({ action, name, image }, onDone, onProgress);
  }

  useLibrary(rel) {
    this.send({ op: "use_library", rel }, () => {});
  }

  stop() {
    if (this.child) {
      try {
        this.child.stdin.end();
        this.child.kill("SIGTERM");
      } catch {
        /* gone */
      }
      this.child = null;
    }
  }
}

module.exports = { GuardBridge, pythonLaunch, windowsPythonCandidates };
