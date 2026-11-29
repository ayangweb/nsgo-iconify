#!/usr/bin/env python3
"""Regenerate every bundled pack from its recorded manifest and compare files.

Complete packs must record every canonical entry and alias; subset packs replay
their recorded generated file list. The generator writes into a temporary tree,
so this never mutates the checked-in packs.
"""
import argparse
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACKS = ROOT / "icons"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prefix", default="", help="comma-separated prefixes (default: all)")
    parser.add_argument("--timeout", type=float, default=600, help="seconds per pack (default: 600)")
    args = parser.parse_args()
    if args.timeout <= 0:
        parser.error("--timeout must be positive")
    binary = os.environ.get("ICONIFORGE", str(ROOT / ("iconiforge.exe" if os.name == "nt" else "iconiforge")))
    failures = []
    manifests = sorted(PACKS.glob("*/upstream.json"))
    if not manifests:
        parser.error("no bundled pack manifests found")
    wanted = {p.strip() for p in args.prefix.split(",") if p.strip()}
    if wanted:
        missing = wanted - {p.parent.name for p in manifests}
        if missing:
            parser.error("unknown pack prefixes: " + ", ".join(sorted(missing)))
        manifests = [p for p in manifests if p.parent.name in wanted]
    subsets = 0
    for index, manifest in enumerate(manifests, 1):
        data = json.loads(manifest.read_text())
        prefix = manifest.parent.name
        if data.get("prefix") != prefix:
            failures.append((prefix, f"manifest prefix {data.get('prefix')!r} does not match directory {prefix!r}"))
            print(f"FAIL {prefix}: {failures[-1][1]}", file=sys.stderr, flush=True)
            continue
        files = data.get("generated_files") or []
        total = int(data.get("canonical_icon_count", 0)) + int(data.get("alias_count", 0))
        subset = data.get("generation_scope") == "subset"
        if subset:
            subsets += 1
        elif len(files) != total:
            failures.append((prefix, f"complete pack records {len(files)} of {total} entries"))
            print(f"FAIL {prefix}: {failures[-1][1]}", file=sys.stderr)
            continue
        if not files:
            failures.append((prefix, "manifest records no generated files"))
            continue
        print(f"[{index}/{len(manifests)}] Checking {prefix} ({len(files):,} icons)", flush=True)
        started = time.monotonic()
        command = [binary, "generate", "-set", prefix, "-check"]
        # Complete packs need no explicit selection. Subsets can also contain
        # hundreds of kilobytes of names, beyond Linux and Windows argv limits.
        with tempfile.TemporaryDirectory(prefix="iconiforge-selection-") as folder:
            if subset:
                selection = pathlib.Path(folder) / "icons.json"
                selection.write_text(json.dumps(files), encoding="utf-8")
                command.extend(["-icons-file", str(selection)])
            try:
                result = subprocess.run(
                    command, cwd=ROOT, text=True, capture_output=True, timeout=args.timeout,
                )
                error = ""
                if result.returncode:
                    error = (result.stdout + result.stderr).strip() or f"exit status {result.returncode}"
            except (OSError, subprocess.TimeoutExpired) as exc:
                error = str(exc)
        if error:
            failures.append((prefix, error))
            print(f"FAIL {prefix}: {error}", file=sys.stderr, flush=True)
        else:
            print(f"PASS {prefix} ({time.monotonic() - started:.1f}s)", flush=True)
    print(f"Checked {len(manifests)} packs ({subsets} declared subsets), {len(failures)} failed")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
