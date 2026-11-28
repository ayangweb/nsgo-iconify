#!/usr/bin/env python3
"""Test and vet every bundled pack as its own Go module."""
import argparse
import json
import os
import pathlib
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACKS = ROOT / "icons"


def check(prefix):
    directory = PACKS / prefix
    env = dict(os.environ, GOFLAGS="-mod=mod")
    status = {}
    for name, command in (("test", ("go", "test", "./...")), ("vet", ("go", "vet", "./..."))):
        result = subprocess.run(command, cwd=directory, env=env, text=True, capture_output=True)
        status[name] = "ok" if result.returncode == 0 else (result.stdout + result.stderr).strip()
    return prefix, status


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=int, default=8, help="parallel pack builds (default 8)")
    parser.add_argument("--prefix", default="", help="comma-separated prefixes (default: all)")
    parser.add_argument("--output", default=str(ROOT / "docs" / "pack-module-results.json"))
    args = parser.parse_args()

    prefixes = [p for p in args.prefix.split(",") if p.strip()] or sorted(
        manifest.parent.name for manifest in PACKS.glob("*/upstream.json")
    )
    for prefix in prefixes:
        if not (PACKS / prefix / "go.mod").is_file():
            raise SystemExit(f"{prefix} is not a pack module")

    results = []
    failures = 0
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for prefix, status in pool.map(check, prefixes):
            results.append({"prefix": prefix, **status})
            if status["test"] != "ok" or status["vet"] != "ok":
                failures += 1
                print(f"FAIL {prefix}: {status['test'] or status['vet']}", file=sys.stderr)

    report = {
        "go_version": subprocess.run(
            ["go", "version"], cwd=ROOT, text=True, capture_output=True, check=True
        ).stdout.strip(),
        "method": "go test ./... and go vet ./... inside every icons/<prefix> module with GOFLAGS=-mod=mod",
        "pack_modules": [row["prefix"] for row in results],
        "results": results,
    }
    target = pathlib.Path(args.output)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Checked {len(results)} pack modules, {failures} failed; wrote {target.relative_to(ROOT)}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
