#!/usr/bin/env python3
"""Build zero, one, ten and one hundred accessors and inspect SVG payloads."""
import glob
import json
import pathlib
import re
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACK = ROOT / "icons" / "lucide"
SVG_DIR = PACK / "svg"


def run(*args, cwd=ROOT):
    return subprocess.run(args, cwd=cwd, check=True, text=True, capture_output=True).stdout.strip()


def main():
    icons = []
    symbols = {}
    payloads = {}
    for path in sorted(pathlib.Path(p) for p in glob.glob(str(PACK / "*.go"))):
        match = re.search(r"func ([A-Za-z0-9_]+)\(\) \*core\.SVG", path.read_text())
        if match:
            name = path.stem
            icons.append(name)
            symbols[name] = match.group(1)
            svg = (SVG_DIR / f"{name}.svg").read_bytes().strip()
            payloads.setdefault(svg, []).append(name)
    if len(icons) < 100:
        raise SystemExit(f"Lucide package has {len(icons)} accessors; 100 are needed")
    measurements = []
    with tempfile.TemporaryDirectory(prefix="nsgo-iconify-tree-") as tmp_name:
        tmp = pathlib.Path(tmp_name)
        for count in (0, 1, 10, 100):
            selected = icons[:count]
            package_alias = "lucide" if count else "_"
            code = [
                "package main",
                'import ("fmt"; "github.com/nsgo-dev/nsgo/core"; '
                f'{package_alias} "github.com/ayangweb/nsgo-iconify/icons/lucide")',
                "func main() {",
                # Keep the same SVG renderer in the baseline, without retaining
                # any Lucide accessor. Blank import also detects eager init data.
                'baseline := core.MustParseSVG([]byte(`<svg viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>`)); '
                'w, h := baseline.Size(); fmt.Print(w, h)',
            ]
            for index, name in enumerate(selected):
                code.append(f"w{index}, h{index} := lucide.{symbols[name]}().Size(); fmt.Print(w{index}, h{index})")
            code.append("}")
            source = tmp / f"main-{count}.go"
            source.write_text("\n".join(code) + "\n")
            binary = tmp / f"icons-{count}"
            run("go", "build", "-trimpath", "-buildvcs=false", "-ldflags=-s -w", "-o", str(binary), str(source))
            run(str(binary))  # Exercise the retained accessors, including parsing.
            payload = binary.read_bytes()
            selected_payloads = {
                (SVG_DIR / f"{name}.svg").read_bytes().strip() for name in selected
            }
            present_payloads = {svg for svg in payloads if svg in payload}
            unexpected = [svg for svg in present_payloads if svg not in selected_payloads]
            missing = [svg for svg in selected_payloads if svg not in present_payloads]
            if unexpected or missing:
                raise SystemExit(
                    f"{count}-icon binary: unexpected unique SVG payloads={len(unexpected)}, "
                    f"missing used payloads={len(missing)}"
                )
            measurements.append({
                "icons_used": count,
                "binary_bytes": binary.stat().st_size,
                "unique_svg_payloads_present": len(present_payloads),
                "unique_svg_payloads_absent": len(payloads) - len(present_payloads),
                "icon_names_sharing_payloads": sum(1 for owners in payloads.values() if len(owners) > 1),
                "icons": selected,
            })
    result = {
        "go_version": run("go", "version"),
        "goos": run("go", "env", "GOOS"),
        "goarch": run("go", "env", "GOARCH"),
        "accessors_in_pack": len(icons),
        "unique_svg_payloads_in_pack": len(payloads),
        "method": "go build -trimpath -buildvcs=false -ldflags='-s -w'; same SVG renderer in zero-icon baseline; executables run; exact generated SVG strings checked in each executable",
        "measurements": measurements,
    }
    baseline_bytes = measurements[0]["binary_bytes"]
    for row in measurements:
        row["bytes_above_baseline"] = row["binary_bytes"] - baseline_bytes
    output = ROOT / "docs" / "tree-shaking-results.json"
    output.write_text(json.dumps(result, indent=2) + "\n")
    for row in measurements:
        print(f"{row['icons_used']:>3} icons  {row['binary_bytes']:>10,} bytes  "
              f"{row['unique_svg_payloads_present']} unique SVG payloads present / "
              f"{row['unique_svg_payloads_absent']} absent")
    print(f"Wrote {output.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
