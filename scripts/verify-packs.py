#!/usr/bin/env python3
"""Test and vet every bundled pack as its own Go module."""
import argparse
import json
import pathlib
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACKS = ROOT / "icons"


def check(prefix, timeout=600):
    directory = PACKS / prefix
    status = {}
    for name, command in (
        ("test", ("go", "test", "-mod=readonly", "-timeout=2m", "./...")),
        ("vet", ("go", "vet", "-mod=readonly", "./...")),
    ):
        try:
            result = subprocess.run(command, cwd=directory, text=True, capture_output=True, timeout=timeout)
            status[name] = "ok" if result.returncode == 0 else (
                (result.stdout + result.stderr).strip() or f"exit status {result.returncode}"
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            status[name] = str(exc)
    return prefix, status


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=int, default=2, help="parallel pack builds (default: 2)")
    parser.add_argument("--timeout", type=float, default=600, help="seconds per Go command (default: 600)")
    parser.add_argument("--prefix", default="", help="comma-separated prefixes (default: all)")
    parser.add_argument("--output", default=str(ROOT / "docs" / "pack-module-results.json"))
    args = parser.parse_args()
    if args.jobs < 1 or args.timeout <= 0:
        parser.error("--jobs and --timeout must be positive")

    available = {
        manifest.parent.name for manifest in PACKS.glob("*/upstream.json")
    }
    if not available:
        parser.error("no bundled pack manifests found")
    wanted = {p.strip() for p in args.prefix.split(",") if p.strip()}
    missing = wanted - available
    if missing:
        parser.error("unknown pack prefixes: " + ", ".join(sorted(missing)))
    prefixes = sorted(wanted or available)
    for prefix in prefixes:
        if not (PACKS / prefix / "go.mod").is_file():
            raise SystemExit(f"{prefix} is not a pack module")

    results = []
    failures = 0
    started = time.monotonic()
    print(f"Checking {len(prefixes)} pack modules with {args.jobs} workers", flush=True)
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = {pool.submit(check, prefix, args.timeout): prefix for prefix in prefixes}
        for future in as_completed(futures):
            prefix, status = future.result()
            results.append({"prefix": prefix, **status})
            errors = [f"{name}: {error}" for name, error in status.items() if error != "ok"]
            if errors:
                failures += 1
                print(f"FAIL {prefix}: " + "; ".join(errors), file=sys.stderr, flush=True)
            print(f"[{len(results)}/{len(prefixes)}] {'FAIL' if errors else 'PASS'} {prefix} "
                  f"({time.monotonic() - started:.1f}s elapsed)", flush=True)

    results.sort(key=lambda row: row["prefix"])

    report = {
        "go_version": subprocess.run(
            ["go", "version"], cwd=ROOT, text=True, capture_output=True, check=True
        ).stdout.strip(),
        "method": "go test ./... and go vet ./... inside every icons/<prefix> module in read-only module mode",
        "pack_modules": [row["prefix"] for row in results],
        "results": results,
    }
    target = pathlib.Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Checked {len(results)} pack modules, {failures} failed; wrote {target}", flush=True)
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
