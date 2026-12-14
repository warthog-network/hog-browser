"""Local models for the Hog sidebar: Ollama, Open WebUI, Continue, and Code chat.

The Guard class mixes this in. Names that live in guard.py (assess, ENV_RE,
runtime constants) are copied into this module the first time a function here
needs them, so this file can be imported while guard.py is still loading.
"""

import json
import os
import re
import shutil
import signal
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

_GUARD_NAMES = {
    "RUNTIME_ENGINE",
    "RUNTIME_DESKTOP",
    "ENV_RE",
    "NVIDIA_VISIBLE_ENV",
    "NVIDIA_CAPS_ENV",
    "format_bytes",
    "docker_offline",
    "docker_host_env",
    "assess",
    "valid_runtime",
    "valid_image",
    "allowed_browser_open_url",
    "_memory_limit",
}


def _bind_guard_names():
    """Copy guard helpers into this module so function globals can see them.

    A name used inside a function is looked up in the module dict. Module
    __getattr__ does not run for that lookup, so the names have to be written
    here before the line that uses them.
    """
    glob = globals()
    if glob.get("_GUARD_BOUND"):
        return
    import guard
    for name in _GUARD_NAMES:
        glob[name] = getattr(guard, name)
    glob["_GUARD_BOUND"] = True


def __getattr__(name):
    if name in _GUARD_NAMES:
        _bind_guard_names()
        return globals()[name]
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


AI_NETWORK = "hog-ai"
OLLAMA_NAME = "hog-ollama"
OLLAMA_IMAGE = "ollama/ollama:latest"
OLLAMA_VOLUME = "hog-ollama"
OLLAMA_MOUNT = "hog-ollama:/root/.ollama"
OLLAMA_CONTAINER_PORT = "11434"
OLLAMA_HOST_PORTS = (11434, 11435, 11436, 11437)
OPENWEBUI_NAME = "hog-open-webui"
OPENWEBUI_IMAGE = "ghcr.io/open-webui/open-webui:main"
OPENWEBUI_VOLUME = "hog-open-webui"
OPENWEBUI_MOUNT = "hog-open-webui:/app/backend/data"
OPENWEBUI_CONTAINER_PORT = "8080"
OPENWEBUI_HOST_PORTS = (3000, 8080, 3001, 8081, 8082, 8083)
OLLAMA_BASE_ENV = "OLLAMA_BASE_URL=http://hog-ollama:11434"
AI_MEMORY = "16g"
MODEL_NAME_RE = re.compile(
    r"^(?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/){0,2}[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[a-z0-9]+(?:[._-][a-z0-9]+)*)?$"
)
MODEL_NAME_MAX = 80
AI_DISK_WARN_BYTES = 15 * 1024 * 1024 * 1024
AI_MODEL_GROUPS = (
    ("mid", "Around 9–10 GB", "A good fit for 12 GB of video memory."),
    ("small", "Smaller and faster", "Lighter models that leave more room for context."),
    ("large", "Larger (partly CPU, slow)", "These usually spill into system RAM on a 12 GB card and run slowly."),
)
AI_MODEL_SUGGESTIONS = (
    {"name": "qwen2.5:14b", "label": "Qwen 2.5 14B", "blurb": "Best all-rounder", "disk": "9.0 GB", "vramMb": 11000, "group": "mid", "category": "General"},
    {"name": "qwen2.5-coder:14b", "label": "Qwen 2.5 Coder 14B", "blurb": "Coding", "disk": "9.0 GB", "vramMb": 11000, "group": "mid", "category": "Coding"},
    {"name": "deepseek-r1:14b", "label": "DeepSeek R1 14B", "blurb": "Step-by-step reasoning, slower", "disk": "9.0 GB", "vramMb": 11000, "group": "mid", "category": "Reasoning"},
    {"name": "phi4:14b", "label": "Phi-4 14B", "blurb": "Reasoning", "disk": "9.1 GB", "vramMb": 11000, "group": "mid", "category": "Reasoning"},
    {"name": "gemma2:9b", "label": "Gemma 2 9B", "blurb": "Fast middle option", "disk": "5.4 GB", "vramMb": 7500, "group": "small", "category": "General"},
    {"name": "llama3.1:8b", "label": "Llama 3.1 8B", "blurb": "Fast and capable", "disk": "4.9 GB", "vramMb": 6500, "group": "small", "category": "General"},
    {"name": "qwen2.5:7b", "label": "Qwen 2.5 7B", "blurb": "Small and quick", "disk": "4.7 GB", "vramMb": 6200, "group": "small", "category": "General"},
    {"name": "mistral", "label": "Mistral 7B", "blurb": "Small and quick", "disk": "4.1 GB", "vramMb": 5800, "group": "small", "category": "General"},
    {"name": "gemma2:27b", "label": "Gemma 2 27B", "blurb": "Higher quality, mostly off the GPU", "disk": "16 GB", "vramMb": 20000, "group": "large", "category": "General"},
    {"name": "qwen2.5:32b", "label": "Qwen 2.5 32B", "blurb": "Higher quality, mostly off the GPU", "disk": "20 GB", "vramMb": 24000, "group": "large", "category": "General"},
    {"name": "deepseek-r1:32b", "label": "DeepSeek R1 32B", "blurb": "Heavy reasoning, slow on 12 GB", "disk": "20 GB", "vramMb": 24000, "group": "large", "category": "Reasoning"},
)
OLLAMA_LIBRARY_URL = "https://ollama.com/library"
OLLAMA_LIBRARY_HOSTS = frozenset({"ollama.com", "www.ollama.com"})

VSCODE_DOWNLOAD_URL = "https://code.visualstudio.com/"
VSCODE_DOWNLOAD_HOSTS = frozenset({"code.visualstudio.com", "www.code.visualstudio.com"})
CONTINUE_EXTENSION_ID = "Continue.continue"
CONTINUE_MARKETPLACE_URI = "vscode:extension/Continue.continue"
CONTINUE_CONFIG_RELATIVE = Path(".continue") / "config.yaml"
CONTINUE_CHAT_MODEL = "qwen2.5-coder:14b"
CONTINUE_AUTOCOMPLETE_MODEL = "qwen2.5-coder:1.5b"
CONTINUE_EMBED_MODEL = "nomic-embed-text"
CONTINUE_MODELS = (
    {"name": CONTINUE_CHAT_MODEL, "role": "chat", "label": "Chat and edit"},
    {"name": CONTINUE_AUTOCOMPLETE_MODEL, "role": "autocomplete", "label": "Autocomplete"},
    {"name": CONTINUE_EMBED_MODEL, "role": "embed", "label": "Embeddings"},
)
EDITOR_COMMANDS = ("code", "codium")
EDITOR_LABELS = {
    "code": "Visual Studio Code",
    "codium": "VSCodium",
}
FLATPAK_EDITOR_IDS = {
    "com.visualstudio.code": "Visual Studio Code",
    "com.visualstudio.code-oss": "Code OSS",
    "com.vscodium.codium": "VSCodium",
}

CODE_CHAT_NAME = "hog-aider"
CODE_CHAT_IMAGE = "paulgauthier/aider-full:latest"
CODE_CHAT_CONTAINER_PORT = "8501"
CODE_CHAT_HOST_PORTS = (8501, 8502, 8503, 8504)
CODE_CHAT_DEFAULT_MODEL = "qwen2.5-coder:14b"
CODE_CHAT_MEMORY = "6g"
CODE_CHAT_MOUNT_TARGET = "/app"
CODE_CHAT_HOME = "/tmp/hog-home"
CODE_CHAT_PULL_TIMEOUT = 3600
CODE_CHAT_PATH_MAX = 1024
GIT_IDENTITY_MAX = 120


def _model_is_installed(name, installed_names):
    """True when Ollama already has this suggested tag (or a default latest)."""
    if name in installed_names:
        return True
    if ":" not in name:
        return any(existing == name or existing.startswith(f"{name}:") for existing in installed_names)
    if name.endswith(":latest"):
        bare = name.rsplit(":", 1)[0]
        return bare in installed_names
    return False


def is_ollama_image(name, image=""):
    text = str(image or "").lower()
    return str(name or "") == OLLAMA_NAME and text.startswith("ollama/ollama")



def is_open_webui_image(name, image=""):
    text = str(image or "").lower()
    return str(name or "") == OPENWEBUI_NAME and "open-webui/open-webui" in text



def is_ai_image(name, image=""):
    return is_ollama_image(name, image) or is_open_webui_image(name, image)



def valid_model_name(name):
    text = str(name or "").strip().lower()
    if not text or len(text) > MODEL_NAME_MAX:
        return False
    if ".." in text or text.startswith("-") or "//" in text:
        return False
    return bool(MODEL_NAME_RE.fullmatch(text))


_TS_HOST_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)*\.ts\.net$"
)


def allowed_ollama_base(url):
    """Loopback or a tailnet Ollama. Public hosts, LAN hosts, and other ports are refused."""
    text = str(url or "").strip()
    if not text or len(text) > 200:
        return ""
    try:
        parsed = urllib.parse.urlsplit(text)
        port = parsed.port
    except ValueError:
        return ""
    if parsed.scheme != "http" or parsed.username or parsed.password or parsed.query or parsed.fragment:
        return ""
    if parsed.path not in ("", "/"):
        return ""
    if port not in OLLAMA_HOST_PORTS:
        return ""
    host = (parsed.hostname or "").lower().rstrip(".")
    if host == "127.0.0.1":
        return f"http://127.0.0.1:{port}"
    parts = host.split(".")
    if len(parts) == 4 and all(part.isdigit() for part in parts):
        try:
            nums = [int(part) for part in parts]
        except ValueError:
            return ""
        if nums[0] == 100 and 64 <= nums[1] <= 127 and all(0 <= num <= 255 for num in nums):
            return f"http://{host}:{port}"
        return ""
    if _TS_HOST_RE.fullmatch(host):
        return f"http://{host}:{port}"
    return ""


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None



def loopback_http_ready(port, timeout=0.8):
    """True when 127.0.0.1:port answers HTTP.

    Docker publishes the port before the program listens. A browser that opens
    it in that gap gets ERR_CONNECTION_RESET.
    """
    try:
        number = int(port or 0)
    except (TypeError, ValueError):
        return False
    if number <= 0 or number > 65535:
        return False
    request = urllib.request.Request(f"http://127.0.0.1:{number}/", method="GET")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            response.read(32)
            return True
    except urllib.error.HTTPError:
        return True
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return False


def _ollama_connect_error(exc):
    text = str(exc or "")
    refused = "Connection refused" in text or "Errno 111" in text or "Failed to connect" in text
    if refused:
        return "Ollama is not running. Press Run Ollama, wait until it says Running, then pull the model."
    return text[:180] or "Ollama did not answer."


def estimate_model_vram_mb(size_bytes=0, hint_mb=0):
    try:
        hint = int(hint_mb or 0)
    except (TypeError, ValueError):
        hint = 0
    if hint > 0:
        return hint
    try:
        size = int(size_bytes or 0)
    except (TypeError, ValueError):
        size = 0
    if size <= 0:
        return 0
    return int(size / (1024 * 1024) * 1.2) + 512



def allowed_ollama_library_url(url):
    """Return an https://ollama.com/library URL Hog may open, else empty."""
    _bind_guard_names()
    text = allowed_browser_open_url(url)
    if not text:
        return ""
    parsed = urllib.parse.urlparse(text)
    host = (parsed.hostname or "").strip("[]").lower()
    if parsed.scheme != "https" or host not in OLLAMA_LIBRARY_HOSTS:
        return ""
    path = parsed.path or "/"
    if path != "/library" and not path.startswith("/library/"):
        return ""
    if parsed.params or parsed.query or parsed.fragment or parsed.port:
        return ""
    return text




def allowed_vscode_download_url(url):
    """Return the Visual Studio Code homepage Hog may open, else empty."""
    _bind_guard_names()
    text = allowed_browser_open_url(url)
    if not text:
        return ""
    parsed = urllib.parse.urlparse(text)
    host = (parsed.hostname or "").strip("[]").lower()
    if parsed.scheme != "https" or host not in VSCODE_DOWNLOAD_HOSTS:
        return ""
    path = parsed.path or "/"
    if path not in ("", "/"):
        return ""
    if parsed.params or parsed.query or parsed.fragment or parsed.port:
        return ""
    return f"https://{host}/"


def allowed_continue_marketplace_uri(url):
    """Return the Continue marketplace URI Hog may open, else empty."""
    text = str(url or "").strip()
    if text == CONTINUE_MARKETPLACE_URI:
        return CONTINUE_MARKETPLACE_URI
    return ""


def continue_extension_roots(home=None):
    base = Path(home or Path.home())
    return (
        base / ".vscode" / "extensions",
        base / ".vscode-oss" / "extensions",
        base / ".vscode-insiders" / "extensions",
        base / ".var" / "app" / "com.visualstudio.code" / "data" / "vscode" / "extensions",
        base / ".var" / "app" / "com.visualstudio.code-oss" / "data" / "vscode" / "extensions",
        base / ".var" / "app" / "com.vscodium.codium" / "data" / "vscode" / "extensions",
    )


def continue_extension_installed(home=None):
    prefix = CONTINUE_EXTENSION_ID.lower()
    for root in continue_extension_roots(home):
        try:
            if not root.is_dir():
                continue
            for entry in root.iterdir():
                name = entry.name.lower()
                if name == prefix or name.startswith(f"{prefix}-"):
                    return True
        except OSError:
            continue
    return False


def _editor_command_path(name, which=None):
    if name not in EDITOR_COMMANDS:
        return ""
    finder = which or shutil.which
    found = finder(name)
    return str(found) if found else ""


def _list_flatpak_editors(which=None, runner=None):
    finder = which or shutil.which
    flatpak = finder("flatpak")
    if not flatpak:
        return ()
    run = runner or (
        lambda args, timeout=8: subprocess.run(
            list(args),
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    )
    try:
        result = run([flatpak, "list", "--app", "--columns=application"], timeout=8)
    except (OSError, subprocess.TimeoutExpired, TypeError):
        return ()
    if getattr(result, "returncode", 1) != 0:
        return ()
    found = []
    for line in (result.stdout or "").splitlines():
        app_id = line.strip()
        if app_id in FLATPAK_EDITOR_IDS:
            found.append(app_id)
    return tuple(found)


def detect_code_editor(home=None, which=None, runner=None):
    """Describe a user-level VS Code, VSCodium, or Flatpak editor, if present."""
    for name in EDITOR_COMMANDS:
        path = _editor_command_path(name, which=which)
        if path:
            return {
                "found": True,
                "command": name,
                "path": path,
                "appId": "",
                "label": EDITOR_LABELS[name],
                "kind": name,
            }
    apps = _list_flatpak_editors(which=which, runner=runner)
    if apps:
        app_id = apps[0]
        finder = which or shutil.which
        flatpak = finder("flatpak")
        return {
            "found": True,
            "command": "flatpak",
            "path": str(flatpak) if flatpak else "",
            "appId": app_id,
            "label": f"{FLATPAK_EDITOR_IDS[app_id]} (Flatpak)",
            "kind": "flatpak",
        }
    return {
        "found": False,
        "command": "",
        "path": "",
        "appId": "",
        "label": "",
        "kind": "",
    }


def continue_install_argv(editor=None, which=None, runner=None, home=None):
    info = editor if editor is not None else detect_code_editor(home=home, which=which, runner=runner)
    if not info or not info.get("found"):
        return ()
    if info.get("kind") == "flatpak":
        path = str(info.get("path") or "")
        app_id = str(info.get("appId") or "")
        if not path or app_id not in FLATPAK_EDITOR_IDS:
            return ()
        return (path, "run", app_id, "--install-extension", CONTINUE_EXTENSION_ID)
    path = str(info.get("path") or "")
    if info.get("command") not in EDITOR_COMMANDS or not path:
        return ()
    return (path, "--install-extension", CONTINUE_EXTENSION_ID)


def continue_marketplace_argv(which=None):
    opener = (which or shutil.which)("xdg-open")
    if not opener:
        return ()
    return (str(opener), CONTINUE_MARKETPLACE_URI)


def continue_config_path(home=None):
    return Path(home or Path.home()) / CONTINUE_CONFIG_RELATIVE


def continue_config_yaml(api_base="http://127.0.0.1:11434"):
    allowed = {f"http://127.0.0.1:{port}" for port in OLLAMA_HOST_PORTS}
    if api_base not in allowed:
        api_base = "http://127.0.0.1:11434"
    return (
        "name: Hog local\n"
        "version: 0.0.1\n"
        "schema: v1\n"
        "\n"
        "models:\n"
        "  - name: Qwen2.5-Coder 14B\n"
        "    provider: ollama\n"
        f"    model: {CONTINUE_CHAT_MODEL}\n"
        f"    apiBase: {api_base}\n"
        "    roles:\n"
        "      - chat\n"
        "      - edit\n"
        "      - apply\n"
        "  - name: Qwen2.5-Coder 1.5B\n"
        "    provider: ollama\n"
        f"    model: {CONTINUE_AUTOCOMPLETE_MODEL}\n"
        f"    apiBase: {api_base}\n"
        "    roles:\n"
        "      - autocomplete\n"
        "  - name: Nomic Embed\n"
        "    provider: ollama\n"
        f"    model: {CONTINUE_EMBED_MODEL}\n"
        f"    apiBase: {api_base}\n"
        "    roles:\n"
        "      - embed\n"
    )


def continue_backup_path(path, now=None):
    stamp = time.strftime("%Y%m%d-%H%M%S", time.localtime(time.time() if now is None else now))
    candidate = path.with_name(f"config.yaml.hog-backup-{stamp}")
    if not candidate.exists():
        return candidate
    suffix = 2
    while suffix <= 99:
        extra = path.with_name(f"config.yaml.hog-backup-{stamp}-{suffix}")
        if not extra.exists():
            return extra
        suffix += 1
    raise OSError("Could not choose a backup name for ~/.continue/config.yaml.")


def write_continue_config_file(home=None, api_base="http://127.0.0.1:11434"):
    """Write ~/.continue/config.yaml, backing up an existing file first."""
    home_root = Path(home or Path.home())
    path = continue_config_path(home_root)
    parent = path.parent
    try:
        home_root = home_root.resolve()
        parent.mkdir(mode=0o700, exist_ok=True)
        resolved_parent = parent.resolve()
    except OSError as exc:
        raise OSError("Could not open ~/.continue.") from exc
    if resolved_parent.name != ".continue" or home_root not in resolved_parent.parents:
        raise OSError("Refusing to write outside ~/.continue.")
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise OSError("Refusing to overwrite a symlink or special file.")
    backup = None
    if path.is_file():
        backup = continue_backup_path(path)
        if backup.is_symlink() or backup.exists():
            raise OSError("Could not choose a backup name for ~/.continue/config.yaml.")
        shutil.copy2(path, backup)
    path.write_text(continue_config_yaml(api_base), encoding="utf-8")
    try:
        path.chmod(0o600)
    except OSError:
        pass
    return path, backup


def code_chat_model_name(model):
    """Return a validated Ollama model tag for Code chat, else empty."""
    text = str(model or "").strip().lower()
    if not valid_model_name(text) or "embed" in text:
        return ""
    return text


def code_chat_folder(path, home=None, data=None):
    """Validate a project folder for Code chat.

    Returns (resolved Path or None, error, git) where git is "repo", "none",
    or "" when the folder is unusable. The folder must be a directory inside
    the home folder (not the home folder itself), outside hidden folders, and
    must not hold or sit inside Hog's wallet data.
    """
    original = str(path or "")
    raw = original.strip()
    if not raw:
        return None, "Pick a project folder.", ""
    if len(raw) > CODE_CHAT_PATH_MAX or any(ch in original for ch in ("\n", "\r", "\x00")):
        return None, "That folder path is not allowed.", ""
    home_root = Path(home or Path.home())
    if raw == "~" or raw.startswith("~/"):
        raw = str(home_root) + raw[1:]
    if not raw.startswith("/"):
        return None, "Use a full folder path, like ~/webdev/project.", ""
    try:
        home_root = home_root.resolve()
        folder = Path(raw).resolve()
    except (OSError, RuntimeError):
        return None, "Hog could not read that folder.", ""
    if ":" in str(folder) or "," in str(folder):
        return None, "Folder paths with : or , cannot be mounted. Rename the folder first.", ""
    if folder == home_root:
        return None, "Pick a project folder inside your home folder, not the home folder itself.", ""
    if home_root not in folder.parents:
        return None, "Pick a folder inside your home folder.", ""
    relative = folder.relative_to(home_root)
    if any(part.startswith(".") for part in relative.parts):
        return None, "Hidden folders like ~/.ssh or ~/.config cannot be used.", ""
    if not folder.is_dir():
        return None, "That folder does not exist.", ""
    if data is not None:
        try:
            wallet = Path(data).resolve()
        except (OSError, RuntimeError):
            wallet = None
        if wallet is not None and (wallet == folder or folder in wallet.parents or wallet in folder.parents):
            return None, "That folder holds Hog's wallet files and cannot be used.", ""
    marker = folder / ".git"
    if marker.is_symlink() or (marker.exists() and not marker.is_dir()):
        return None, "Git worktrees and submodules are not supported. Pick the main checkout.", ""
    if marker.is_dir():
        return folder, "", "repo"
    for parent in folder.parents:
        if parent == home_root:
            break
        if (parent / ".git").exists():
            return None, f"This folder is inside the git repo at {parent}. Pick the repo's top folder.", ""
    return folder, "", "none"


def clean_git_identity(value):
    text = str(value or "").strip()
    if not text or len(text) > GIT_IDENTITY_MAX:
        return ""
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in text):
        return ""
    return text


def code_chat_run_args(folder, model, host_port, uid, gid, network=AI_NETWORK, identity=None):
    """Build the docker run argv for Aider's browser mode.

    The project folder is the only bind mount, the port is bound to
    127.0.0.1, the container runs as the user's uid:gid with every
    capability dropped, and Ollama is reached by name on hog-ai.
    """
    _bind_guard_names()
    model_name = code_chat_model_name(model)
    if not model_name:
        raise ValueError("Pick an installed Ollama model.")
    port = int(host_port)
    if port not in CODE_CHAT_HOST_PORTS:
        raise ValueError("That port is not available for Code chat.")
    uid = int(uid)
    gid = int(gid)
    if uid < 0 or gid < 0:
        raise ValueError("Unknown user.")
    source = str(folder)
    if not source.startswith("/") or ":" in source or "," in source or "\n" in source:
        raise ValueError("That folder path is not allowed.")
    mem = _memory_limit(CODE_CHAT_MEMORY)
    args = [
        "run", "-d", "--name", CODE_CHAT_NAME,
        "--user", f"{uid}:{gid}",
        "--cap-drop=ALL",
        "--security-opt", "no-new-privileges",
        "--pids-limit", "1024", "--memory", mem, "--memory-swap", mem,
        "--network", network,
        "-p", f"127.0.0.1:{port}:{CODE_CHAT_CONTAINER_PORT}",
        "--label", "hog.role=code-chat",
        "--label", f"hog.model={model_name}",
        "-e", f"HOME={CODE_CHAT_HOME}",
        "-e", f"OLLAMA_API_BASE=http://{OLLAMA_NAME}:{OLLAMA_CONTAINER_PORT}",
        "-e", "STREAMLIT_SERVER_HEADLESS=true",
        "-e", f"STREAMLIT_SERVER_PORT={CODE_CHAT_CONTAINER_PORT}",
        "-e", "STREAMLIT_SERVER_ADDRESS=0.0.0.0",
        "-e", "STREAMLIT_BROWSER_GATHER_USAGE_STATS=false",
    ]
    ident = identity or {}
    name = clean_git_identity(ident.get("name"))
    email = clean_git_identity(ident.get("email"))
    pairs = [(key, value) for key, value in (("user.name", name), ("user.email", email)) if value]
    if pairs:
        args.extend(["-e", f"GIT_CONFIG_COUNT={len(pairs)}"])
        for index, (key, value) in enumerate(pairs):
            args.extend(["-e", f"GIT_CONFIG_KEY_{index}={key}", "-e", f"GIT_CONFIG_VALUE_{index}={value}"])
    args.extend([
        "-v", f"{source}:{CODE_CHAT_MOUNT_TARGET}",
        "-w", CODE_CHAT_MOUNT_TARGET,
        CODE_CHAT_IMAGE,
        "--browser",
        "--model", f"ollama_chat/{model_name}",
        "--analytics-disable",
        "--no-check-update",
        "--no-show-release-notes",
        "--no-show-model-warnings",
    ])
    return args


PULL_LAYER_RE = re.compile(r"^([0-9a-f]{12}): (.+)$")


def pull_layer_progress(layers, line):
    """Track docker pull layer lines; return (percent or None, status)."""
    match = PULL_LAYER_RE.match(str(line or "").strip())
    if not match:
        return None, ""
    layer, status = match.group(1), match.group(2).strip()
    lowered = status.lower()
    if lowered.startswith(("pull complete", "already exists")):
        layers[layer] = 2
    elif lowered.startswith("download complete") or lowered.startswith("extracting") or lowered.startswith("verifying"):
        layers[layer] = max(layers.get(layer, 0), 1)
    else:
        layers.setdefault(layer, 0)
    total = len(layers)
    if not total:
        return None, ""
    score = sum(layers.values())
    percent = int(score * 100 / (total * 2))
    done = sum(1 for value in layers.values() if value == 2)
    return max(0, min(99, percent)), f"Downloading layers ({done}/{total})"



class LocalAi:
    def ai_state_path(self):
        return self.data / "ai.json"

    def read_ai_state(self):
        try:
            raw = json.loads(self.ai_state_path().read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError, TypeError, ValueError):
            raw = {}
        if not isinstance(raw, dict):
            raw = {}
        ollama_port = raw.get("ollamaPort")
        webui_port = raw.get("openWebuiPort")
        try:
            ollama_port = int(ollama_port) if ollama_port else 0
        except (TypeError, ValueError):
            ollama_port = 0
        try:
            webui_port = int(webui_port) if webui_port else 0
        except (TypeError, ValueError):
            webui_port = 0
        return {
            "ollamaPort": ollama_port if ollama_port in OLLAMA_HOST_PORTS else 0,
            "openWebuiPort": webui_port if webui_port in OPENWEBUI_HOST_PORTS else 0,
        }

    def write_ai_state(self, ollama_port=None, open_webui_port=None):
        state = self.read_ai_state()
        if ollama_port is not None:
            try:
                value = int(ollama_port)
            except (TypeError, ValueError):
                value = 0
            state["ollamaPort"] = value if value in OLLAMA_HOST_PORTS else 0
        if open_webui_port is not None:
            try:
                value = int(open_webui_port)
            except (TypeError, ValueError):
                value = 0
            state["openWebuiPort"] = value if value in OPENWEBUI_HOST_PORTS else 0
        path = self.ai_state_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(state), encoding="utf-8")
        return state

    def _published_loopback_port(self, ports, dest):
        dest = str(dest)
        for bind, host, target, proto in ports or ():
            if str(target) == dest and str(proto or "tcp") == "tcp" and str(bind) == "127.0.0.1":
                try:
                    return int(host)
                except (TypeError, ValueError):
                    continue
        return 0

    def _pick_loopback_port(self, preferred, candidates, exclude=()):
        chosen = []
        if preferred and preferred in candidates:
            chosen.append(preferred)
        for port in candidates:
            if port not in chosen:
                chosen.append(port)
        blocked = {int(item) for item in exclude or () if str(item).isdigit() or isinstance(item, int)}
        for port in chosen:
            if port in blocked:
                continue
            if not self.port_open(port):
                return port
        for port in chosen:
            if port not in blocked:
                return port
        return chosen[0] if chosen else 0

    def ollama_host_port(self, ports=()):
        found = self._published_loopback_port(ports, OLLAMA_CONTAINER_PORT)
        if found:
            return found
        return self.read_ai_state().get("ollamaPort") or 0

    def openwebui_host_port(self, ports=()):
        found = self._published_loopback_port(ports, OPENWEBUI_CONTAINER_PORT)
        if found:
            return found
        return self.read_ai_state().get("openWebuiPort") or 0

    def ensure_ai_network(self, sock=None):
        runner = (lambda args, timeout=20: self.run_on(args, timeout=timeout, sock=sock)) if sock is not None else (
            lambda args, timeout=20: self.run(args, timeout=timeout)
        )
        inspected = runner(["network", "inspect", AI_NETWORK], 10)
        if inspected.returncode == 0:
            return ""
        created = runner(["network", "create", AI_NETWORK], 20)
        blob = f"{created.stderr or ''}\n{created.stdout or ''}"
        if created.returncode == 0:
            return ""
        inspected = runner(["network", "inspect", AI_NETWORK], 10)
        if inspected.returncode == 0:
            return ""
        detail = [line.strip() for line in blob.splitlines() if line.strip()]
        return detail[-1][:180] if detail else "Docker could not create the hog-ai network."

    def _gpu_memory_mb(self):
        try:
            result = subprocess.run(
                ["nvidia-smi", "--query-gpu=memory.total", "--format=csv,noheader,nounits"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
        except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
            return 0
        if result.returncode != 0:
            return 0
        for line in (result.stdout or "").splitlines():
            text = line.strip().split(",")[0].strip()
            if text.replace(".", "", 1).isdigit():
                try:
                    return int(float(text))
                except (TypeError, ValueError):
                    continue
        return 0

    def ai_gpu_fields(self):
        _bind_guard_names()
        cached = getattr(self, "_ai_gpu_cache", None)
        now = time.monotonic()
        if cached and now - cached[0] < 20:
            return dict(cached[1])
        ready = False
        name = ""
        try:
            ok, name = self._nvidia_smi()
        except (RuntimeError, OSError, TypeError, ValueError):
            ok, name = False, ""
        memory = self._gpu_memory_mb() if ok else 0
        engine_ok = bool(((self.runtime_fields().get("dockerRuntimes") or {}).get(RUNTIME_ENGINE) or {}).get("ok"))
        toolkit = False
        try:
            toolkit = bool(engine_ok and self.gpu_is_ready())
        except (RuntimeError, OSError, TypeError, ValueError):
            toolkit = False
        ready = bool(ok and toolkit)
        notice = ""
        if not ok:
            notice = "No NVIDIA GPU was detected. Ollama will run on the CPU, which is slower."
        elif not engine_ok:
            notice = "Docker Engine is not available, so Ollama cannot use the NVIDIA GPU."
        elif not toolkit:
            notice = "The NVIDIA Container Toolkit is not ready, so Ollama will run on the CPU. Use the GPU card on Containers to install it."
        elif memory:
            notice = f"NVIDIA GPU is ready ({name or 'NVIDIA'}, {memory} MB). Ollama will use it on Docker Engine."
        else:
            notice = f"NVIDIA GPU is ready ({name or 'NVIDIA'}). Ollama will use it on Docker Engine."
        fields = {
            "ready": ready,
            "name": name,
            "memoryMb": memory,
            "notice": notice,
        }
        self._ai_gpu_cache = (now, fields)
        return dict(fields)

    def ai_disk_fields(self, needed=0):
        _bind_guard_names()
        try:
            usage = shutil.disk_usage(str(self.data))
            free = int(usage.free)
        except (OSError, TypeError, ValueError):
            free = 0
        warning = ""
        if free and free < AI_DISK_WARN_BYTES:
            warning = f"This computer has {format_bytes(free)} free. Model downloads are several gigabytes each."
        try:
            need = int(needed or 0)
        except (TypeError, ValueError):
            need = 0
        if free and need and free < need + 2 * 1024 * 1024 * 1024:
            warning = f"This computer has {format_bytes(free)} free, which may not be enough for that download."
        return {"freeBytes": free, "warning": warning}

    def _prepare_ai_container(self, name, image, ports, env, side):
        _bind_guard_names()
        sock = self.runtime_sock(side)
        problem = self.ensure_ai_network(sock=sock)
        if problem:
            return None, problem
        env = tuple(item for item in env or () if ENV_RE.fullmatch(str(item)))
        gpus = False
        if is_ollama_image(name, image) or name == OLLAMA_NAME:
            mounts = (OLLAMA_MOUNT,)
            existing = self._published_loopback_port(ports, OLLAMA_CONTAINER_PORT)
            host_port = self._pick_loopback_port(existing or self.ollama_host_port(), OLLAMA_HOST_PORTS)
            ports = (("127.0.0.1", str(host_port), OLLAMA_CONTAINER_PORT, "tcp"),)
            self.write_ai_state(ollama_port=host_port)
            gpu = self.ai_gpu_fields()
            if side == RUNTIME_ENGINE and gpu.get("ready"):
                gpus = True
                extra = []
                if NVIDIA_VISIBLE_ENV not in env:
                    extra.append(NVIDIA_VISIBLE_ENV)
                if NVIDIA_CAPS_ENV not in env:
                    extra.append(NVIDIA_CAPS_ENV)
                env = tuple(env) + tuple(extra)
            return (mounts, env, ports, AI_NETWORK, gpus, AI_MEMORY), ""
        if is_open_webui_image(name, image) or name == OPENWEBUI_NAME:
            mounts = (OPENWEBUI_MOUNT,)
            existing = self._published_loopback_port(ports, OPENWEBUI_CONTAINER_PORT)
            host_port = self._pick_loopback_port(existing or self.openwebui_host_port(), OPENWEBUI_HOST_PORTS)
            ports = (("127.0.0.1", str(host_port), OPENWEBUI_CONTAINER_PORT, "tcp"),)
            if OLLAMA_BASE_ENV not in env:
                env = tuple(env) + (OLLAMA_BASE_ENV,)
            self.write_ai_state(open_webui_port=host_port)
            return (mounts, env, ports, AI_NETWORK, False, AI_MEMORY), ""
        return None, "That AI image is not available."

    def _item_state(self, name, items=None):
        rows = items if items is not None else self.items()
        for item in rows or ():
            if isinstance(item, dict) and item.get("name") == name:
                return item
        return {"name": name, "state": "missing", "runtime": self.container_runtime(name), "reason": "", "image": ""}

    def _publish_open_webui(self, port=None):
        port = int(port or self.openwebui_host_port() or 0)
        if not port:
            return "Open WebUI does not have a local port yet.", ""
        return self.publish_port(port, kind="https")

    def openwebui_phone_url(self, ip=None, port=None):
        # The Tailscale certificate is for the MagicDNS name. https://100.x:port
        # fails the handshake, and a browser that is handed the bare name uses
        # http and gets a 400 from the https serve.
        port = int(port or self.openwebui_host_port() or 0)
        if not port:
            return ""
        host = ""
        try:
            name, live = self.tailscale_dns()
        except Exception:
            name, live = "", False
        name = str(name or "").strip().rstrip(".").lower()
        if live and name.endswith(".ts.net") and " " not in name and "/" not in name and len(name) <= 253:
            host = name
        if not host:
            host = str(ip or "").strip()
        if not host:
            try:
                host = self.tailscale_ipv4()
            except Exception:
                host = ""
        if not host:
            return ""
        return f"https://{host}:{port}"

    def openwebui_http_ready(self, port):
        try:
            number = int(port or 0)
        except (TypeError, ValueError):
            return False
        now = time.monotonic()
        if number and getattr(self, "_webui_ready_port", 0) == number and now - getattr(self, "_webui_ready_at", 0) < 8:
            return True
        if not loopback_http_ready(number):
            return False
        self._webui_ready_port = number
        self._webui_ready_at = now
        return True

    def ai_tailnet_fields(self, rows, ollama_port):
        fields = {"shared": False, "apiUrl": "", "dnsUrl": "", "tailscale": False}
        try:
            hosts = self.link_hosts(rows if isinstance(rows, list) else None)
        except Exception:
            return fields
        if not isinstance(hosts, dict):
            return fields
        ip = str(hosts.get("tailscaleIp") or "")
        dns = str(hosts.get("tailscaleDns") or "")
        fields["tailscale"] = bool(ip or dns)
        serve = hosts.get("serve") if isinstance(hosts.get("serve"), dict) else {}
        served = None
        if ollama_port:
            served = serve.get(ollama_port) or serve.get(str(ollama_port))
        if isinstance(served, dict) and served.get("kind") == "tcp":
            try:
                outer = int(served.get("port") or ollama_port)
            except (TypeError, ValueError):
                outer = int(ollama_port)
            fields["shared"] = True
            if ip:
                fields["apiUrl"] = f"http://{ip}:{outer}"
            if dns:
                fields["dnsUrl"] = f"http://{dns}:{outer}"
        return fields

    def _ai_payload(self, ok, error="", notice=""):
        payload = self.ai_status(models=False)
        payload["ok"] = bool(ok)
        payload["error"] = error
        if notice:
            payload["notice"] = notice
        return payload

    def share_ai_tailnet(self):
        rows = self.container_rows()
        ollama = self._item_state(OLLAMA_NAME, rows)
        if ollama.get("state") != "running":
            return self._ai_payload(False, "Start Ollama first. Sharing publishes the runner already on this computer.")
        port = int(self.ollama_host_port() or 0)
        if port not in OLLAMA_HOST_PORTS:
            return self._ai_payload(False, "Ollama is not on a local port Hog can share.")
        _dns, live = self.tailscale_dns()
        if not live:
            return self._ai_payload(False, "Start Tailscale and sign in, then share.")
        problem, enable = self.publish_port(port, kind="tcp")
        if problem:
            return self._ai_payload(False, problem)
        self._link_hosts_cache = None
        note = "Shared on your tailnet. Any device signed into this tailnet can call the API. It has no login. Funnel stays off."
        webui = self._item_state(OPENWEBUI_NAME, rows)
        if webui.get("state") == "running":
            web_problem, _web_enable = self._publish_open_webui()
            if web_problem:
                note = f"{note} The chat page was not published: {web_problem}"
        if enable:
            note = f"Allow Tailscale serve once if your phone asks. {note}"
        return self._ai_payload(True, notice=note)

    def unshare_ai_tailnet(self):
        port = int(self.ollama_host_port() or 11434)
        if port not in OLLAMA_HOST_PORTS:
            port = 11434
        _dns, live = self.tailscale_dns()
        if not live:
            return self._ai_payload(False, "Tailscale is not running.")
        text, code = self.capture(
            ["exec", "tailscale", "tailscale", "serve", f"--tcp={port}", "off"],
            timeout=10,
            sock=self.container_sock("tailscale"),
        )
        self._link_hosts_cache = None
        if code != 0:
            detail = [line.strip() for line in (text or "").splitlines() if line.strip()]
            return self._ai_payload(False, detail[-1][:180] if detail else "Tailscale did not stop sharing.")
        return self._ai_payload(True, notice="Stopped sharing the Ollama API. The chat page, if you started it, stays published.")

    def ask_ai(self, raw):
        try:
            body = json.loads(raw) if str(raw or "").lstrip().startswith("{") else None
        except json.JSONDecodeError:
            body = None
        if not isinstance(body, dict):
            body = {}
        model = str(body.get("model") or "").strip().lower()
        prompt = str(body.get("prompt") or "").strip()
        host = str(body.get("host") or "").strip()
        payload = self.ai_status(models=False)
        payload["aiChat"] = True
        if not valid_model_name(model):
            payload["ok"] = False
            payload["error"] = "Use a model name like qwen2.5-coder:14b."
            return payload
        if not prompt or len(prompt) > 4000:
            payload["ok"] = False
            payload["error"] = "Write a question of 4000 characters or less."
            return payload
        if host:
            base = allowed_ollama_base(host)
            if not base:
                payload["ok"] = False
                payload["error"] = "Use this computer, or a tailnet address like http://100.x.y.z:11434."
                return payload
        else:
            base = self._ollama_base_url()
            if not base:
                payload["ok"] = False
                payload["error"] = "Start Ollama first."
                return payload
        data = json.dumps({
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "stream": False,
        }).encode("utf-8")
        request = urllib.request.Request(
            base + "/api/chat",
            data=data,
            method="POST",
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        opener = urllib.request.build_opener(_NoRedirect)
        try:
            with opener.open(request, timeout=120) as response:
                raw_body = response.read(1_000_000)
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError, ValueError):
            payload["ok"] = False
            payload["error"] = "That model did not answer. Check that it is installed on the computer you chose."
            return payload
        try:
            parsed = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            payload["ok"] = False
            payload["error"] = "Ollama did not return a chat reply."
            return payload
        message = parsed.get("message") if isinstance(parsed, dict) else None
        text = str(message.get("content") or "").strip() if isinstance(message, dict) else ""
        if not text:
            payload["ok"] = False
            payload["error"] = "The model returned an empty reply."
            return payload
        if len(text) > 6000:
            text = text[:6000] + "…"
        shown = "This computer" if base.startswith("http://127.0.0.1:") else base
        payload["ok"] = True
        payload["error"] = ""
        payload["aiReply"] = {"model": model, "text": text, "where": shown}
        return payload

    def phone_ai_status(self):
        """What the paired phone may see: whether Ollama is up, and chat model names."""
        rows = self.container_rows()
        running = self._item_state(OLLAMA_NAME, rows).get("state") == "running"
        models = []
        error = ""
        if not running:
            error = "Start Ollama on the computer."
        else:
            installed, model_error = self.list_ai_models()
            if model_error:
                error = str(model_error)[:300]
            else:
                for row in installed:
                    name = str((row or {}).get("name") or "")
                    if name and "embed" not in name and name not in models:
                        models.append(name)
        return {"ok": True, "running": running, "models": models[:40], "error": error, "model": "", "text": ""}

    def phone_ai_ask(self, raw):
        """Ask the model on this computer. A host in the body is ignored."""
        try:
            body = json.loads(str(raw or "")) if str(raw or "").lstrip().startswith("{") else {}
        except json.JSONDecodeError:
            body = {}
        if not isinstance(body, dict):
            body = {}
        payload = self.ask_ai(json.dumps({
            "model": str(body.get("model") or ""),
            "prompt": str(body.get("prompt") or ""),
        }))
        reply = payload.get("aiReply") if isinstance(payload.get("aiReply"), dict) else {}
        text = str(reply.get("text") or "")
        return {
            "ok": payload.get("ok") is True and bool(text),
            "running": True,
            "models": [],
            "error": "" if text else str(payload.get("error") or "The model did not answer.")[:300],
            "model": str(reply.get("model") or "")[:80],
            "text": text[:6000],
        }

    def _ollama_base_url(self):
        port = self.ollama_host_port()
        if not port:
            return ""
        return f"http://127.0.0.1:{port}"

    def ollama_http(self, method, path, body=None, timeout=20):
        base = self._ollama_base_url()
        if not base:
            return None, "Start Ollama first."
        if not str(path or "").startswith("/"):
            return None, "That request is not available."
        url = base + path
        data = None
        headers = {"Accept": "application/json"}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(url, data=data, method=str(method or "GET").upper(), headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read()
                if len(raw) > 4 * 1024 * 1024:
                    return None, "That Ollama response was too large."
                if not raw:
                    return {}, ""
                try:
                    parsed = json.loads(raw.decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    return None, "Ollama did not return JSON."
                return parsed, ""
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode("utf-8", errors="replace")[:180]
            except OSError:
                detail = ""
            return None, detail or f"Ollama returned HTTP {exc.code}."
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            return None, _ollama_connect_error(exc)

    def _model_row(self, item, gpu_mb=0):
        _bind_guard_names()
        if not isinstance(item, dict):
            return None
        name = str(item.get("name") or item.get("model") or "").strip()
        if not valid_model_name(name):
            return None
        try:
            size = int(item.get("size") or 0)
        except (TypeError, ValueError):
            size = 0
        details = item.get("details") if isinstance(item.get("details"), dict) else {}
        parameter = str(details.get("parameter_size") or item.get("parameter_size") or "")
        quantization = str(details.get("quantization_level") or item.get("quantization_level") or "")
        vram = estimate_model_vram_mb(size)
        fit = "unknown"
        if gpu_mb and vram:
            fit = "fits" if vram <= gpu_mb else "tight" if vram <= gpu_mb + 1024 else "over"
        elif not gpu_mb:
            fit = "cpu"
        return {
            "name": name,
            "size": size,
            "sizeLabel": format_bytes(size) if size else "",
            "vramMb": vram,
            "parameter": parameter,
            "quantization": quantization,
            "fit": fit,
        }

    def list_ai_models(self):
        payload, error = self.ollama_http("GET", "/api/tags", timeout=15)
        if error:
            return [], error
        models = []
        gpu_mb = self.ai_gpu_fields().get("memoryMb") or 0
        for item in (payload or {}).get("models") or []:
            row = self._model_row(item, gpu_mb)
            if row:
                models.append(row)
        return models, ""

    def ai_status_fields(self, models=False, items=None):
        _bind_guard_names()
        rows = items if items is not None else self.container_rows()
        ollama = self._item_state(OLLAMA_NAME, rows)
        webui = self._item_state(OPENWEBUI_NAME, rows)
        gpu = self.ai_gpu_fields()
        disk = self.ai_disk_fields()
        ollama_port = self.ollama_host_port()
        webui_port = self.openwebui_host_port()
        ts_ip = ""
        try:
            if any(isinstance(item, dict) and item.get("name") == "tailscale" and item.get("state") == "running" for item in rows):
                ts_ip = self.tailscale_ipv4()
        except (RuntimeError, OSError):
            ts_ip = ""
        webui_ready = bool(webui.get("state") == "running" and webui_port and self.openwebui_http_ready(webui_port))
        phone = self.openwebui_phone_url(ts_ip, webui_port) if webui_ready and ts_ip else ""
        installed, model_error = ([], "")
        if models and ollama.get("state") == "running":
            installed, model_error = self.list_ai_models()
        installed_names = {str(row.get("name") or "") for row in installed}
        suggestions = []
        for item in AI_MODEL_SUGGESTIONS:
            vram = int(item["vramMb"])
            fit = "cpu"
            if gpu.get("memoryMb"):
                memory = int(gpu["memoryMb"])
                fit = "fits" if vram <= memory else "tight" if vram <= memory + 1024 else "over"
            suggestions.append({**item, "fit": fit, "installed": _model_is_installed(item["name"], installed_names)})
        return {
            "ai": {
                "network": AI_NETWORK,
                "ollama": {
                    "name": OLLAMA_NAME,
                    "image": OLLAMA_IMAGE,
                    "state": ollama.get("state") or "missing",
                    "runtime": ollama.get("runtime") or self.container_runtime(OLLAMA_NAME),
                    "reason": ollama.get("reason") or "",
                    "gpu": bool(gpu.get("ready") and (ollama.get("runtime") or "") == RUNTIME_ENGINE and ollama.get("state") == "running"),
                    "port": ollama_port,
                    "localUrl": f"http://127.0.0.1:{ollama_port}" if ollama_port and ollama.get("state") == "running" else "",
                },
                "openWebui": {
                    "name": OPENWEBUI_NAME,
                    "image": OPENWEBUI_IMAGE,
                    "state": webui.get("state") or "missing",
                    "runtime": webui.get("runtime") or self.container_runtime(OPENWEBUI_NAME),
                    "reason": webui.get("reason") or "",
                    "port": webui_port,
                    "localUrl": f"http://127.0.0.1:{webui_port}" if webui_ready else "",
                    "phoneUrl": phone,
                    "starting": bool(webui.get("state") == "running" and webui_port and not webui_ready),
                },
                "gpu": gpu,
                "disk": disk,
                "models": installed,
                "modelsListed": bool(models),
                "modelsError": model_error,
                "suggestions": suggestions,
                "groups": [{"id": item[0], "title": item[1], "blurb": item[2]} for item in AI_MODEL_GROUPS],
                "tailnet": self.ai_tailnet_fields(rows, ollama_port),
                "libraryUrl": OLLAMA_LIBRARY_URL,
                "editor": self.editor_status_fields(
                    installed_names if models else None,
                    ollama.get("state") or "missing",
                ),
                "code": self.code_chat_fields(
                    rows,
                    ollama.get("state") or "missing",
                    installed if models and ollama.get("state") == "running" and not model_error else None,
                    check_image=models,
                ),
            }
        }

    def ai_status(self, models=False):
        payload = self.engine_status()
        payload.update(self.ai_status_fields(models=models, items=payload.get("items")))
        return payload

    def pull_ai_model(self, name, progress=None):
        model = str(name or "").strip().lower()
        if not valid_model_name(model):
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = "Use a model name like llama3.1:8b."
            return payload
        disk = self.ai_disk_fields()
        if disk.get("warning") and disk.get("freeBytes") and disk["freeBytes"] < 3 * 1024 * 1024 * 1024:
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = disk["warning"]
            return payload
        base = self._ollama_base_url()
        if not base:
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = "Start Ollama first."
            return payload
        body = json.dumps({"name": model, "stream": True}).encode("utf-8")
        request = urllib.request.Request(
            base + "/api/pull",
            data=body,
            method="POST",
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        last = {"name": model, "status": "", "percent": None, "error": ""}
        try:
            with urllib.request.urlopen(request, timeout=600) as response:
                last = {"name": model, "status": "Starting download…", "percent": None, "error": ""}
                if callable(progress):
                    try:
                        progress({"ok": True, "error": "", "aiPull": last, **self.ai_status_fields(models=False)})
                    except Exception:
                        pass
                for raw in response:
                    line = raw.decode("utf-8", errors="replace").strip()
                    if not line:
                        continue
                    try:
                        event = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if not isinstance(event, dict):
                        continue
                    status = str(event.get("status") or event.get("error") or "Downloading…")[:160]
                    completed = event.get("completed")
                    total = event.get("total")
                    percent = None
                    try:
                        if total and completed is not None and int(total) > 0:
                            percent = max(0, min(100, int(int(completed) * 100 / int(total))))
                    except (TypeError, ValueError):
                        percent = None
                    last = {
                        "name": model,
                        "status": status,
                        "percent": percent,
                        "error": str(event.get("error") or ""),
                    }
                    if callable(progress):
                        try:
                            progress({"ok": not last["error"], "error": last["error"], "aiPull": last, **self.ai_status_fields(models=False)})
                        except Exception:
                            pass
                    if event.get("error"):
                        break
        except urllib.error.HTTPError as exc:
            last["error"] = f"Ollama returned HTTP {exc.code}."
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            last["status"] = ""
            last["error"] = _ollama_connect_error(exc)
        payload = self.ai_status(models=True)
        payload["aiPull"] = last
        if last.get("error"):
            payload["ok"] = False
            payload["error"] = last["error"]
        else:
            payload["notice"] = f"Downloaded {model}."
        return payload

    def delete_ai_model(self, name):
        model = str(name or "").strip().lower()
        if not valid_model_name(model):
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = "Use a model name like llama3.1:8b."
            return payload
        _payload, error = self.ollama_http("DELETE", "/api/delete", {"name": model}, timeout=30)
        payload = self.ai_status(models=True)
        if error:
            payload["ok"] = False
            payload["error"] = error
            return payload
        payload["notice"] = f"Deleted {model}."
        return payload


    def _user_home(self):
        return Path.home()

    def _which(self, name):
        return shutil.which(name)

    def editor_status_fields(self, installed_names=None, ollama_state=""):
        editor = detect_code_editor(home=self._user_home(), which=self._which, runner=self.run_argv)
        known = installed_names is not None
        names = set(installed_names or ())
        running = ollama_state == "running"
        models = []
        missing = []
        for item in CONTINUE_MODELS:
            installed = bool(known and running and _model_is_installed(item["name"], names))
            models.append({**item, "installed": installed})
            if known and running and not installed:
                missing.append(item["name"])
        return {
            "found": bool(editor.get("found")),
            "command": editor.get("command") or "",
            "appId": editor.get("appId") or "",
            "label": editor.get("label") or "",
            "continueInstalled": continue_extension_installed(self._user_home()),
            "configExists": continue_config_path(self._user_home()).is_file(),
            "configPath": "~/.continue/config.yaml",
            "downloadUrl": VSCODE_DOWNLOAD_URL,
            "marketplaceUrl": CONTINUE_MARKETPLACE_URI,
            "models": models,
            "missingModels": missing,
            "ollamaRunning": running,
            "modelsKnown": bool(known and running),
        }

    def install_continue_extension(self):
        editor = detect_code_editor(home=self._user_home(), which=self._which, runner=self.run_argv)
        if not editor.get("found"):
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = "Install Visual Studio Code first. Use the link on this card."
            return payload
        argv = continue_install_argv(editor)
        if not argv or argv[-2:] != ("--install-extension", CONTINUE_EXTENSION_ID):
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = "Could not build the Continue install command."
            return payload
        error = ""
        try:
            result = self.run_argv(argv, timeout=120)
        except (OSError, subprocess.TimeoutExpired, FileNotFoundError) as exc:
            result = None
            error = str(exc)[:180] or "Could not start the editor."
        else:
            if result.returncode != 0:
                error = ((result.stderr or result.stdout or "The editor did not install Continue.").strip())[:180]
            else:
                payload = self.ai_status(models=True)
                payload["notice"] = f"Installed Continue in {editor.get('label') or 'the editor'}."
                return payload
        opened = self.open_continue_marketplace()
        payload = self.ai_status(models=True)
        if opened:
            payload["notice"] = "Could not install from the command line, so Hog opened the Continue extension in your editor."
            return payload
        payload["ok"] = False
        payload["error"] = error or "Could not install Continue."
        return payload

    def open_continue_marketplace(self):
        argv = continue_marketplace_argv(which=self._which)
        if not argv or allowed_continue_marketplace_uri(argv[-1]) != CONTINUE_MARKETPLACE_URI:
            return False
        try:
            result = self.run_argv(argv, timeout=8)
        except (OSError, subprocess.TimeoutExpired, FileNotFoundError):
            return False
        return result.returncode == 0

    def write_continue_config(self):
        port = self.ollama_host_port() or 11434
        if port not in OLLAMA_HOST_PORTS:
            port = 11434
        api_base = f"http://127.0.0.1:{port}"
        try:
            _path, backup = write_continue_config_file(home=self._user_home(), api_base=api_base)
        except OSError as exc:
            payload = self.ai_status(models=True)
            payload["ok"] = False
            payload["error"] = str(exc)[:180] or "Could not write ~/.continue/config.yaml."
            return payload
        payload = self.ai_status(models=True)
        if backup is not None:
            payload["notice"] = f"Wrote ~/.continue/config.yaml. Previous file saved as {backup.name}."
        else:
            payload["notice"] = "Wrote ~/.continue/config.yaml for local Ollama."
        return payload

    def pull_continue_models(self, progress=None):
        status = self.ai_status(models=True)
        editor = (status.get("ai") or {}).get("editor") or {}
        if not editor.get("ollamaRunning"):
            status["ok"] = False
            status["error"] = "Start Ollama first."
            return status
        missing = [name for name in (editor.get("missingModels") or []) if valid_model_name(name)]
        if not missing:
            status["notice"] = "The Continue models are already installed."
            return status
        downloaded = []
        last = status
        for name in missing:
            last = self.pull_ai_model(name, progress=progress)
            if last.get("ok") is False or (last.get("aiPull") or {}).get("error"):
                if downloaded:
                    detail = last.get("error") or "Ollama did not finish that download."
                    last["error"] = f"Downloaded {', '.join(downloaded)}, but failed on {name}. {detail}"
                return last
            downloaded.append(name)
        last["notice"] = "Downloaded " + ", ".join(downloaded) + "."
        return last


    def code_state_path(self):
        return self.data / "ai-code.json"

    def read_code_state(self):
        try:
            raw = json.loads(self.code_state_path().read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            raw = {}
        if not isinstance(raw, dict):
            raw = {}
        folder = str(raw.get("folder") or "")
        if len(folder) > CODE_CHAT_PATH_MAX or any(ch in folder for ch in ("\n", "\r", "\x00")):
            folder = ""
        running_folder = str(raw.get("runningFolder") or "")
        if len(running_folder) > CODE_CHAT_PATH_MAX or any(ch in running_folder for ch in ("\n", "\r", "\x00")):
            running_folder = ""
        try:
            port = int(raw.get("port") or 0)
        except (TypeError, ValueError):
            port = 0
        return {
            "folder": folder,
            "model": code_chat_model_name(raw.get("model")),
            "port": port if port in CODE_CHAT_HOST_PORTS else 0,
            "runningFolder": running_folder,
            "runningModel": code_chat_model_name(raw.get("runningModel")),
        }

    def write_code_state(self, **changes):
        state = self.read_code_state()
        for key, value in changes.items():
            if key in state:
                state[key] = value
        self.data.mkdir(parents=True, exist_ok=True)
        path = self.code_state_path()
        temporary = path.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
        os.chmod(temporary, 0o600)
        temporary.replace(path)
        return self.read_code_state()

    def _code_uid_gid(self):
        uid = getattr(os, "getuid", lambda: 1000)()
        gid = getattr(os, "getgid", lambda: 1000)()
        return int(uid), int(gid)

    def code_git_identity(self, folder):
        git = self._which("git")
        if not git:
            return {}
        found = {}
        for key in ("name", "email"):
            try:
                result = self.run_argv([str(git), "-C", str(folder), "config", "--get", f"user.{key}"], timeout=5)
            except (OSError, subprocess.TimeoutExpired):
                continue
            if getattr(result, "returncode", 1) == 0:
                value = clean_git_identity((result.stdout or "").strip())
                if value:
                    found[key] = value
        return found

    def _code_chat_side(self):
        _bind_guard_names()
        side = self.container_runtime(OLLAMA_NAME)
        return side if valid_runtime(side) else RUNTIME_ENGINE

    def code_chat_fields(self, rows=None, ollama_state="", installed=None, check_image=False):
        state = self.read_code_state()
        item = self._item_state(CODE_CHAT_NAME, rows if rows is not None else [])
        container_state = item.get("state") or "missing"
        running = container_state == "running"
        port = state.get("port") or 0
        folder = state.get("folder") or ""
        folder_error = ""
        git = ""
        if folder:
            _resolved, folder_error, git = code_chat_folder(folder, home=self._user_home(), data=self.data)
        models = []
        if installed is not None:
            for row in installed:
                name = code_chat_model_name((row or {}).get("name") if isinstance(row, dict) else row)
                if name and name not in models:
                    models.append(name)
        selected = state.get("model") or ""
        if not selected:
            selected = CODE_CHAT_DEFAULT_MODEL
        image_present = None
        if check_image:
            try:
                image_present = self.image_exists(CODE_CHAT_IMAGE, sock=self.runtime_sock(self._code_chat_side()))
            except Exception:
                image_present = None
        return {
            "name": CODE_CHAT_NAME,
            "image": CODE_CHAT_IMAGE,
            "imagePresent": image_present,
            "state": container_state,
            "reason": item.get("reason") or "",
            "running": running,
            "port": port,
            "localUrl": f"http://127.0.0.1:{port}" if running and port else "",
            "folder": folder,
            "folderError": folder_error,
            "git": git,
            "model": selected,
            "defaultModel": CODE_CHAT_DEFAULT_MODEL,
            "runningModel": (state.get("runningModel") or "") if running else "",
            "runningFolder": (state.get("runningFolder") or "") if running else "",
            "models": models,
            "modelsKnown": installed is not None,
            "ollamaRunning": ollama_state == "running",
        }

    def _code_payload(self, ok=True, error="", notice=""):
        payload = self.ai_status(models=True)
        if not ok:
            payload["ok"] = False
            payload["error"] = error
        elif notice:
            payload["notice"] = notice
        return payload

    def set_code_folder(self, path):
        folder, error, _git = code_chat_folder(path, home=self._user_home(), data=self.data)
        if folder is None:
            return self._code_payload(False, error)
        self.write_code_state(folder=str(folder))
        return self._code_payload(True)

    def _parse_code_request(self, raw):
        try:
            request = json.loads(str(raw or "") or "{}")
        except json.JSONDecodeError:
            return None
        if not isinstance(request, dict):
            return None
        return {
            "model": str(request.get("model") or ""),
            "folder": str(request.get("folder") or ""),
        }

    def _stream_pull(self, image, sock=None, progress=None, timeout=CODE_CHAT_PULL_TIMEOUT):
        _bind_guard_names()
        if not valid_image(image):
            return "That image name is not allowed."
        last = {"name": image, "status": "Starting download…", "percent": None}

        def send(force=False):
            if not callable(progress):
                return
            now = time.monotonic()
            if not force and now - send.at < 1.5:
                return
            send.at = now
            try:
                progress({"ok": True, "error": "", "codePull": dict(last), **self.ai_status_fields(models=False)})
            except Exception:
                pass

        send.at = 0.0
        send(force=True)
        try:
            proc = subprocess.Popen(
                [self.docker, "pull", image],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                start_new_session=True,
                env=docker_host_env(sock) if sock else None,
            )
        except (OSError, FileNotFoundError):
            return "Docker is not installed."
        layers = {}
        tail = []
        started = time.monotonic()
        try:
            for line in proc.stdout:
                text = line.strip()
                if not text:
                    continue
                tail = (tail + [text])[-6:]
                percent, status = pull_layer_progress(layers, text)
                if status:
                    last = {"name": image, "status": status, "percent": percent}
                    send()
                if time.monotonic() - started > timeout:
                    raise subprocess.TimeoutExpired(proc.args, timeout)
            code = proc.wait(timeout=60)
        except subprocess.TimeoutExpired:
            try:
                if hasattr(os, "killpg"):
                    os.killpg(proc.pid, signal.SIGTERM)
                else:
                    proc.terminate()
            except (ProcessLookupError, OSError):
                pass
            return "Docker did not finish downloading the Code chat image."
        if code != 0:
            blob = "\n".join(tail)
            if docker_offline(blob):
                return "Docker is not running."
            return (tail[-1][:180] if tail else "Docker did not download the Code chat image.")
        last = {"name": image, "status": "Downloaded", "percent": 100}
        send(force=True)
        return ""

    def start_code_chat(self, raw="", progress=None):
        _bind_guard_names()
        request = self._parse_code_request(raw)
        if request is None:
            return self._code_payload(False, "Pick a model and a project folder.")
        model = code_chat_model_name(request["model"])
        if not model:
            return self._code_payload(False, "Pick an installed Ollama chat model.")
        folder, error, git = code_chat_folder(request["folder"], home=self._user_home(), data=self.data)
        if folder is None:
            return self._code_payload(False, error)
        self.write_code_state(folder=str(folder), model=model)
        rows = self.container_rows()
        ollama = self._item_state(OLLAMA_NAME, rows)
        if ollama.get("state") != "running":
            return self._code_payload(False, "Start Ollama first. Press Run Ollama on this page.")
        installed, model_error = self.list_ai_models()
        if model_error:
            return self._code_payload(False, model_error)
        names = {str(row.get("name") or "") for row in installed}
        if not _model_is_installed(model, names):
            return self._code_payload(False, f"{model} is not installed in Ollama. Pull it from the library first.")
        side = self._code_chat_side()
        if side == RUNTIME_ENGINE and not self.runtime_available(RUNTIME_ENGINE):
            return self._code_payload(False, "Docker Engine is not available.")
        sock = self.runtime_sock(side)
        problem = self.ensure_ai_network(sock=sock)
        if problem:
            return self._code_payload(False, problem)
        if not self.image_exists(CODE_CHAT_IMAGE, sock=sock):
            problem = self._stream_pull(CODE_CHAT_IMAGE, sock=sock, progress=progress)
            if problem:
                payload = self._code_payload(False, problem)
                payload["codePull"] = {"name": CODE_CHAT_IMAGE, "status": "", "percent": None}
                return payload
        self.save_runtime(CODE_CHAT_NAME, side)
        runner = self._docker_runner(sock)
        info, _error = self.inspect_on(CODE_CHAT_NAME, sock=sock)
        state = self.read_code_state()
        if info is not None:
            labels = ((info.get("Config") or {}).get("Labels") or {}) if isinstance(info.get("Config"), dict) else {}
            if not isinstance(labels, dict) or labels.get("hog.role") != "code-chat":
                return self._code_payload(False, f"A container named {CODE_CHAT_NAME} already exists and was not made by Hog.")
            removed = runner(["rm", "-f", CODE_CHAT_NAME], timeout=40)
            if removed.returncode != 0:
                detail = f"{removed.stderr or ''}\n{removed.stdout or ''}".strip().splitlines()
                return self._code_payload(False, detail[-1][:180] if detail else "Docker did not stop the old Code chat.")
        port = self._pick_loopback_port(state.get("port") or 0, CODE_CHAT_HOST_PORTS)
        uid, gid = self._code_uid_gid()
        identity = self.code_git_identity(folder) if git == "repo" else self.code_git_identity(self._user_home())
        try:
            args = code_chat_run_args(folder, model, port, uid, gid, identity=identity)
        except ValueError as exc:
            return self._code_payload(False, str(exc))
        result = runner(args, timeout=120)
        blob = f"{result.stderr or ''}\n{result.stdout or ''}"
        if result.returncode != 0:
            if docker_offline(blob):
                return self._code_payload(False, "Docker is not running.")
            detail = [line.strip() for line in blob.splitlines() if line.strip()]
            return self._code_payload(False, detail[-1][:180] if detail else "Docker did not start Code chat.")
        info, error = self.inspect_on(CODE_CHAT_NAME, sock=sock)
        reason = assess(info, CODE_CHAT_NAME, self.data) if info else (error or "Docker did not describe Code chat.")
        if reason:
            runner(["rm", "-f", CODE_CHAT_NAME], timeout=20)
            return self._code_payload(False, reason)
        self.write_code_state(port=port, runningFolder=str(folder), runningModel=model)
        notice = f"Code chat is starting with {model} on {folder.name}. Press Open in a few seconds."
        if git != "repo":
            notice += " This folder was not a git repo, so Aider will create one and commit each edit."
        payload = self._code_payload(True, notice=notice)
        payload["codePull"] = {"name": CODE_CHAT_IMAGE, "status": "", "percent": None}
        return payload

    def stop_code_chat(self):
        _bind_guard_names()
        side = self.container_runtime(CODE_CHAT_NAME)
        sock = self.runtime_sock(side if valid_runtime(side) else self._code_chat_side())
        info, error = self.inspect_on(CODE_CHAT_NAME, sock=sock)
        if info is None:
            self.write_code_state(runningFolder="", runningModel="")
            if error == "Docker is not running.":
                return self._code_payload(False, error)
            return self._code_payload(True, notice="Code chat is not running.")
        labels = ((info.get("Config") or {}).get("Labels") or {}) if isinstance(info.get("Config"), dict) else {}
        if not isinstance(labels, dict) or labels.get("hog.role") != "code-chat":
            return self._code_payload(False, f"{CODE_CHAT_NAME} was not made by Hog, so Hog left it alone.")
        result = self._docker_runner(sock)(["rm", "-f", CODE_CHAT_NAME], timeout=40)
        if result.returncode != 0:
            detail = f"{result.stderr or ''}\n{result.stdout or ''}".strip().splitlines()
            return self._code_payload(False, detail[-1][:180] if detail else "Docker did not stop Code chat.")
        self.write_code_state(runningFolder="", runningModel="")
        return self._code_payload(True, notice="Stopped Code chat. Your files and Aider's commits stay in the project folder.")

