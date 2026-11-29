#!/usr/bin/env python3
"""Build zero, one, ten and one hundred accessors and inspect SVG payloads."""
import glob
import json
import os
import pathlib
import re
import subprocess
import tempfile

from verification_process import run_command

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACK = ROOT / "icons" / "lucide"

SIMPLE_ESCAPES = {
    "a": "\a",
    "b": "\b",
    "f": "\f",
    "n": "\n",
    "r": "\r",
    "t": "\t",
    "v": "\v",
    "\\": "\\",
    '"': '"',
    "'": "'",
}


def unquote_go(literal):
    """Decode a Go interpreted string literal without shelling out to Go."""
    if len(literal) < 2 or literal[0] != '"' or literal[-1] != '"':
        raise ValueError(f"not a quoted Go string: {literal[:40]}")
    inner = literal[1:-1]
    out = []
    index = 0
    while index < len(inner):
        char = inner[index]
        if char != "\\":
            out.append(char)
            index += 1
            continue
        escape = inner[index + 1]
        if escape in SIMPLE_ESCAPES:
            out.append(SIMPLE_ESCAPES[escape])
            index += 2
        elif escape == "x":
            out.append(chr(int(inner[index + 2:index + 4], 16)))
            index += 4
        elif escape == "u":
            out.append(chr(int(inner[index + 2:index + 6], 16)))
            index += 6
        elif escape == "U":
            out.append(chr(int(inner[index + 2:index + 10], 16)))
            index += 10
        elif escape in "01234567":
            out.append(chr(int(inner[index + 1:index + 4], 8)))
            index += 4
        else:
            raise ValueError(f"unsupported Go escape \\{escape}")
    return "".join(out)


def load_payloads():
    """Accessors keep the only copy of each SVG, so read the Go literals."""
    payloads = {}
    for path in sorted(pathlib.Path(p) for p in glob.glob(str(PACK / "*.go"))):
        text = path.read_text()
        if not re.search(r"func [A-Za-z0-9_]+\(\) \*core\.SVG", text):
            continue
        match = re.search(r"\.get\((\"(?:[^\"\\]|\\.)*\")\)", text)
        if not match:
            raise SystemExit(f"no SVG literal in {path}")
        payloads[path.stem] = unquote_go(match.group(1))
    return payloads


def run(*args, cwd=ROOT):
    result = run_command(args, cwd=cwd, timeout=600)
    if result.returncode:
        raise subprocess.CalledProcessError(result.returncode, args, result.stdout, result.stderr)
    return result.stdout.strip()


def main():
    icons = []
    symbols = {}
    for path in sorted(pathlib.Path(p) for p in glob.glob(str(PACK / "*.go"))):
        match = re.search(r"func ([A-Za-z0-9_]+)\(\) \*core\.SVG", path.read_text())
        if match:
            name = path.stem
            icons.append(name)
            symbols[name] = match.group(1)
    if len(icons) < 100:
        raise SystemExit(f"Lucide package has {len(icons)} accessors; 100 are needed")
    quoted = load_payloads()
    payloads = {}
    payloads_for_name = {}
    for name in icons:
        svg = quoted[name].encode().strip()
        payloads_for_name[name] = svg
        payloads.setdefault(svg, []).append(name)
    measurements = []
    with tempfile.TemporaryDirectory(prefix="nsgo-iconify-tree-") as tmp_name:
        tmp = pathlib.Path(tmp_name)
        # The pack is its own module, so build a consumer module that replaces it.
        goMod = "\n".join([
            "module example.org/treeshaking",
            "",
            "go " + run("go", "list", "-m", "-f", "{{.GoVersion}}"),
            "",
            "require (",
            "\tgithub.com/ayangweb/nsgo-iconify/icons/lucide v0.0.0",
            "\tgithub.com/nsgo-dev/nsgo " + run("go", "list", "-m", "-f", "{{.Version}}", "github.com/nsgo-dev/nsgo"),
            ")",
            "",
            "replace github.com/ayangweb/nsgo-iconify/icons/lucide => " + json.dumps(PACK.as_posix()),
            "",
        ])
        (tmp / "go.mod").write_text(goMod)
        (tmp / "go.sum").write_text((ROOT / "go.sum").read_text())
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
            binary = tmp / (f"icons-{count}" + (".exe" if os.name == "nt" else ""))
            run("go", "build", "-trimpath", "-buildvcs=false", "-ldflags=-s -w", "-o", str(binary),
                "main-"+str(count)+".go", cwd=tmp)
            run(str(binary))  # Exercise the retained accessors, including parsing.
            payload = binary.read_bytes()
            selected_payloads = {payloads_for_name[name] for name in selected}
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
    output = ROOT / "reports" / "tree-shaking-results.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n")
    for row in measurements:
        print(f"{row['icons_used']:>3} icons  {row['binary_bytes']:>10,} bytes  "
              f"{row['unique_svg_payloads_present']} unique SVG payloads present / "
              f"{row['unique_svg_payloads_absent']} absent")
    print(f"Wrote {output.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
