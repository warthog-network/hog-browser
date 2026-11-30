import subprocess
import tempfile
import unittest
from pathlib import Path

import guard as guard_module
from guard import (
    DOCKER_DESKTOP_INSTALL_TIMEOUT,
    DOCKER_ENGINE_INSTALL_TIMEOUT,
    Guard,
    decode_wsl_text,
    parse_wsl_verbose,
    scrub_docker_wsl_integration,
    windows_desktop_install_args,
    windows_docker_copy,
    windows_engine_distro,
    windows_engine_install_script,
    windows_to_wsl_path,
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
        self.assertTrue(any(call[-3:-1] == ["-aG", "docker"] and call[-1] == "kenne" for call in calls))
        self.assertEqual(timeouts, [DOCKER_ENGINE_INSTALL_TIMEOUT])
        self.assertIn("docker-ce", script)
        self.assertNotIn("salad", script.lower())
        self.assertIn("Salad's distro was not changed", payload["notice"])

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


if __name__ == "__main__":
    unittest.main()
