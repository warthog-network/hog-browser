// Other computers on the tailnet, from this browser. Pairing uses the same
// code as the phone app. Files, services, mining, and a question go to the
// computer that is selected.
import { entryKind, filterEntries, formatBytes, formatDate, iconSvg, kindLabel, nameProblem, rangeSelect, selectionSummary, sortEntries, SORT_KEYS } from "./files-core.js";

const CHUNK = 1024 * 1024;

function $(id) {
  return document.getElementById(id);
}

function formatRate(hashrate) {
  const n = Number(hashrate);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} GH/s`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MH/s`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} kH/s`;
  return `${n.toFixed(0)} H/s`;
}

function uploadId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function api(url, { method = "GET", body, headers = {}, soft = false } = {}) {
  const init = { method, credentials: "same-origin", cache: "no-store", headers: { ...headers } };
  if (method !== "GET" && method !== "HEAD") init.headers["x-hog-files"] = "1";
  if (body !== undefined && !(body instanceof Blob) && !ArrayBuffer.isView(body)) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  } else if (body !== undefined) {
    init.body = body;
  }
  const response = await fetch(url, init);
  const type = response.headers.get("content-type") || "";
  if (!type.includes("json")) {
    if (!response.ok) throw new Error(`That computer answered ${response.status}.`);
    return response;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.ok === false && !soft)) throw new Error(data.error || `That computer answered ${response.status}.`);
  return data;
}

export function createHogsView({ openUrl } = {}) {
  let opened = false;
  let wired = false;
  let selected = "self";
  let pane = "files";
  let root = "shares";
  let folder = "";
  let fileSort = "name";
  let fileDir = "asc";
  let fileView = "list";
  let fileFilter = "";
  let fileDeep = false;
  let fileEntries = [];
  let fileTruncated = false;
  let fileSearching = false;
  let fileRootName = "";
  let fileSeq = 0;
  let fileShown = [];
  let picked = new Set();
  let anchor = "";
  let clip = null;
  let dialogResolve = null;
  let dialogReady = false;
  let cardPhase = "loading";
  let viewSeq = 0;
  let selfInfo = { name: "This computer", host: "", ip: "" };
  let machines = [];

  function status(message, error = false) {
    const box = $("hogs-status");
    if (!box) return;
    box.textContent = message || "";
    box.classList.toggle("is-error", Boolean(error));
  }

  function paintProgress(job) {
    const box = $("hogs-progress");
    if (!box) return;
    const view = sendProgressText(job);
    if (!view) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const label = $("hogs-progress-label");
    const detail = $("hogs-progress-detail");
    const fill = $("hogs-progress-fill");
    const track = box.querySelector("[role=progressbar]");
    if (label) label.textContent = view.name;
    if (detail) detail.textContent = view.detail;
    if (fill) fill.style.width = `${view.percent}%`;
    if (track) {
      track.setAttribute("aria-valuenow", String(view.percent));
      track.setAttribute("aria-valuetext", `${view.name}. ${view.detail}`);
    }
  }

  function current() {
    if (selected === "self") return { id: "self", name: selfInfo.dnsName || "This computer", host: selfInfo.dnsName || selfInfo.ip || "This computer" };
    return machines.find((item) => item.id === selected) || null;
  }

  function paintMachines() {
    const list = $("hogs-list");
    if (!list) return;
    list.replaceChildren();
    const rows = [{ id: "self", name: "This computer", host: selfInfo.dnsName || selfInfo.ip || "On this Hog", online: true }, ...machines];
    for (const item of rows) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.id = item.id;
      if (item.id === selected) button.setAttribute("aria-current", "true");
      const name = document.createElement("strong");
      name.textContent = item.liveName || item.name || item.host;
      const meta = document.createElement("small");
      meta.textContent = item.id === "self" ? (selfInfo.dnsName || "Files, services, and mining on this Hog") : `${item.online ? "On the tailnet" : "Not answering"} · ${item.host}`;
      const text = document.createElement("span");
      text.className = "hogs-card-text";
      text.append(name, meta);
      const dot = document.createElement("span");
      dot.className = "hogs-dot";
      dot.setAttribute("aria-hidden", "true");
      if (item.id === selected) {
        const mark = hogCardMark(cardPhase);
        button.dataset.load = mark.state;
        button.setAttribute("aria-busy", mark.state === "loading" ? "true" : "false");
        dot.title = mark.label;
      }
      button.append(text, dot);
      button.addEventListener("click", () => {
        selected = item.id;
        folder = "";
        picked.clear();
        anchor = "";
        clip = null;
        clearFileFilter();
        cardPhase = "loading";
        paintMachines();
        paintHead();
        if (pane === "files") paintFileLoading();
        loadPane().catch((error) => status(error.message, true));
      });
      list.append(button);
    }
    const here = current();
    const forget = $("hogs-forget");
    if (forget) forget.hidden = !here || here.id === "self";
  }

  function paintHead() {
    const here = current();
    const title = $("hogs-title");
    const address = $("hogs-address");
    if (title) title.textContent = here ? (here.liveName || here.name || here.host) : "No computer selected";
    if (address) {
      address.textContent = !here ? "" : here.id === "self"
        ? "Send files or a folder into this Hog, or on to another computer."
        : here.host;
    }
  }

  function showPane(next) {
    pane = next;
    for (const name of ["files", "services", "mining", "ask"]) {
      const box = $(`hogs-${name}`);
      if (box) box.hidden = name !== next;
      const tab = document.querySelector(`[data-hogs-pane="${name}"]`);
      if (tab) tab.setAttribute("aria-selected", name === next ? "true" : "false");
    }
  }

  function clearFileFilter() {
    fileFilter = "";
    const input = $("hogs-filter");
    if (input) input.value = "";
  }

  function entryPath(entry) {
    if (entry.dir !== undefined) return entry.dir ? `${entry.dir}/${entry.name}` : entry.name;
    return folder ? `${folder}/${entry.name}` : entry.name;
  }

  function openFolder(entry) {
    folder = entryPath(entry);
    picked.clear();
    anchor = "";
    clearFileFilter();
    loadFiles().catch((error) => status(error.message, true));
  }

  function loadFilePrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem("hog-hogs-file-prefs") || "{}");
      if (SORT_KEYS.includes(saved.sort)) fileSort = saved.sort;
      if (saved.dir === "asc" || saved.dir === "desc") fileDir = saved.dir;
      if (saved.view === "list" || saved.view === "grid") fileView = saved.view;
    } catch { /* keep the defaults */ }
  }

  function saveFilePrefs() {
    localStorage.setItem("hog-hogs-file-prefs", JSON.stringify({ sort: fileSort, dir: fileDir, view: fileView }));
  }

  function setFileSort(key, dir) {
    if (!SORT_KEYS.includes(key)) return;
    fileSort = key;
    if (dir === "asc" || dir === "desc") fileDir = dir;
    saveFilePrefs();
    paintFiles();
  }

  function thumb(entry, size) {
    const kind = entryKind(entry);
    const box = document.createElement("span");
    box.className = `fx-thumb fx-thumb-${size} fx-kind-${kind}`;
    const icon = document.createElement("span");
    icon.className = `fx-icon fx-kind-${kind}`;
    icon.innerHTML = iconSvg(kind);
    box.append(icon);
    return box;
  }

  function chosen() {
    return fileShown.filter((entry) => picked.has(entryPath(entry)));
  }

  function sendTargets(here) {
    const targets = [];
    if (here.id !== "self") targets.push({ id: "self", label: "This computer" });
    for (const hog of machines) {
      if (hog.id === here.id) continue;
      targets.push({ id: hog.id, label: hog.liveName || hog.name || hog.host });
    }
    return targets;
  }

  function paintSelection() {
    const bar = $("hogs-selbar");
    const here = current();
    const items = chosen();
    if (bar) {
      const empty = items.length === 0;
      bar.classList.toggle("is-empty", empty);
      bar.setAttribute("aria-hidden", empty ? "true" : "false");
      const count = $("hogs-sel-count");
      if (count) count.textContent = selectionSummary(items);
      const one = items.length === 1;
      const files = items.some((entry) => entry.type === "file");
      const targets = here ? sendTargets(here) : [];
      bar.querySelectorAll("[data-hogs-act]").forEach((button) => {
        const act = button.dataset.hogsAct;
        button.hidden = (act === "open" || act === "rename") ? !one : act === "download" ? !files : act === "send" ? targets.length === 0 : false;
      });
    }
    document.querySelectorAll("#hogs-entries .fx-item").forEach((item) => {
      const entry = fileShown[Number(item.dataset.index)];
      const on = Boolean(entry && picked.has(entryPath(entry)));
      item.setAttribute("aria-selected", on ? "true" : "false");
      const check = item.querySelector(".fx-check");
      if (check) check.checked = on;
    });
    const box = $("hogs-clip");
    if (box) {
      const same = Boolean(clip && here && clip.hogId === here.id && clip.root === root);
      box.hidden = !same;
      const text = $("hogs-clip-text");
      if (same && text) text.textContent = `${clip.paths.length} item${clip.paths.length === 1 ? "" : "s"} ${clip.mode === "cut" ? "to move" : "to copy"}.`;
    }
  }

  function selectEntry(entry, event) {
    const key = entryPath(entry);
    const order = fileShown.map((item) => entryPath(item));
    if (event.shiftKey && anchor) picked = new Set(rangeSelect(order, anchor, key));
    else if (event.metaKey || event.ctrlKey) {
      if (picked.has(key)) picked.delete(key);
      else picked.add(key);
      anchor = key;
    } else {
      picked = new Set([key]);
      anchor = key;
    }
    paintSelection();
  }

  function markLoading() {
    const token = ++viewSeq;
    cardPhase = "loading";
    paintMachines();
    return token;
  }

  function markDone(token, phase) {
    if (token !== viewSeq) return;
    cardPhase = phase;
    paintMachines();
  }

  function paintFileLoading() {
    const list = $("hogs-entries");
    const empty = $("hogs-empty");
    const label = $("hogs-path");
    const paneBox = $("hogs-pane");
    fileShown = [];
    if (list) list.replaceChildren();
    if (empty) {
      empty.hidden = false;
      empty.textContent = "Loading files…";
    }
    if (label) label.textContent = "Loading files…";
    if (paneBox) paneBox.setAttribute("aria-busy", "true");
    paintSelection();
  }

  function paintFiles() {
    const here = current();
    const list = $("hogs-entries");
    const paneBox = $("hogs-pane");
    const empty = $("hogs-empty");
    if (!here || !list || !paneBox) return;
    paneBox.removeAttribute("aria-busy");
    const shown = sortEntries(fileSearching ? fileEntries : filterEntries(fileEntries, fileFilter), fileSort, fileDir);
    fileShown = shown;
    const alive = new Set(shown.map((entry) => entryPath(entry)));
    for (const key of [...picked]) if (!alive.has(key)) picked.delete(key);
    paneBox.classList.toggle("is-list", fileView === "list");
    paneBox.classList.toggle("is-grid", fileView === "grid");
    const head = $("hogs-list-head");
    if (head) head.hidden = fileView !== "list";
    const sortBox = $("hogs-sort");
    if (sortBox) sortBox.value = fileSort;
    const dirButton = $("hogs-dir");
    if (dirButton) {
      dirButton.textContent = fileDir === "desc" ? "↑" : "↓";
      dirButton.title = fileDir === "desc" ? "Descending. Click for ascending." : "Ascending. Click for descending.";
    }
    document.querySelectorAll("[data-hogs-view]").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.hogsView === fileView ? "true" : "false");
    });
    document.querySelectorAll("#hogs-list-head [data-fx-sort]").forEach((cell) => {
      cell.classList.toggle("is-sorted", cell.dataset.fxSort === fileSort);
      cell.dataset.dir = cell.dataset.fxSort === fileSort ? fileDir : "";
    });
    list.replaceChildren();
    shown.forEach((entry, index) => {
      const item = document.createElement("div");
      item.className = fileView === "grid" ? "fx-item fx-tile" : "fx-item";
      item.dataset.index = String(index);
      item.title = entry.name;
      item.setAttribute("role", "option");
      if (entry.type === "dir") item.classList.add("is-dir");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "fx-check";
      check.tabIndex = -1;
      check.setAttribute("aria-label", `Select ${entry.name}`);
      const name = document.createElement("span");
      name.className = "fx-name";
      name.append(thumb(entry, fileView === "grid" ? "big" : "small"));
      const text = document.createElement("span");
      text.className = "fx-name-text";
      const title = document.createElement("span");
      title.className = fileView === "grid" ? "fx-tile-name" : "fx-title";
      title.textContent = entry.name;
      text.append(title);
      if (entry.dir !== undefined) {
        const where = document.createElement("span");
        where.className = "fx-sub";
        where.textContent = entry.dir ? `in ${entry.dir}` : "in this folder";
        text.append(where);
      }
      name.append(text);
      if (fileView === "grid") {
        const meta = document.createElement("span");
        meta.className = "fx-tile-meta";
        meta.textContent = entry.type === "file" ? formatBytes(entry.size) : kindLabel(entry);
        const where = text.querySelector(".fx-sub");
        item.append(check, name.firstChild, title);
        if (where) item.append(where);
        item.append(meta);
      } else {
        const kind = document.createElement("span");
        kind.className = "fx-col fx-type";
        kind.textContent = kindLabel(entry);
        const size = document.createElement("span");
        size.className = "fx-col fx-size";
        size.textContent = entry.type === "file" ? formatBytes(entry.size) : "—";
        const when = document.createElement("span");
        when.className = "fx-col fx-when";
        when.textContent = formatDate(entry.mtime);
        item.append(check, name, kind, size, when);
      }
      item.addEventListener("click", (event) => {
        if (event.detail > 1) {
          if (entry.type === "dir") openFolder(entry);
          else downloadItems([entry]);
          return;
        }
        selectEntry(entry, event);
      });
      list.append(item);
    });
    if (empty) {
      empty.hidden = shown.length > 0;
      empty.textContent = fileFilter.trim() ? "Nothing matches that filter." : "This folder is empty.";
    }
    const label = $("hogs-path");
    if (label) {
      const base = fileRootName ? `${fileRootName}${folder ? ` / ${folder}` : ""}` : (folder || "hog-shares");
      const counts = `${shown.length} item${shown.length === 1 ? "" : "s"}`;
      label.textContent = `${base} · ${counts}${fileTruncated ? " · list cut off" : ""}`;
    }
    paintSelection();
  }

  async function loadFiles() {
    const here = current();
    if (!here) return;
    const seq = ++fileSeq;
    const token = markLoading();
    paintFileLoading();
    try {
      const roots = await api(`/api/hogs/${here.id}/files/roots`);
      if (seq !== fileSeq) return;
      const place = (roots.roots || []).find((item) => item.id === root) || (roots.roots || [])[0];
      root = place?.id || "shares";
      const query = fileDeep && fileFilter.trim();
      const data = await api(`/api/hogs/${here.id}/files/${query ? "search" : "list"}?${new URLSearchParams({ root, path: folder, ...(query ? { q: fileFilter.trim() } : {}) })}`);
      if (seq !== fileSeq) return;
      folder = data.path || "";
      fileEntries = Array.isArray(data.entries) ? data.entries : [];
      fileTruncated = Boolean(data.truncated);
      fileSearching = Boolean(query);
      fileRootName = data.rootName || "";
      paintFiles();
      markDone(token, "ready");
    } catch (error) {
      if (seq !== fileSeq) return;
      markDone(token, "error");
      const empty = $("hogs-empty");
      if (empty) {
        empty.hidden = false;
        empty.textContent = "Could not load these files.";
      }
      const label = $("hogs-path");
      if (label) label.textContent = "Could not load these files.";
      throw error;
    }
  }

  async function putChunk(id, rootId, dir, name, idToken, offset, total, bytes) {
    const params = new URLSearchParams({
      root: rootId, dir, rel: name, id: idToken, offset: String(offset), total: String(total),
    });
    await api(`/api/hogs/${id}/files/upload?${params}`, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: bytes,
    });
  }

  async function uploadOne(id, dir, file, rel = file.name) {
    const token = uploadId();
    const label = rel.split("/").pop() || file.name;
    let offset = 0;
    if (!file.size) {
      await putChunk(id, root, dir, rel, token, 0, 0, new Uint8Array());
      return;
    }
    while (offset < file.size) {
      const end = Math.min(file.size, offset + CHUNK);
      status(`Sending ${label}… ${formatBytes(offset)} of ${formatBytes(file.size)}`);
      await putChunk(id, root, dir, rel, token, offset, file.size, file.slice(offset, end));
      offset = end;
    }
  }

  async function makeDir(hogId, rootId, parent, name) {
    try {
      await api(`/api/hogs/${hogId}/files/mkdir`, { method: "POST", body: { root: rootId, path: parent, name } });
    } catch (error) {
      if (!/already there/i.test(error.message || "")) throw error;
    }
  }

  async function ensureParents(hogId, rootId, base, rel) {
    const parts = rel.split("/").slice(0, -1);
    let parent = base;
    for (const name of parts) {
      await makeDir(hogId, rootId, parent, name);
      parent = parent ? `${parent}/${name}` : name;
    }
  }

  async function sendPicked(here, items) {
    let sent = 0;
    let skipped = 0;
    for (const item of items) {
      const rel = safeRel(item.rel);
      if (!rel) {
        skipped += 1;
        continue;
      }
      if (rel.includes("/")) await ensureParents(here.id, root, folder, rel);
      await uploadOne(here.id, folder, item.file, rel);
      sent += 1;
    }
    if (!sent) throw new Error(skipped ? "Nothing in that folder could be sent." : "Nothing to send.");
    const extra = skipped ? ` ${skipped} names were skipped.` : "";
    const asFolder = items.some((item) => String(item.rel || "").includes("/"));
    status(asFolder ? `Sent ${sent} file${sent === 1 ? "" : "s"} from the folder.${extra}` : (sent === 1 ? `Sent ${items[0].file.name}.` : `Sent ${sent} files.`));
  }

  function closeDialog(value) {
    const resolve = dialogResolve;
    if (!resolve) return;
    dialogResolve = null;
    dialogReady = false;
    const back = $("hogs-dialog-back");
    if (back) back.hidden = true;
    resolve(value);
  }

  function openDialog({ title, text, ok, input = false, value = "", choices = null }) {
    if (dialogResolve) closeDialog(null);
    const form = $("hogs-dialog");
    $("hogs-dialog-title").textContent = title;
    $("hogs-dialog-text").textContent = text;
    $("hogs-dialog-ok").textContent = ok;
    $("hogs-dialog-error").textContent = "";
    const field = $("hogs-dialog-input");
    const choiceBox = $("hogs-dialog-choices");
    field.hidden = !input;
    field.value = input ? value : "";
    choiceBox.hidden = !choices;
    choiceBox.replaceChildren();
    form.dataset.needsChoice = choices ? "1" : "";
    if (choices) {
      for (const choice of choices) {
        const label = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "hogs-dest";
        radio.value = choice.id;
        radio.addEventListener("change", () => {
          if (dialogReady) $("hogs-dialog-ok").disabled = false;
        });
        label.append(radio, document.createTextNode(choice.label));
        choiceBox.append(label);
      }
    }
    return new Promise((resolve) => {
      dialogReady = false;
      $("hogs-dialog-ok").disabled = true;
      $("hogs-dialog-back").hidden = false;
      dialogResolve = resolve;
      if (input) field.focus();
      else $("hogs-dialog-cancel").focus();
      setTimeout(() => {
        if (dialogResolve !== resolve) return;
        dialogReady = true;
        $("hogs-dialog-ok").disabled = Boolean(choices) && !choiceBox.querySelector("input:checked");
      }, 400);
    });
  }

  function hogLabel(id) {
    if (id === "self") return "this computer";
    const hog = machines.find((item) => item.id === id);
    return hog?.liveName || hog?.name || hog?.host || "that computer";
  }

  function downloadItems(items) {
    const here = current();
    const files = (items || []).filter((entry) => entry.type === "file");
    if (!here || !files.length) {
      status("Folders cannot be downloaded as one file. Open the folder and select the files inside.", true);
      return;
    }
    files.forEach((entry, index) => {
      setTimeout(() => {
        const link = document.createElement("a");
        link.href = `/api/hogs/${here.id}/files/raw?${new URLSearchParams({ root, path: entryPath(entry) })}`;
        link.download = entry.name;
        link.rel = "noopener";
        document.body.append(link);
        link.click();
        link.remove();
      }, index * 400);
    });
    status(files.length === 1 ? `Downloading ${files[0].name} onto this computer…` : `Downloading ${files.length} files onto this computer…`);
  }

  async function pipeFile(fromId, fromRoot, fromPath, toId, toRoot, toDir, name, onProgress) {
    const res = await fetch(`/api/hogs/${fromId}/files/raw?${new URLSearchParams({ root: fromRoot, path: fromPath })}`, { credentials: "same-origin" });
    if (!res.ok || !res.body) throw new Error("Could not read that file.");
    const total = Number(res.headers.get("content-length"));
    if (!Number.isFinite(total) || total < 0) throw new Error("That file did not say how big it is.");
    const reader = res.body.getReader();
    const token = uploadId();
    let offset = 0;
    const pending = [];
    const flush = async () => {
      const size = pending.reduce((sum, part) => sum + part.length, 0);
      const bytes = new Uint8Array(size);
      let at = 0;
      for (const part of pending) {
        bytes.set(part, at);
        at += part.length;
      }
      pending.length = 0;
      await putChunk(toId, toRoot, toDir, name, token, offset, total, bytes);
      offset += bytes.length;
      if (onProgress) onProgress(offset, total);
    };
    while (true) {
      const step = await reader.read();
      if (step.done) break;
      pending.push(step.value);
      if (pending.reduce((sum, part) => sum + part.length, 0) >= CHUNK) await flush();
    }
    if (pending.length || total === 0) await flush();
    return total;
  }

  async function countTree(id, rootId, path, tally, job) {
    const data = await api(`/api/hogs/${id}/files/list?${new URLSearchParams({ root: rootId, path })}`);
    if (data.truncated) tally.cut = true;
    for (const entry of data.entries || []) {
      if (nameProblem(entry.name)) {
        tally.skipped += 1;
        continue;
      }
      const child = path ? `${path}/${entry.name}` : entry.name;
      if (entry.type === "dir") await countTree(id, rootId, child, tally, job);
      else if (entry.type === "file") {
        tally.files += 1;
        tally.bytes += Number(entry.size) || 0;
        if (job) {
          job.filesSeen = tally.files;
          job.current = child;
          paintProgress(job);
        }
      } else tally.skipped += 1;
    }
  }

  function noteFileProgress(job, sent, total) {
    const expected = job.expected || 0;
    if (total !== expected) {
      job.bytesTotal += total - expected;
      job.expected = total;
    }
    job.bytesDone = job.finishedBytes + sent;
    paintProgress(job);
  }

  async function copyNode(fromId, fromRoot, fromPath, toId, toRoot, toDir, name, job, display = name) {
    let listed = null;
    try {
      listed = await api(`/api/hogs/${fromId}/files/list?${new URLSearchParams({ root: fromRoot, path: fromPath })}`);
    } catch (error) {
      if (!/file, not a folder|not there/i.test(error.message || "")) throw error;
    }
    if (listed && Array.isArray(listed.entries)) {
      await makeDir(toId, toRoot, toDir, name);
      const next = toDir ? `${toDir}/${name}` : name;
      for (const entry of listed.entries) {
        if (nameProblem(entry.name)) {
          if (job) job.skipped = (job.skipped || 0) + 1;
          continue;
        }
        const child = `${fromPath}/${entry.name}`;
        const shown = `${display}/${entry.name}`;
        if (entry.type === "dir") await copyNode(fromId, fromRoot, child, toId, toRoot, next, entry.name, job, shown);
        else if (entry.type === "file") {
          if (job) {
            job.current = shown;
            job.expected = Number(entry.size) || 0;
            paintProgress(job);
          }
          const total = await pipeFile(fromId, fromRoot, child, toId, toRoot, next, entry.name, job ? (sent, size) => noteFileProgress(job, sent, size) : null);
          if (job) {
            job.finishedBytes += total;
            job.bytesDone = job.finishedBytes;
            job.filesDone += 1;
            job.current = "";
            job.expected = 0;
            paintProgress(job);
          }
        } else if (job) job.skipped = (job.skipped || 0) + 1;
      }
      if (listed.truncated && job) job.cut = true;
      return;
    }
    if (job) {
      job.current = display;
      paintProgress(job);
    }
    const total = await pipeFile(fromId, fromRoot, fromPath, toId, toRoot, toDir, name, job ? (sent, size) => noteFileProgress(job, sent, size) : null);
    if (job) {
      job.finishedBytes += total;
      job.bytesDone = job.finishedBytes;
      job.filesDone += 1;
      job.current = "";
      job.expected = 0;
      paintProgress(job);
    }
  }

  async function transferHere(job) {
    try {
      const data = await api(`/api/hogs/${job.hogId}/files/${job.mode === "copy" ? "copy" : "move"}`, {
        method: "POST",
        body: { root: job.root, paths: job.paths, dest: { root: job.root, path: folder } },
      });
      const done = (data.done || []).length;
      status(`${job.mode === "copy" ? "Copied" : "Moved"} ${done} item${done === 1 ? "" : "s"}.`);
      return;
    } catch (error) {
      if (error.message !== "Not found") throw error;
    }
    for (const path of job.paths) await copyNode(job.hogId, job.root, path, job.hogId, job.root, folder, path.split("/").pop());
    if (job.mode === "cut") await api(`/api/hogs/${job.hogId}/files/trash`, { method: "POST", body: { root: job.root, paths: job.paths } });
    status(`${job.mode === "copy" ? "Copied" : "Moved"} ${job.paths.length} item${job.paths.length === 1 ? "" : "s"}.`);
  }

  async function runFileAction(act) {
    const here = current();
    const items = chosen();
    if (!here || !items.length) return;
    try {
      if (act === "open") {
        const entry = items[0];
        if (entry.type === "dir") openFolder(entry);
        else downloadItems([entry]);
        return;
      }
      if (act === "download") {
        downloadItems(items);
        return;
      }
      if (act === "cut" || act === "copy") {
        clip = { mode: act, hogId: here.id, root, paths: items.map((entry) => entryPath(entry)) };
        status(`${items.length} item${items.length === 1 ? "" : "s"} ${act === "cut" ? "cut" : "copied"}. Open a folder and paste.`);
        paintSelection();
        return;
      }
      if (act === "clear") {
        picked.clear();
        anchor = "";
        paintSelection();
        return;
      }
      if (act === "rename") {
        const entry = items[0];
        const name = await openDialog({ title: "Rename", text: entry.name, ok: "Rename", input: true, value: entry.name });
        if (!name || name === entry.name) return;
        const problem = nameProblem(name);
        if (problem) throw new Error(problem);
        await api(`/api/hogs/${here.id}/files/rename`, { method: "POST", body: { root, path: entryPath(entry), name } });
        picked = new Set([folder ? `${folder}/${name}` : name]);
        await loadFiles();
        status(`Renamed to ${name}.`);
        return;
      }
      if (act === "trash") {
        const paths = items.map((entry) => entryPath(entry));
        const data = await api(`/api/hogs/${here.id}/files/trash`, { method: "POST", body: { root, paths } });
        const ids = (data.done || []).map((item) => item.id);
        const hogId = here.id;
        const rootId = root;
        picked.clear();
        await loadFiles();
        status(`Moved ${ids.length} item${ids.length === 1 ? "" : "s"} to Trash.`);
        const box = $("hogs-status");
        const undo = document.createElement("button");
        undo.type = "button";
        undo.className = "tiny";
        undo.textContent = "Undo";
        undo.addEventListener("click", () => {
          undo.disabled = true;
          api(`/api/hogs/${hogId}/files/restore`, { method: "POST", body: { root: rootId, ids } })
            .then(() => loadFiles())
            .then(() => status("Restored."))
            .catch((error) => status(error.message === "Not found" ? "That Hog cannot undo a delete from here." : error.message, true));
        });
        if (box) box.append(" ", undo);
        return;
      }
      if (act === "send") {
        const targets = sendTargets(here);
        if (!targets.length) return;
        const to = await openDialog({
          title: "Send to another computer?",
          text: `${selectionSummary(items)} will be copied into that computer's hog-shares.`,
          ok: "Send",
          choices: targets,
        });
        if (!to) return;
        const job = {
          phase: "count",
          label: `Sending to ${hogLabel(to)}`,
          current: items.length === 1 ? items[0].name : `${items.length} items`,
          filesSeen: 0,
          filesDone: 0,
          filesTotal: 0,
          bytesDone: 0,
          bytesTotal: 0,
          finishedBytes: 0,
          expected: 0,
          skipped: 0,
          cut: false,
        };
        paintProgress(job);
        status("");
        for (const entry of items) {
          if (entry.type === "file") {
            job.filesTotal += 1;
            job.bytesTotal += Number(entry.size) || 0;
          } else if (entry.type === "dir") {
            job.current = entry.name;
            paintProgress(job);
            const tally = { files: 0, bytes: 0, cut: false, skipped: 0 };
            await countTree(here.id, root, entryPath(entry), tally, job);
            job.filesTotal += tally.files;
            job.bytesTotal += tally.bytes;
            job.cut = job.cut || tally.cut;
          }
        }
        job.phase = "send";
        job.current = "";
        job.filesSeen = 0;
        paintProgress(job);
        for (const entry of items) {
          if (entry.type === "file") job.expected = Number(entry.size) || 0;
          await copyNode(here.id, root, entryPath(entry), to, "shares", "", entry.name, job, entry.name);
        }
        paintProgress(null);
        const notes = [];
        if (job.skipped) notes.push(`${job.skipped} skipped`);
        if (job.cut) notes.push("the folder was too large to list in full");
        const sizeNote = job.finishedBytes ? `, ${formatBytes(job.finishedBytes)}` : "";
        status(`Sent ${job.filesDone} file${job.filesDone === 1 ? "" : "s"}${sizeNote} to ${hogLabel(to)}.${notes.length ? ` ${notes.join(". ")}.` : ""}`);
      }
    } catch (error) {
      paintProgress(null);
      status(error.message || "That did not work.", true);
    }
  }

  async function loadServices() {
    const here = current();
    if (!here) return;
    const data = await api(`/api/hogs/${here.id}/containers`, { soft: true });
    if (data.ok === false) status(data.error || "Containers are not available right now.", true);
    const list = $("hogs-containers");
    list.replaceChildren();
    const items = Array.isArray(data.items) ? data.items : [];
    if (!items.length) {
      const empty = document.createElement("li");
      empty.className = "note";
      empty.textContent = data.error || "No containers.";
      list.append(empty);
    }
    for (const item of items) {
      const li = document.createElement("li");
      const name = document.createElement("strong");
      name.textContent = item.name || "container";
      const state = document.createElement("small");
      state.textContent = item.state || "";
      li.append(name, state);
      if (item.name && item.name !== "tailscale") {
        for (const action of ["start", "stop", "restart"]) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "tiny";
          button.textContent = action[0].toUpperCase() + action.slice(1);
          button.addEventListener("click", () => {
            status(`${button.textContent} ${item.name}…`);
            api(`/api/hogs/${here.id}/containers`, { method: "POST", body: { action, name: item.name } })
              .then(() => loadServices())
              .catch((error) => status(error.message, true));
          });
          li.append(button);
        }
      }
      list.append(li);
    }
    const jelly = $("hogs-jellyfin");
    if (jelly) {
      jelly.replaceChildren();
      const url = safeOpen(data.jellyfinUrl);
      if (url) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "tiny";
        button.textContent = "Open Jellyfin";
        button.addEventListener("click", () => openUrl && openUrl(url));
        jelly.append(button);
      }
    }
  }

  async function loadMining() {
    const here = current();
    if (!here) return;
    const data = await api(`/api/hogs/${here.id}/mining`, { soft: true });
    if (data.ok === false) status(data.error || "Mining did not answer.", true);
    const box = $("hogs-mine");
    if (!box) return;
    const miner = data.localMiner === "running" ? "Miner running" : "Miner stopped";
    box.textContent = `${miner}. ${formatRate(data.hashrate)}. ${data.shares || 0} shares, ${data.blocks || 0} blocks.${data.synced ? " Node synced." : ""}`;
  }

  async function loadAsk() {
    const here = current();
    if (!here) return;
    const data = await api(`/api/hogs/${here.id}/ai`, { soft: true });
    if (data.ok === false && data.error) status(data.error, true);
    const select = $("hogs-model");
    select.replaceChildren();
    for (const name of data.models || []) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.append(option);
    }
    if (!select.options.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = data.running ? "No chat model" : "Ollama is not running";
      select.append(option);
    }
  }

  async function loadPane() {
    status("");
    if (pane === "files") {
      try {
        await loadFiles();
      } catch (error) {
        status(error.message || "That computer did not answer.", true);
      }
      return;
    }
    const token = markLoading();
    try {
      if (pane === "services") await loadServices();
      else if (pane === "mining") await loadMining();
      else await loadAsk();
      markDone(token, "ready");
    } catch (error) {
      markDone(token, "error");
      status(error.message || "That computer did not answer.", true);
    }
  }

  async function refresh() {
    const data = await api("/api/hogs");
    selfInfo = data.self || selfInfo;
    machines = Array.isArray(data.hogs) ? data.hogs : [];
    if (selected !== "self" && !machines.some((item) => item.id === selected)) selected = "self";
    paintMachines();
    paintHead();
    await loadPane();
  }

  function wire() {
    if (wired) return;
    wired = true;
    $("hogs-add").addEventListener("submit", (event) => {
      event.preventDefault();
      const host = $("hogs-host").value.trim();
      const code = $("hogs-code").value.trim();
      const error = $("hogs-add-error");
      error.textContent = "";
      api("/api/hogs", { method: "POST", body: { action: "pair", host, code } })
        .then((data) => {
          $("hogs-host").value = "";
          $("hogs-code").value = "";
          selected = data.hog.id;
          folder = "";
          return refresh();
        })
        .catch((err) => { error.textContent = err.message; });
    });
    $("hogs-forget").addEventListener("click", () => {
      const here = current();
      if (!here || here.id === "self") return;
      api("/api/hogs", { method: "POST", body: { action: "forget", id: here.id } })
        .then(() => { selected = "self"; folder = ""; return refresh(); })
        .catch((error) => status(error.message, true));
    });
    document.querySelectorAll("[data-hogs-pane]").forEach((button) => {
      button.addEventListener("click", () => {
        showPane(button.dataset.hogsPane);
        loadPane();
      });
    });
    $("hogs-up").addEventListener("click", () => {
      folder = folder.split("/").slice(0, -1).join("/");
      picked.clear();
      anchor = "";
      clearFileFilter();
      loadFiles().catch((error) => status(error.message, true));
    });
    document.querySelectorAll("#hogs-selbar [data-hogs-act]").forEach((button) => {
      button.addEventListener("click", () => runFileAction(button.dataset.hogsAct));
    });
    $("hogs-paste").addEventListener("click", () => {
      if (!clip) return;
      const job = clip;
      transferHere(job)
        .then(() => {
          if (job.mode === "cut") clip = null;
          return loadFiles();
        })
        .catch((error) => status(error.message, true));
    });
    $("hogs-clip-clear").addEventListener("click", () => {
      clip = null;
      paintSelection();
      status("");
    });
    $("hogs-dialog").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!dialogReady) return;
      if ($("hogs-dialog").dataset.needsChoice === "1") {
        const choice = $("hogs-dialog-choices").querySelector("input:checked");
        if (!choice) return;
        closeDialog(choice.value);
        return;
      }
      if (!$("hogs-dialog-input").hidden) {
        const value = $("hogs-dialog-input").value.trim();
        const problem = nameProblem(value);
        if (problem) {
          $("hogs-dialog-error").textContent = problem;
          return;
        }
        closeDialog(value);
        return;
      }
      closeDialog(true);
    });
    $("hogs-dialog-cancel").addEventListener("click", () => closeDialog(null));
    $("hogs-dialog").addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDialog(null);
      }
    });
    $("hogs-dialog-back").addEventListener("click", (event) => {
      if (!dialogReady || event.target !== event.currentTarget) return;
      closeDialog(null);
    });
    loadFilePrefs();
    let filterTimer = 0;
    $("hogs-filter").addEventListener("input", (event) => {
      fileFilter = event.target.value;
      clearTimeout(filterTimer);
      if (fileDeep) filterTimer = setTimeout(() => loadFiles().catch((error) => status(error.message, true)), 300);
      else paintFiles();
    });
    $("hogs-deep").addEventListener("change", (event) => {
      fileDeep = event.target.checked;
      loadFiles().catch((error) => status(error.message, true));
    });
    $("hogs-sort").addEventListener("change", (event) => setFileSort(event.target.value));
    $("hogs-dir").addEventListener("click", () => setFileSort(fileSort, fileDir === "asc" ? "desc" : "asc"));
    $("hogs-list-head").addEventListener("click", (event) => {
      const cell = event.target.closest("[data-fx-sort]");
      if (!cell) return;
      const key = cell.dataset.fxSort;
      if (fileSort === key) setFileSort(key, fileDir === "asc" ? "desc" : "asc");
      else setFileSort(key, key === "name" || key === "kind" ? "asc" : "desc");
    });
    document.querySelectorAll("[data-hogs-view]").forEach((button) => {
      button.addEventListener("click", () => {
        fileView = button.dataset.hogsView === "grid" ? "grid" : "list";
        saveFilePrefs();
        paintFiles();
      });
    });
    $("hogs-send").addEventListener("click", () => $("hogs-file").click());
    $("hogs-send-folder").addEventListener("click", () => $("hogs-folder").click());
    const picked = (input, folderPick) => input.addEventListener("change", async () => {
      const here = current();
      const files = [...(input.files || [])].map((file) => ({
        file,
        rel: folderPick && file.webkitRelativePath ? file.webkitRelativePath : file.name,
      }));
      input.value = "";
      if (!here || !files.length) {
        if (folderPick) status("That folder has no files to send.", true);
        return;
      }
      try {
        await sendPicked(here, files);
        await loadFiles();
      } catch (error) {
        status(error.message, true);
      }
    });
    picked($("hogs-file"), false);
    picked($("hogs-folder"), true);
    $("hogs-mine-start").addEventListener("click", () => {
      api(`/api/hogs/${current()?.id}/mining`, { method: "POST", body: { action: "start" } })
        .then(() => loadMining()).catch((error) => status(error.message, true));
    });
    $("hogs-mine-stop").addEventListener("click", () => {
      api(`/api/hogs/${current()?.id}/mining`, { method: "POST", body: { action: "stop" } })
        .then(() => loadMining()).catch((error) => status(error.message, true));
    });
    $("hogs-ask-go").addEventListener("click", () => {
      const here = current();
      const prompt = $("hogs-prompt").value.trim();
      const model = $("hogs-model").value;
      if (!here || !prompt) return;
      status("Asking…");
      api(`/api/hogs/${here.id}/ai`, { method: "POST", body: { model, prompt } })
        .then((data) => {
          status("");
          $("hogs-reply").textContent = data.text || "";
        })
        .catch((error) => status(error.message, true));
    });
  }

  return {
    isOpen() { return opened; },
    close() {
      opened = false;
      closeDialog(null);
      paintProgress(null);
      const page = $("hogs-view");
      if (page) page.hidden = true;
    },
    async open() {
      wire();
      opened = true;
      $("hogs-view").hidden = false;
      showPane(pane);
      await refresh();
    },
  };
}

function safeRel(raw) {
  const parts = String(raw || "").replaceAll("\\", "/").split("/").filter((part) => part && part !== ".");
  if (!parts.length || parts.length > 40) return "";
  if (parts.join("/").length > 1024) return "";
  if (parts.some((part) => nameProblem(part))) return "";
  return parts.join("/");
}

/** Load mark for the selected Hog card. */
export function hogCardMark(phase) {
  if (phase === "ready") return { state: "ready", label: "Files loaded" };
  if (phase === "error") return { state: "error", label: "Could not load files" };
  return { state: "loading", label: "Loading files" };
}

/** Words and a percent for the send bar. `job` is the live counters. */
export function sendProgressText(job) {
  if (!job) return null;
  if (job.phase === "count") {
    const seen = job.filesSeen || 0;
    return {
      name: `Counting files in ${job.current || "this folder"}`,
      detail: seen ? `${seen} file${seen === 1 ? "" : "s"} so far` : "Looking through the folder",
      percent: 0,
    };
  }
  const index = job.filesTotal ? Math.min(job.filesDone + (job.current ? 1 : 0), job.filesTotal) : job.filesDone;
  const fileNo = job.filesTotal ? `File ${index} of ${job.filesTotal}` : `${job.filesDone} file${job.filesDone === 1 ? "" : "s"}`;
  const amount = job.bytesTotal > 0 ? `${formatBytes(job.bytesDone)} of ${formatBytes(job.bytesTotal)}` : (job.bytesDone > 0 ? formatBytes(job.bytesDone) : "");
  const percent = job.bytesTotal > 0
    ? Math.max(0, Math.min(100, Math.round((job.bytesDone / job.bytesTotal) * 100)))
    : (job.filesTotal > 0 ? Math.round((job.filesDone / job.filesTotal) * 100) : 0);
  return { name: job.current || job.label || "Sending", detail: amount ? `${fileNo} · ${amount}` : fileNo, percent };
}

function safeOpen(raw) {
  let url;
  try { url = new URL(String(raw || "")); } catch { return ""; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  const host = url.hostname.toLowerCase();
  const tailnet = host === "127.0.0.1" || /^100\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) || host.endsWith(".ts.net");
  return tailnet ? url.href : "";
}
