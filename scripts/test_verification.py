"""Regression checks for CI subprocess arguments and failure reporting."""
import contextlib
import importlib.util
import io
import json
import pathlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch


def load_script(name):
    spec = importlib.util.spec_from_file_location(name, pathlib.Path(__file__).with_name(name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


generation = load_script("verify-generation")
packs = load_script("verify-packs")
installation = load_script("verify-installation")
upstream = load_script("check-upstream")


class UpstreamTests(unittest.TestCase):
    def test_license_and_author_changes_are_reported_with_old_values(self):
        before = {"same": {"total": 1}, "removed": {},
                  "changed": {"license": {"spdx": "MIT"}, "author": {"name": "A"}}}
        after = {"same": {"total": 1}, "added": {},
                 "changed": {"license": {"spdx": "CC-BY-NC-4.0"}, "author": {"name": "B"}}}
        report = upstream.compare_catalogs(before, after)
        self.assertEqual(report["added"], ["added"])
        self.assertEqual(report["removed"], ["removed"])
        self.assertEqual([r["prefix"] for r in report["changed"]], ["changed"])
        self.assertEqual(report["changed"][0]["fields"]["license"]["before"], {"spdx": "MIT"})
        self.assertEqual(before["changed"]["author"], {"name": "A"})


class InstallationTests(unittest.TestCase):
    def test_unknown_prefix_cannot_silently_reduce_requested_coverage(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            pack = root / "icons" / "known"
            pack.mkdir(parents=True)
            (pack / "upstream.json").write_text("{}", encoding="utf-8")
            with patch.object(installation, "ROOT", root), \
                    patch.object(installation, "run", return_value="a" * 40) as run, \
                    patch("sys.argv", ["verify-installation.py", "--prefix", "known,typo"]), \
                    contextlib.redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit) as error:
                    installation.main()
            self.assertEqual(error.exception.code, 2)
            self.assertEqual(run.call_count, 1)  # Git revision only; no installation.

    def test_public_network_commands_have_a_finite_timeout(self):
        with patch.object(installation.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, "ok", "")) as run:
            self.assertEqual(installation.run("go", "get", "example.org/pack"), "ok")
        self.assertGreater(run.call_args.kwargs["timeout"], 0)


class GenerationTests(unittest.TestCase):
    def run_check(self, subset, failure=None):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            pack = root / "icons" / "large"
            pack.mkdir(parents=True)
            names = [f"long-icon-name-{index:05}" for index in range(12000)]
            manifest = {"prefix": "large", "canonical_icon_count": len(names),
                        "generated_files": names}
            if subset:
                manifest["generation_scope"] = "subset"
                manifest["canonical_icon_count"] += 1
            (pack / "upstream.json").write_text(json.dumps(manifest), encoding="utf-8")
            calls = []

            def run(command, **kwargs):
                calls.append(command)
                self.assertLess(sum(map(len, command)), 2048)
                self.assertNotIn("-icons", command)
                if subset:
                    selection = pathlib.Path(command[command.index("-icons-file") + 1])
                    self.assertEqual(json.loads(selection.read_text()), names)
                else:
                    self.assertNotIn("-icons-file", command)
                if failure:
                    raise failure
                return subprocess.CompletedProcess(command, 0, "", "")

            with patch.object(generation, "ROOT", root), patch.object(generation, "PACKS", root / "icons"), \
                    patch.object(generation.subprocess, "run", side_effect=run), \
                    patch("sys.argv", ["verify-generation.py"]), \
                    contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                if failure:
                    with self.assertRaises(SystemExit) as error:
                        generation.main()
                    self.assertEqual(error.exception.code, 1)
                else:
                    generation.main()
            self.assertEqual(len(calls), 1)

    def test_large_complete_pack_uses_no_name_argument(self):
        self.run_check(subset=False)

    def test_large_subset_uses_a_selection_file(self):
        self.run_check(subset=True)

    def test_timeout_and_launch_error_fail_verification(self):
        for failure in (subprocess.TimeoutExpired("iconiforge", 1), OSError("cannot start generator")):
            with self.subTest(failure=failure):
                self.run_check(subset=True, failure=failure)


class PackTests(unittest.TestCase):
    def test_vet_diagnostic_is_not_hidden_by_successful_test(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            pack = root / "icons" / "fixture"
            pack.mkdir(parents=True)
            (pack / "go.mod").write_text("module example.org/fixture\n", encoding="utf-8")
            stderr, stdout = io.StringIO(), io.StringIO()
            with patch.object(packs, "PACKS", root / "icons"), \
                    patch.object(packs, "check", return_value=("fixture", {"test": "ok", "vet": "vet failed"})), \
                    patch.object(packs.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, "go version test", "")), \
                    patch("sys.argv", ["verify-packs.py", "--prefix", "fixture", "--output", str(root / "report.json")]), \
                    contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                with self.assertRaises(SystemExit) as error:
                    packs.main()
            self.assertEqual(error.exception.code, 1)
            self.assertIn("vet: vet failed", stderr.getvalue())
            self.assertIn("[1/1] FAIL fixture", stdout.getvalue())

    def test_timeout_is_recorded_and_vet_still_runs(self):
        results = [subprocess.TimeoutExpired("go test", 1),
                   subprocess.CompletedProcess([], 0, "", "")]
        with patch.object(packs.subprocess, "run", side_effect=results):
            _, status = packs.check("fixture", timeout=1)
        self.assertIn("timed out", status["test"])
        self.assertEqual(status["vet"], "ok")


if __name__ == "__main__":
    unittest.main()
