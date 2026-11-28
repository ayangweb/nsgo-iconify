#!/usr/bin/env python3
"""Regenerate every bundled pack from its recorded manifest and compare files.

Complete packs must record every canonical entry and alias; subset packs replay
their recorded generated file list. The generator writes into a temporary tree,
so this never mutates the checked-in packs.
"""
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACKS = ROOT / "icons"


def main():
    binary = os.environ.get("ICONIFORGE", str(ROOT / "iconiforge"))
    failures = []
    manifests = sorted(PACKS.glob("*/upstream.json"))
    subsets = 0
    for manifest in manifests:
        data = json.loads(manifest.read_text())
        prefix = data.get("prefix") or manifest.parent.name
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
        result = subprocess.run(
            [binary, "generate", "-set", prefix, "-icons", ",".join(files), "-check"],
            cwd=ROOT, text=True, capture_output=True,
        )
        if result.returncode != 0:
            failures.append((prefix, (result.stdout + result.stderr).strip()))
            print(f"FAIL {prefix}: {failures[-1][1]}", file=sys.stderr)
    print(f"Checked {len(manifests)} packs ({subsets} declared subsets), {len(failures)} failed")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
