#!/usr/bin/env python3
"""Generate and test independent packs at the pinned source; no repo pack writes."""
import json
import os
import pathlib
import shutil
import tempfile

from verification_process import run_command

ROOT = pathlib.Path(__file__).resolve().parents[1]
# Full path/stroke sets plus explicitly scoped color/gradient/clip-path samples.
CASES = [
    ("ant-design", []),
    ("bi", []),
    ("charm", []),
    ("feather", []),
    ("heroicons", []),
    ("tabler", []),
    ("mdi", []),
    ("octicon", []),
    ("ph", []),
    ("prime", []),
    ("ri", []),
    ("simple-icons", []),
    ("logos", ["google-icon", "vue", "github-icon"]),
    ("noto", ["red-heart", "grinning-face"]),
    ("flag", ["cn-4x3", "us-4x3"]),
]


def run(*args, cwd=ROOT, env=None):
    result = run_command(args, cwd=cwd, env=env, timeout=600)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    return result.stdout.strip()


def main():
    results = []
    pin = json.loads((ROOT / "data/source.json").read_text())
    with tempfile.TemporaryDirectory(prefix="nsgo-iconify-collections-") as tmp_name:
        tmp = pathlib.Path(tmp_name)
        tool = tmp / "iconiforge"
        run("go", "build", "-o", str(tool), "./cmd/iconiforge")
        # Keep license acquisition out of verification. The complete generation
        # inputs, including license snapshots, must already be versioned.
        shutil.copytree(ROOT / "data", tmp / "data")
        gomod = (ROOT / "go.mod").read_text().replace(
            "module github.com/ayangweb/nsgo-iconify", "module example.org/iconify-verification", 1
        )
        (tmp / "go.mod").write_text(gomod)
        shutil.copyfile(ROOT / "go.sum", tmp / "go.sum")
        for prefix, names in CASES:
            scope = "selected icons" if names else "complete collection including aliases"
            print(f"Generating {prefix}: {scope}", flush=True)
            lock = ROOT / "data/licenses" / f"{prefix}.json"
            if not lock.is_file():
                raise RuntimeError(f"Missing license lock: run go run ./cmd/iconiforge licenses -set {prefix}")
            args = [str(tool), "generate", "-set", prefix, "-data", str(tmp / "data"), "-out", str(tmp / "icons")]
            if names:
                args.extend(["-icons", ",".join(names)])
            run(*args)
            # Read-only regeneration compares accessors, SVGs, notices and metadata.
            run(*args, "-check")
            meta = json.loads((tmp / "icons" / prefix / "upstream.json").read_text())
            results.append({
                "prefix": prefix,
                "scope": scope,
                "requested_icons": names,
                "generated_accessors": meta["generated_icon_count"],
                "canonical_entries_in_source": meta["canonical_icon_count"],
                "aliases_in_source": meta["alias_count"],
                "source_sha256": meta["source_sha256"],
                "license": meta["license"],
                "license_source_url": meta["license_source_url"],
                "license_sha256": meta["license_sha256"],
                "license_terms_source_url": meta.get("license_terms_source_url"),
                "license_terms_sha256": meta.get("license_terms_sha256"),
            })
        print("Compiling and testing generated packs in an independent Go module", flush=True)
        env = dict(os.environ, GOWORK="off", GOPROXY="off", GOSUMDB="off")
        output = run("go", "test", "-mod=readonly", "./...", cwd=tmp, env=env)
        print(output, flush=True)
        run("go", "vet", "-mod=readonly", "./...", cwd=tmp, env=env)
    report = {
        "source_commit": pin["commit"],
        "go_version": run("go", "version"),
        "goos": run("go", "env", "GOOS"),
        "goarch": run("go", "env", "GOARCH"),
        "method": "source compatibility checks + NSGo ParseSVG; generate -check; go test and go vet in an independent module, including all generated accessors",
        "limitations": "Selected samples do not establish whole-collection coverage. Parser checks and compiled tests do not prove pixel-identical native rendering.",
        "collections": results,
    }
    target = ROOT / "reports/collection-compatibility-results.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(f"Verified {sum(row['generated_accessors'] for row in results):,} accessors; wrote {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
