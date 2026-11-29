"""Regression checks for CI subprocess arguments and failure reporting."""
import contextlib
import importlib.util
import io
import json
import pathlib
import subprocess
import sys
import tempfile
import time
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
collections = load_script("verify-collections")
treeshaking = load_script("verify-treeshaking")


class ProcessTests(unittest.TestCase):
    def test_verification_wrappers_always_use_a_finite_command_timeout(self):
        for module in [installation, collections, treeshaking]:
            with self.subTest(module=module.__name__), \
                    patch.object(module, "run_command", return_value=subprocess.CompletedProcess([], 0, "ok", "")) as run:
                self.assertEqual(module.run("go", "version"), "ok")
                self.assertGreater(run.call_args.kwargs["timeout"], 0)

    def test_command_preserves_output_and_exit_status(self):
        result = installation.run_command([sys.executable, "-c",
                                           'import sys; print("out"); print("err", file=sys.stderr); sys.exit(7)'],
                                          timeout=10)
        self.assertEqual(result.returncode, 7)
        self.assertEqual(result.stdout.strip(), "out")
        self.assertEqual(result.stderr.strip(), "err")

    def test_missing_command_reports_launch_error(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaises(OSError):
                installation.run_command([str(pathlib.Path(folder) / "missing-command")], timeout=1)

    def test_timeout_stops_descendants_instead_of_leaving_them_running(self):
        with tempfile.TemporaryDirectory() as folder:
            started, escaped = pathlib.Path(folder) / "started", pathlib.Path(folder) / "escaped"
            child = (f"import pathlib,time; pathlib.Path({str(started)!r}).write_text(str(time.monotonic())); "
                     f"time.sleep(3); pathlib.Path({str(escaped)!r}).write_text('escaped')")
            parent = (f"import subprocess,sys,time; subprocess.Popen([sys.executable,'-c',{child!r}]); "
                      "print('ready', flush=True); time.sleep(30)")
            with self.assertRaises(subprocess.TimeoutExpired) as error:
                installation.run_command([sys.executable, "-c", parent], timeout=2)
            self.assertTrue(started.is_file(), "fixture descendant did not start before the timeout")
            self.assertIn("ready", error.exception.output)
            time.sleep(max(0, float(started.read_text()) + 3.5 - time.monotonic()))
            self.assertFalse(escaped.exists(), "a descendant survived the verifier timeout")


class InventoryTests(unittest.TestCase):
    def test_missing_manifest_cannot_silently_reduce_any_verification_scope(self):
        for module, script in [(generation, "verify-generation"), (packs, "verify-packs"),
                               (installation, "verify-installation")]:
            with self.subTest(script=script), tempfile.TemporaryDirectory() as folder:
                root = pathlib.Path(folder)
                tree = root / "icons"
                for prefix in ["valid", "damaged"]:
                    pack = tree / prefix
                    pack.mkdir(parents=True)
                    (pack / "go.mod").write_text("module example.org/" + prefix + "\n", encoding="utf-8")
                (tree / "valid" / "upstream.json").write_text("{}", encoding="utf-8")
                with patch.object(module, "ROOT", root), \
                        patch.object(module, "PACKS", tree, create=True), \
                        patch.object(module, "run_command") as run, \
                        patch("sys.argv", [script + ".py"]), \
                        contextlib.redirect_stderr(io.StringIO()) as errors:
                    # Installation resolves its revision before inspecting packs.
                    if module is installation:
                        run.return_value = subprocess.CompletedProcess([], 0, "a" * 40, "")
                    with self.assertRaises(SystemExit) as error:
                        module.main()
                self.assertEqual(error.exception.code, 2)
                self.assertIn("damaged", errors.getvalue())
                self.assertIn("manifest", errors.getvalue())
                self.assertEqual(run.call_count, 1 if module is installation else 0)

    def test_explicit_selection_is_sorted_and_missing_selected_manifest_fails(self):
        with tempfile.TemporaryDirectory() as folder:
            tree = pathlib.Path(folder)
            for prefix in ["first", "second", "damaged"]:
                (tree / prefix).mkdir()
            for prefix in ["first", "second"]:
                (tree / prefix / "upstream.json").write_text("{}", encoding="utf-8")
            manifests = generation.pack_manifests(tree, {"second", "first"})
            self.assertEqual([path.parent.name for path in manifests], ["first", "second"])
            with self.assertRaisesRegex(ValueError, "damaged.*manifest"):
                generation.pack_manifests(tree, {"damaged"})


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
    @staticmethod
    def versions_for(packs, *_):
        return {f"{installation.MODULE}/icons/{pack['prefix']}": "v0.0.0-20261129120000-aaaaaaaaaaaa"
                for pack in packs}

    def test_hash_queries_resolve_known_modules_before_installing_exact_versions(self):
        selected = [{"prefix": "first"}, {"prefix": "second"}]
        versions = self.versions_for(selected)
        output = "\n".join(json.dumps({"Path": path, "Version": version, "Origin": {"Hash": "a" * 40}})
                           for path, version in reversed(list(versions.items())))
        with patch.object(installation, "run", return_value=output) as run:
            resolved = installation.resolve_versions(selected, "a" * 40, "/consumer", {}, 90)
        self.assertEqual(resolved, versions)
        self.assertEqual(run.call_args.args[:5], ("go", "list", "-m", "-json", f"{installation.MODULE}/icons/first@{'a' * 40}"))
        self.assertEqual(run.call_args.args[5], f"{installation.MODULE}/icons/second@{'a' * 40}")
        self.assertEqual(run.call_args.kwargs, {"cwd": "/consumer", "env": {}, "timeout": 90})

    def test_module_resolution_rejects_missing_duplicate_replaced_and_wrong_revision_results(self):
        path = f"{installation.MODULE}/icons/first"
        valid = {"Path": path, "Version": "v0.0.0-20261129120000-aaaaaaaaaaaa"}
        for rows in [[], [valid, valid], [{**valid, "Path": installation.MODULE}],
                     [{**valid, "Version": ""}], [{**valid, "Replace": {"Path": "/local"}}],
                     [{**valid, "Version": "v0.0.0-20261129120000-bbbbbbbbbbbb"}],
                     [{**valid, "Origin": {"Hash": "b" * 40}}]]:
            with self.subTest(rows=rows), patch.object(installation, "run", return_value="\n".join(map(json.dumps, rows))):
                with self.assertRaises(RuntimeError):
                    installation.resolve_versions([{"prefix": "first"}], "a" * 40, "/consumer", {}, 90)

    def test_manifest_cannot_redirect_installation_to_another_pack(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            pack = root / "icons" / "first"
            pack.mkdir(parents=True)
            (pack / "upstream.json").write_text(json.dumps({
                "prefix": "second", "generated_files": ["example"],
            }), encoding="utf-8")
            (pack / "example.go").write_text("func Example() *core.SVG {}\n", encoding="utf-8")
            with patch.object(installation, "ROOT", root), \
                    patch.object(installation, "run", return_value="a" * 40) as run, \
                    patch("sys.argv", ["verify-installation.py"]):
                with self.assertRaisesRegex(RuntimeError, "prefix.*first"):
                    installation.main()
            self.assertEqual(run.call_count, 1)  # Git revision only; no installation.

    def test_batches_preserve_every_requested_module_at_the_exact_revision(self):
        selected = [{"prefix": f"pack{index}"} for index in range(5)]
        with patch.object(installation, "run") as run, \
                patch.object(installation, "resolve_versions", side_effect=self.versions_for) as resolve, \
                contextlib.redirect_stdout(io.StringIO()) as output:
            installation.install_packs(selected, "a" * 40, "/consumer", {"GOWORK": "off"}, 2, 90)
        self.assertEqual([len(call.args) - 2 for call in run.call_args_list], [2, 2, 1])
        requested = [arg for call in run.call_args_list for arg in call.args[2:]]
        self.assertEqual(requested, [f"{installation.MODULE}/icons/pack{i}@v0.0.0-20261129120000-aaaaaaaaaaaa" for i in range(5)])
        self.assertEqual([call.args[1] for call in resolve.call_args_list], ["a" * 40] * 3)
        self.assertEqual([len(call.args[0]) for call in resolve.call_args_list], [2, 2, 1])
        for call in run.call_args_list:
            self.assertEqual(call.kwargs, {"cwd": "/consumer", "env": {"GOWORK": "off"}, "timeout": 90})
        self.assertIn("Installed 5/5 public pack modules", output.getvalue())

    def test_invalid_batch_limits_fail_before_running_commands(self):
        for flag in ["--batch-size", "--timeout", "--attempts"]:
            with self.subTest(flag=flag), patch.object(installation, "run") as run, \
                    patch("sys.argv", ["verify-installation.py", flag, "0"]), \
                    contextlib.redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit) as error:
                    installation.main()
            self.assertEqual(error.exception.code, 2)
            run.assert_not_called()

    def test_transient_checksum_service_failure_retries_without_skipping_a_batch(self):
        selected = [{"prefix": "first"}, {"prefix": "second"}]
        failure = RuntimeError("404 Not Found: invalid version: Failed to connect to github.com: Could not connect to server")
        with patch.object(installation, "run", side_effect=[failure, "ok", "ok"]) as run, \
                patch.object(installation, "resolve_versions", side_effect=self.versions_for), \
                patch.object(installation.time, "sleep") as sleep, \
                contextlib.redirect_stdout(io.StringIO()):
            installation.install_packs(selected, "a" * 40, "/consumer", {"GOWORK": "off"}, 1, 90)
        self.assertEqual(run.call_count, 3)
        self.assertEqual(run.call_args_list[0], run.call_args_list[1])
        self.assertIn("/second@", run.call_args_list[2].args[2])
        sleep.assert_called_once_with(60)

    def test_transient_module_resolution_failure_retries_before_installing(self):
        selected = [{"prefix": "first"}]
        with patch.object(installation, "resolve_versions", side_effect=[RuntimeError("503 Service Unavailable"), self.versions_for(selected)]) as resolve, \
                patch.object(installation, "run") as run, \
                patch.object(installation.time, "sleep") as sleep, \
                contextlib.redirect_stdout(io.StringIO()):
            installation.install_packs(selected, "a" * 40, "/consumer", {}, 1, 90)
        self.assertEqual(resolve.call_count, 2)
        self.assertEqual(run.call_count, 1)
        sleep.assert_called_once_with(60)

    def test_permanent_errors_and_exhausted_retries_fail_installation(self):
        for error, expected_calls in [(RuntimeError("404 Not Found: unknown revision"), 1),
                                      (RuntimeError("SECURITY ERROR: checksum mismatch"), 1),
                                      (RuntimeError("503 Service Unavailable"), 3),
                                      (subprocess.TimeoutExpired("go get", 90), 3)]:
            with self.subTest(error=str(error)), \
                    patch.object(installation, "run", side_effect=error) as run, \
                    patch.object(installation, "resolve_versions", side_effect=self.versions_for), \
                    patch.object(installation.time, "sleep") as sleep, \
                    contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(type(error)):
                    installation.install_packs([{"prefix": "first"}], "a" * 40, "/consumer", {}, 1, 90)
                self.assertEqual(run.call_count, expected_calls)
                self.assertEqual(sleep.call_count, expected_calls - 1)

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
        with patch.object(installation, "run_command", return_value=subprocess.CompletedProcess([], 0, "ok", "")) as run:
            self.assertEqual(installation.run("go", "get", "example.org/pack"), "ok")
        self.assertGreater(run.call_args.kwargs["timeout"], 0)


class GenerationTests(unittest.TestCase):
    def test_manifest_cannot_redirect_verification_to_another_pack(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            for directory, prefix in [("first", "second"), ("second", "second")]:
                pack = root / "icons" / directory
                pack.mkdir(parents=True)
                (pack / "upstream.json").write_text(json.dumps({
                    "prefix": prefix, "canonical_icon_count": 1,
                    "generated_files": ["example"],
                }), encoding="utf-8")
            with patch.object(generation, "ROOT", root), \
                    patch.object(generation, "PACKS", root / "icons"), \
                    patch.object(generation, "run_command", return_value=subprocess.CompletedProcess([], 0, "", "")) as run, \
                    patch("sys.argv", ["verify-generation.py"]), \
                    contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()) as errors:
                with self.assertRaises(SystemExit) as error:
                    generation.main()
            self.assertEqual(error.exception.code, 1)
            self.assertIn("first", errors.getvalue())
            self.assertIn("prefix", errors.getvalue())
            # The valid second pack is still checked, exactly once.
            self.assertEqual(run.call_count, 1)

    def test_empty_pack_tree_cannot_pass_generation_verification(self):
        with tempfile.TemporaryDirectory() as folder, \
                patch.object(generation, "PACKS", pathlib.Path(folder)), \
                patch.object(generation, "run_command") as run, \
                patch("sys.argv", ["verify-generation.py"]), \
                contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit) as error:
                generation.main()
        self.assertNotEqual(error.exception.code, 0)
        run.assert_not_called()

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
                    patch.object(generation, "run_command", side_effect=run), \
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
    def test_empty_pack_tree_and_unknown_prefix_fail_before_go_commands(self):
        for selected in [[], ["--prefix", "../.."], ["--prefix", "known,typo"]]:
            with self.subTest(selected=selected), tempfile.TemporaryDirectory() as folder:
                root = pathlib.Path(folder)
                (root / "go.mod").write_text("module example.org/not-a-pack\n", encoding="utf-8")
                tree = root / "icons"
                tree.mkdir()
                if selected:
                    known = tree / "known"
                    known.mkdir()
                    (known / "upstream.json").write_text("{}", encoding="utf-8")
                    (known / "go.mod").write_text("module example.org/known\n", encoding="utf-8")
                with patch.object(packs, "PACKS", tree), \
                        patch.object(packs, "check") as check, \
                        patch.object(packs.subprocess, "run") as run, \
                        patch("sys.argv", ["verify-packs.py", *selected]), \
                        contextlib.redirect_stderr(io.StringIO()):
                    with self.assertRaises(SystemExit) as error:
                        packs.main()
                self.assertNotEqual(error.exception.code, 0)
                check.assert_not_called()
                run.assert_not_called()

    def test_vet_diagnostic_is_not_hidden_by_successful_test(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            pack = root / "icons" / "fixture"
            pack.mkdir(parents=True)
            (pack / "go.mod").write_text("module example.org/fixture\n", encoding="utf-8")
            (pack / "upstream.json").write_text("{}", encoding="utf-8")
            stderr, stdout = io.StringIO(), io.StringIO()
            with patch.object(packs, "PACKS", root / "icons"), \
                    patch.object(packs, "check", return_value=("fixture", {"test": "ok", "vet": "vet failed"})), \
                    patch.object(packs, "run_command", return_value=subprocess.CompletedProcess([], 0, "go version test", "")), \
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
        with patch.object(packs, "run_command", side_effect=results):
            _, status = packs.check("fixture", timeout=1)
        self.assertIn("timed out", status["test"])
        self.assertEqual(status["vet"], "ok")


if __name__ == "__main__":
    unittest.main()
