import os
import subprocess
import tempfile
import unittest
from pathlib import Path

import guard as guard_module
from guard import (
    DOCKER_DESKTOP_INSTALL_TIMEOUT,
    DOCKER_ENGINE_INSTALL_TIMEOUT,
    NVIDIA_TOOLKIT_INSTALL_TIMEOUT,
    WSL_INSTALL_TIMEOUT,
    Guard,
    decode_wsl_text,
    parse_wsl_verbose,
    scrub_docker_wsl_integration,
    windows_desktop_install_args,
    windows_docker_copy,
    windows_engine_distro,
    windows_engine_install_script,
    windows_nvidia_toolkit_script,
    is_engine_docker_sock,
    unix_docker_host,
    windows_to_wsl_path,
    windows_wsl_child_env,
    windows_wsl_install_argv,
    windows_wsl_platform_ready,
    with_restart_unless_stopped,
    wsl_distro_allowed,
    WINDOWS_DESKTOP_INSTALLER_URL,
)


WSL_LIST = """
  NAME                      STATE           VERSION
* Ubuntu                    Stopped         2
  salad-enterprise-linux    Running         2
  docker-desktop            Running         2
"""


class WindowsDockerParseTest(unittest.TestCase):
    def test_wsl_list_skips_salad_and_prefers_ubuntu(self):
        text = decode_wsl_text(WSL_LIST.encode("utf-16"))
        default, names = parse_wsl_verbose(text)
        self.assertEqual(default, "Ubuntu")
        self.assertEqual(names, ["Ubuntu", "salad-enterprise-linux", "docker-desktop"])
        self.assertEqual(windows_engine_distro(names), "Ubuntu")
        self.assertFalse(wsl_distro_allowed("salad-enterprise-linux"))
        self.assertFalse(wsl_distro_allowed("docker-desktop"))
        self.assertFalse(wsl_distro_allowed("docker-desktop-data"))
        self.assertTrue(wsl_distro_allowed("Ubuntu"))

    def test_only_salad_is_not_an_engine_distro(self):
        self.assertEqual(windows_engine_distro(["salad-enterprise-linux", "docker-desktop"]), "")
        self.assertEqual(windows_engine_distro(["Fedora"]), "")

    def test_engine_script_is_apt_and_does_not_name_salad(self):
        script = windows_engine_install_script()
        self.assertIn("docker-ce", script)
        self.assertIn("https://download.docker.com/linux/", script)
        self.assertNotIn("sudo ", script)
        self.assertNotIn("usermod", script)
        self.assertNotIn("salad", script.lower())
        self.assertNotIn("--shutdown", script)
        self.assertNotIn("\r", script)

    def test_nvidia_toolkit_script_strips_sudo_and_never_names_salad(self):
        script = windows_nvidia_toolkit_script()
        self.assertIn("set -eu", script)
        self.assertIn("apt-get install -y nvidia-container-toolkit", script)
        self.assertIn("nvidia-ctk runtime configure --runtime=docker", script)
        self.assertIn("systemctl restart docker", script)
        self.assertNotIn("sudo ", script)
        self.assertNotIn("salad", script.lower())
        self.assertNotIn("--shutdown", script)
        self.assertNotIn("\r", script)
        configure = windows_nvidia_toolkit_script(configure_only=True)
        self.assertNotIn("apt-get", configure)
        self.assertIn("nvidia-ctk runtime configure --runtime=docker", configure)
        self.assertIn("systemctl restart docker", configure)
        self.assertNotIn("sudo ", configure)

    def test_windows_path_and_desktop_args(self):
        self.assertEqual(
            windows_to_wsl_path(r"C:\Users\kenne\AppData\Roaming\hog\docker-engine-install.sh"),
            "/mnt/c/Users/kenne/AppData/Roaming/hog/docker-engine-install.sh",
        )
        args = windows_desktop_install_args()
        self.assertEqual(args[:2], ["install", "--user"])
        self.assertIn("--backend=wsl-2", args)
        self.assertIn("--no-windows-containers", args)
        self.assertTrue(WINDOWS_DESKTOP_INSTALLER_URL.startswith("https://desktop.docker.com/"))
        self.assertEqual(windows_wsl_install_argv(), ["wsl.exe", "--install", "--no-distribution"])
        self.assertNotIn("--shutdown", windows_wsl_install_argv())
        self.assertFalse(windows_wsl_platform_ready("", "The Windows Subsystem for Linux is not installed.", 1))
        self.assertTrue(windows_wsl_platform_ready("Default Version: 2\n", "", 0))

    def test_user_desktop_install_path_is_found(self):
        with tempfile.TemporaryDirectory() as folder:
            exe = Path(folder) / "Programs" / "DockerDesktop" / "Docker Desktop.exe"
            exe.parent.mkdir(parents=True)
            exe.write_bytes(b"MZ")
            old = os.environ.get("LOCALAPPDATA")
            os.environ["LOCALAPPDATA"] = folder
            try:
                from guard import windows_desktop_exe_candidates
                found = [path for path in windows_desktop_exe_candidates() if path.is_file()]
            finally:
                if old is None:
                    os.environ.pop("LOCALAPPDATA", None)
                else:
                    os.environ["LOCALAPPDATA"] = old
        self.assertEqual(found, [exe])

    def test_salad_is_removed_from_desktop_integration(self):
        cleaned = scrub_docker_wsl_integration(
            {
                "integratedWslDistros": ["Ubuntu", "salad-enterprise-linux"],
                "enableIntegrationWithDefaultWslDistro": True,
            },
            "salad-enterprise-linux",
        )
        self.assertEqual(cleaned["integratedWslDistros"], ["Ubuntu"])
        self.assertFalse(cleaned["enableIntegrationWithDefaultWslDistro"])
        kept = scrub_docker_wsl_integration(
            {"integratedWslDistros": ["Ubuntu"], "enableIntegrationWithDefaultWslDistro": True},
            "Ubuntu",
        )
        self.assertTrue(kept["enableIntegrationWithDefaultWslDistro"])
        self.assertIn("Salad", windows_docker_copy("Ubuntu")["dockerEngineInstallConfirm"])


def _quiet(folder):
    guard = Guard(folder, docker="docker")
    guard._is_windows = lambda: True
    guard.engine_status = lambda: {"ok": True, "error": "", "docker": False, "items": []}
    guard.docker_running = lambda: False
    guard.docker_install_fields = lambda: {
        "dockerPlatform": "windows",
        "dockerEngineCanInstall": True,
        "dockerDesktopCanInstall": True,
        "dockerGroupCanJoin": False,
    }
    guard.windows_wsl_list = lambda: ("Ubuntu", ["Ubuntu", "salad-enterprise-linux"])
    guard._windows_engine_probe = lambda: {
        "ok": False,
        "installed": False,
        "running": False,
        "permission": True,
        "info": None,
        "distro": "Ubuntu",
    }
    return guard


class WindowsDockerInstallTest(unittest.TestCase):
    def test_run_wsl_refuses_salad_and_shutdown_before_starting_anything(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = Guard(folder, docker="docker")

            def explode(*_args, **_kwargs):
                raise AssertionError("wsl was started")

            guard_module.subprocess.run = explode
            try:
                with self.assertRaises(RuntimeError) as salad:
                    guard.run_wsl(["wsl.exe", "-d", "salad-enterprise-linux", "-e", "true"])
                with self.assertRaises(RuntimeError) as shutdown:
                    guard.run_wsl(["wsl.exe", "--shutdown"])
            finally:
                guard_module.subprocess.run = subprocess.run
        self.assertIn("will not", str(salad.exception).lower())
        self.assertIn("will not", str(shutdown.exception).lower())

    def test_engine_install_uses_ubuntu_and_never_salad(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            calls = []

            def run_wsl(args, timeout=8):
                calls.append(list(args))
                if "whoami" in args:
                    return subprocess.CompletedProcess(args, 0, "kenne\n", "")
                if "info" in args:
                    return subprocess.CompletedProcess(
                        args, 127, "", "execvpe(docker) failed: No such file or directory\n"
                    )
                return subprocess.CompletedProcess(args, 0, "", "")

            timeouts = []

            def run_argv_stream(args, timeout=8, on_text=None):
                calls.append(list(args))
                timeouts.append(timeout)
                if on_text:
                    on_text("Setting up docker-ce\n")
                return subprocess.CompletedProcess(args, 0, "Setting up docker-ce\n", "")

            guard.run_wsl = run_wsl
            guard.run_argv_stream = run_argv_stream
            payload = guard.handle("docker-engine-install", progress=lambda _payload: None)
            script = (guard.data / "docker-engine-install.sh").read_text(encoding="utf-8")
        self.assertTrue(payload["ok"], payload)
        flat = " ".join(" ".join(call) for call in calls)
        self.assertNotIn("salad", flat.lower())
        self.assertNotIn("--shutdown", flat)
        self.assertIn("wsl.exe -t Ubuntu", flat)
        streamed = [call for call in calls if "/bin/bash" in call]
        self.assertEqual(streamed[0][1:4], ["-d", "Ubuntu", "-u"])
        self.assertIn("root", streamed[0])
        self.assertTrue(any(
            call[-4:] == ["/usr/sbin/usermod", "-aG", "docker", "kenne"] for call in calls
        ))
        self.assertFalse(any(part == "usermod" for call in calls for part in call))
        self.assertEqual(timeouts, [DOCKER_ENGINE_INSTALL_TIMEOUT])
        self.assertIn("docker-ce", script)
        self.assertNotIn("salad", script.lower())
        self.assertIn("Salad's distro was not changed", payload["notice"])

    def test_group_join_calls_usermod_by_full_path(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard._windows_engine_probe = lambda: {
                "ok": False,
                "installed": True,
                "running": True,
                "permission": False,
                "info": None,
                "distro": "Ubuntu",
            }
            calls = []

            def run_wsl(args, timeout=8):
                calls.append(list(args))
                if "whoami" in args:
                    return subprocess.CompletedProcess(args, 0, "kenne\n", "")
                if "getent" in args:
                    return subprocess.CompletedProcess(args, 0, "docker:x:999:\n", "")
                return subprocess.CompletedProcess(args, 0, "", "")

            def run_argv_stream(args, timeout=8, on_text=None):
                calls.append(list(args))
                return subprocess.CompletedProcess(args, 0, "", "")

            guard.run_wsl = run_wsl
            guard.run_argv_stream = run_argv_stream
            payload = guard.handle("docker-group-join", progress=lambda _payload: None)
        self.assertTrue(payload["ok"], payload)
        streamed = [call for call in calls if "/usr/sbin/usermod" in call]
        self.assertEqual(
            streamed,
            [["wsl.exe", "-d", "Ubuntu", "-u", "root", "-e", "/usr/sbin/usermod", "-aG", "docker", "kenne"]],
        )
        self.assertFalse(any(part == "usermod" for call in calls for part in call))
        self.assertNotIn("salad", " ".join(" ".join(call) for call in calls).lower())
        self.assertNotIn("--shutdown", " ".join(" ".join(call) for call in calls))

    def test_engine_install_refuses_when_the_only_distro_is_salad(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.windows_wsl_list = lambda: ("salad-enterprise-linux", ["salad-enterprise-linux"])
            calls = []
            guard.run_wsl = lambda args, timeout=8: calls.append(list(args))
            guard.run_argv_stream = lambda args, timeout=8, on_text=None: calls.append(list(args))
            payload = guard.handle("docker-engine-install")
        self.assertFalse(payload["ok"])
        self.assertIn("Salad", payload["error"])
        self.assertEqual(calls, [])

    def test_desktop_install_uses_the_official_installer(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            calls = []
            guard.desktop_status = lambda: {"ok": False, "available": False, "detail": "missing"}
            guard._download_windows_desktop_installer = lambda dest, on_text=None: Path(dest)
            guard._scrub_windows_docker_integration = lambda: calls.append(["scrub"])

            def run_argv_stream(args, timeout=8, on_text=None):
                calls.append((list(args), timeout))
                if on_text:
                    on_text("Installing Docker Desktop\n")
                return subprocess.CompletedProcess(args, 0, "ok\n", "")

            guard.run_argv_stream = run_argv_stream
            payload = guard.handle("docker-desktop-install")
        self.assertTrue(payload["ok"], payload)
        argv, timeout = calls[0]
        self.assertEqual(timeout, DOCKER_DESKTOP_INSTALL_TIMEOUT)
        self.assertIn("--user", argv)
        self.assertIn("--accept-license", argv)
        self.assertIn("--backend=wsl-2", argv)
        self.assertIn("--no-windows-containers", argv)
        self.assertTrue(str(argv[0]).endswith("Docker Desktop Installer.exe"))
        self.assertNotIn("salad", " ".join(argv).lower())
        self.assertEqual(calls[-1], ["scrub"])
        self.assertIn("NVIDIA", payload["notice"])
        self.assertIn("Salad", payload["notice"])

    def test_install_fields_do_not_need_pkexec(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = Guard(folder, docker="docker")
            guard._is_windows = lambda: True
            guard.windows_wsl_list = lambda: ("Ubuntu", ["Ubuntu", "salad-enterprise-linux"])
            guard._windows_wsl_ready = lambda: True
            guard._windows_engine_probe = lambda: {
                "ok": False,
                "installed": False,
                "running": False,
                "permission": True,
                "info": None,
                "distro": "Ubuntu",
            }
            guard.desktop_status = lambda: {"ok": False, "available": False}
            guard.engine_runtime_status = lambda: {
                "ok": False,
                "available": False,
                "permission": True,
                "distro": "Ubuntu",
                "detail": "Install Docker Engine (docker-ce) in the Ubuntu WSL distro.",
            }
            fields = guard.docker_install_fields()
        self.assertTrue(fields["dockerEngineCanInstall"])
        self.assertTrue(fields["dockerDesktopCanInstall"])
        self.assertFalse(fields["dockerGroupCanJoin"])
        self.assertEqual(fields["dockerPlatform"], "windows")
        self.assertEqual(fields["dockerEngineDistro"], "Ubuntu")
        self.assertIn("Salad", fields["dockerEngineInstallConfirm"])
        self.assertFalse(fields["dockerWslCanInstall"])

    def test_reboot_request_does_not_restart_the_pc(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.desktop_status = lambda: {"ok": False, "available": False}
            guard._download_windows_desktop_installer = lambda dest, on_text=None: Path(dest)
            guard._scrub_windows_docker_integration = lambda: None
            guard.run_argv_stream = lambda args, timeout=8, on_text=None: subprocess.CompletedProcess(args, 3010, "", "")
            payload = guard.handle("docker-desktop-install")
        self.assertTrue(payload["ok"], payload)
        self.assertIn("will not restart", payload["notice"])

    def test_wsl_install_stops_when_any_distro_exists(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard._windows_wsl_ready = lambda: False
            calls = []
            guard.run_argv_stream = lambda args, timeout=8, on_text=None: calls.append(list(args))
            payload = guard.handle("docker-wsl-install")
        self.assertTrue(payload["ok"], payload)
        self.assertEqual(calls, [])
        self.assertIn("already installed", payload["notice"])
        self.assertIn("will not shut", payload["notice"])

    def test_wsl_install_enables_the_platform_only(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard._windows_wsl_ready = lambda: False
            guard.windows_wsl_list = lambda: ("", [])
            calls = []

            def run_argv_stream(args, timeout=8, on_text=None):
                calls.append((list(args), timeout))
                return subprocess.CompletedProcess(args, 0, "done\n", "")

            guard.run_argv_stream = run_argv_stream
            payload = guard.handle("docker-wsl-install", progress=lambda _payload: None)
        self.assertTrue(payload["ok"], payload)
        self.assertEqual(calls, [(["wsl.exe", "--install", "--no-distribution"], WSL_INSTALL_TIMEOUT)])
        self.assertNotIn("--shutdown", calls[0][0])

    def test_start_desktop_launches_the_user_exe_without_waiting_for_it_to_exit(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            exe = Path(folder) / "Docker Desktop.exe"
            launched = []
            guard.windows_desktop_exe = lambda: exe
            guard._windows_wsl_ready = lambda: True
            guard.docker_running = lambda: False
            state = {"n": 0}

            def pipe():
                state["n"] += 1
                return state["n"] > 1

            guard.windows_docker_pipe_open = pipe
            guard._spawn_detached = lambda args: launched.append(list(args))
            guard._scrub_windows_docker_integration = lambda: launched.append(["scrub"])
            payload = guard.start_engine(wait=2, pause=0)
        self.assertTrue(payload["ok"], payload)
        self.assertEqual(launched, [["scrub"], [str(exe)], ["scrub"]])

    def test_toolkit_install_refuses_when_the_only_distro_is_salad(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.windows_wsl_list = lambda: ("salad-enterprise-linux", ["salad-enterprise-linux"])
            guard.gpu_readiness = lambda: [{"id": "toolkit", "ok": False, "commands": []}]
            guard.engine_runtime_status = lambda: {"ok": False, "available": False, "permission": True}
            guard.desktop_status = lambda: {"ok": False, "available": False}
            calls = []
            guard.run_argv_stream = lambda args, timeout=8, on_text=None: calls.append(list(args))
            guard.run_wsl = lambda *args, **kwargs: calls.append(["wsl"])
            payload = guard.handle("jellyfin-gpu-install")
        self.assertFalse(payload["ok"])
        self.assertIn("Salad", payload["error"])
        self.assertEqual(payload.get("jellyfinGpuInstallLog"), "")
        self.assertEqual(calls, [])

    def test_toolkit_install_streams_apt_inside_ubuntu(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.gpu_readiness = lambda: [{"id": "toolkit", "ok": False, "commands": []}]
            guard._wsl_nvidia_ctk_installed = lambda distro: False
            guard.engine_runtime_status = lambda: {"ok": False, "available": False, "permission": True}
            guard.desktop_status = lambda: {"ok": False, "available": False}
            calls = []
            seen = []

            def run_argv_stream(args, timeout=8, on_text=None):
                calls.append((list(args), timeout))
                if on_text:
                    on_text("Get:1 nvidia-container-toolkit\n")
                return subprocess.CompletedProcess(args, 0, "Get:1 nvidia-container-toolkit\n", "")

            guard.run_argv_stream = run_argv_stream
            guard.run_wsl = lambda *args, **kwargs: (_ for _ in ()).throw(AssertionError("wsl was started"))
            payload = guard.handle("jellyfin-gpu-install", progress=seen.append)
            script = (guard.data / "nvidia-toolkit-install.sh").read_text(encoding="utf-8")
        self.assertTrue(payload["ok"], payload)
        self.assertIn("nvidia-container-toolkit", payload.get("jellyfinGpuInstallLog", ""))
        self.assertNotIn("dockerInstallLive", payload)
        self.assertNotIn("jellyfinGpuInstallLive", payload)
        argv, timeout = calls[0]
        self.assertEqual(timeout, NVIDIA_TOOLKIT_INSTALL_TIMEOUT)
        self.assertEqual(argv[:7], ["wsl.exe", "-d", "Ubuntu", "-u", "root", "-e", "/bin/bash"])
        self.assertTrue(argv[7].replace("\\", "/").endswith("/nvidia-toolkit-install.sh"))
        self.assertNotIn("--shutdown", argv)
        self.assertNotIn("salad", " ".join(argv).lower())
        self.assertIn("apt-get install -y nvidia-container-toolkit", script)
        self.assertNotIn("sudo ", script)
        self.assertNotIn("salad", script.lower())
        self.assertTrue(seen)
        self.assertTrue(seen[0].get("jellyfinGpuInstallLive"))
        self.assertNotIn("dockerInstallLog", seen[0])
        self.assertNotIn("dockerInstallLive", seen[0])
        self.assertIn("Salad's distro was not changed", payload["notice"])
        self.assertIn("Docker Desktop was not changed", payload["notice"])

    def test_toolkit_install_configures_only_when_nvidia_ctk_exists(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.gpu_readiness = lambda: [{"id": "toolkit", "ok": False, "commands": []}]
            guard._wsl_nvidia_ctk_installed = lambda distro: True
            guard.engine_runtime_status = lambda: {"ok": False, "available": False, "permission": True}
            guard.desktop_status = lambda: {"ok": False, "available": False}
            guard.run_argv_stream = lambda args, timeout=8, on_text=None: subprocess.CompletedProcess(args, 0, "configured\n", "")
            payload = guard.handle("jellyfin-gpu-install")
            script = (guard.data / "nvidia-toolkit-install.sh").read_text(encoding="utf-8")
        self.assertTrue(payload["ok"], payload)
        self.assertNotIn("apt-get", script)
        self.assertIn("nvidia-ctk runtime configure --runtime=docker", script)
        self.assertIn("systemctl restart docker", script)

    def test_jellyfin_gpu_install_follows_the_wsl_toolkit_check(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = Guard(folder, docker="docker")
            guard._is_windows = lambda: True
            guard.windows_wsl_list = lambda: ("Ubuntu", ["Ubuntu", "salad-enterprise-linux"])
            guard._nvidia_smi = lambda: (True, "NVIDIA GeForce RTX 5060 Ti")
            guard._nvidia_ctk_installed = lambda: False
            guard._native_engine_status = lambda: {
                "ok": True,
                "installed": True,
                "running": True,
                "permission": True,
                "info": {"Runtimes": {"runc": {}}},
                "distro": "Ubuntu",
            }
            missing = guard.jellyfin_gpu_fields()
            guard._nvidia_ctk_installed = lambda: True
            guard._native_engine_status = lambda: {
                "ok": True,
                "installed": True,
                "running": True,
                "permission": True,
                "info": {"Runtimes": {"nvidia": {}, "runc": {}}},
                "distro": "Ubuntu",
            }
            ready = guard.jellyfin_gpu_fields()
            guard.windows_wsl_list = lambda: ("salad-enterprise-linux", ["salad-enterprise-linux"])
            guard._nvidia_ctk_installed = lambda: False
            guard._native_engine_status = lambda: {
                "ok": False,
                "installed": False,
                "running": False,
                "permission": True,
                "info": None,
                "distro": "",
            }
            salad = guard.jellyfin_gpu_fields()
        self.assertTrue(missing["jellyfinGpuCanInstall"])
        self.assertFalse(ready["jellyfinGpuCanInstall"])
        self.assertFalse(salad["jellyfinGpuCanInstall"])
        toolkit = next(item for item in missing["jellyfinGpuChecks"] if item["id"] == "toolkit")
        self.assertIn("Salad", toolkit["detail"])
        self.assertEqual(toolkit["commands"], [])
        nvidia = next(item for item in missing["jellyfinGpuChecks"] if item["id"] == "nvidia")
        self.assertEqual(nvidia["commands"], [])

    def test_unix_socket_host_has_no_windows_backslashes(self):
        host = unix_docker_host(Path("/var/run/docker.sock"))
        self.assertEqual(host, "unix:///var/run/docker.sock")
        self.assertNotIn("\\", host)
        self.assertTrue(is_engine_docker_sock(Path("/var/run/docker.sock")))
        env = windows_wsl_child_env({
            "PATH": "C:\\Windows",
            "DOCKER_HOST": host,
            "DOCKER_CONTEXT": "desktop-linux",
            "WSLENV": "DOCKER_HOST/w:DOCKER_CONTEXT/w:WT_SESSION",
        })
        self.assertNotIn("DOCKER_HOST", env)
        self.assertNotIn("DOCKER_CONTEXT", env)
        self.assertEqual(env["WSLENV"], "WT_SESSION")
        self.assertEqual(env["PATH"], "C:\\Windows")

    def test_engine_commands_run_docker_inside_ubuntu(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.ensure_wsl_engine_session = lambda: ""
            calls = []

            def run_wsl(args, timeout=8):
                calls.append((list(args), timeout))
                return subprocess.CompletedProcess(args, 0, "[]\n", "")

            guard.run_wsl = run_wsl
            guard.run_argv = lambda *args, **kwargs: (_ for _ in ()).throw(AssertionError("windows docker was used"))
            result = guard.run_on(["inspect", "jellyfin"], timeout=12, sock=guard.engine_sock())
        self.assertEqual(result.returncode, 0)
        argv, timeout = calls[0]
        self.assertEqual(timeout, 12)
        self.assertEqual(argv[:6], ["wsl.exe", "-d", "Ubuntu", "-e", "docker", "inspect"])
        self.assertEqual(argv[6], "jellyfin")
        self.assertNotIn("--shutdown", argv)
        self.assertNotIn("\\", " ".join(argv))
        self.assertNotIn("salad", " ".join(argv).lower())

    def test_engine_commands_refuse_salad_and_keep_docker_flags(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.ensure_wsl_engine_session = lambda: ""
            guard.windows_wsl_list = lambda: ("salad-enterprise-linux", ["salad-enterprise-linux"])
            guard.run_wsl = lambda *args, **kwargs: (_ for _ in ()).throw(AssertionError("wsl was started"))
            with self.assertRaises(RuntimeError) as caught:
                guard.run_on(["run", "-d", "-t", "nginx"], sock=guard.engine_sock())
        self.assertIn("Salad", str(caught.exception))
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            guard.ensure_wsl_engine_session = lambda: ""
            seen = []
            guard.run_wsl = lambda args, timeout=8: seen.append(list(args)) or subprocess.CompletedProcess(args, 0, "", "")
            guard.run_on(["run", "-d", "-t", "--name", "demo", "nginx"], sock=guard.engine_sock())
        self.assertEqual(
            seen[0],
            ["wsl.exe", "-d", "Ubuntu", "-e", "docker", "run", "-d", "-t", "--name", "demo", "nginx"],
        )

    def test_run_wsl_does_not_treat_docker_flags_as_distro_names(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            seen = {}

            def fake_run(argv, capture_output=True, timeout=8, check=False, env=None):
                seen["argv"] = list(argv)
                seen["env"] = env or {}
                return subprocess.CompletedProcess(argv, 0, b"ok", b"")

            original = guard_module.subprocess.run
            guard_module.subprocess.run = fake_run
            try:
                result = guard.run_wsl(
                    ["wsl.exe", "-d", "Ubuntu", "-e", "docker", "run", "-t", "-d", "nginx"],
                    timeout=9,
                )
            finally:
                guard_module.subprocess.run = original
        self.assertEqual(result.returncode, 0)
        self.assertEqual(seen["argv"][:5], ["wsl.exe", "-d", "Ubuntu", "-e", "docker"])
        self.assertIn("-t", seen["argv"])
        self.assertNotIn("DOCKER_HOST", seen["env"])
        self.assertNotIn("\\", result.stdout)

    def test_tailscale_run_restarts_unless_stopped(self):
        image = "tailscale/tailscale:latest"
        args = with_restart_unless_stopped(["run", "-d", "--name", "tailscale", image], image)
        self.assertLess(args.index("--restart=unless-stopped"), args.index(image))
        again = with_restart_unless_stopped(args, image)
        self.assertEqual(again.count("--restart=unless-stopped"), 1)

    def test_engine_session_holds_ubuntu_and_skips_salad(self):
        with tempfile.TemporaryDirectory() as folder:
            guard = _quiet(folder)
            spawned = []

            class _Proc:
                pid = 4242

            guard._windows_process_alive = lambda pid: False
            original = guard_module.subprocess.Popen
            guard_module.subprocess.Popen = lambda args, **kwargs: spawned.append(list(args)) or _Proc()
            try:
                self.assertEqual(guard.ensure_wsl_engine_session(), "Ubuntu")
                guard._windows_process_alive = lambda pid: True
                self.assertEqual(guard.ensure_wsl_engine_session(), "Ubuntu")
                guard.windows_wsl_list = lambda: ("salad-enterprise-linux", ["salad-enterprise-linux"])
                self.assertEqual(guard.ensure_wsl_engine_session(), "")
            finally:
                guard_module.subprocess.Popen = original
            pid_file = guard.data / "wsl-session-Ubuntu.pid"
            self.assertEqual(pid_file.read_text(encoding="utf-8").strip(), "4242")
        self.assertEqual(spawned, [["wsl.exe", "-d", "Ubuntu", "-e", "/usr/bin/sleep", "infinity"]])
        self.assertNotIn("--shutdown", spawned[0])


if __name__ == "__main__":
    unittest.main()
