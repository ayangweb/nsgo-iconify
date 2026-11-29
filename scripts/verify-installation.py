#!/usr/bin/env python3
"""Install a pushed revision and run one accessor from each bundled Go pack."""
import argparse
import json
import os
import pathlib
import re
import subprocess
import tempfile
import time

from pack_inventory import pack_manifests
from verification_process import run_command

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODULE = "github.com/ayangweb/nsgo-iconify"


def run(*args, cwd=ROOT, env=None, timeout=1800):
    result = run_command(args, cwd=cwd, env=env, timeout=timeout)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    return result.stdout.strip()


def transient_install_error(error):
    if isinstance(error, subprocess.TimeoutExpired):
        return True
    message = str(error).lower()
    return any(marker in message for marker in (
        "could not connect to server", "failed to connect", "connection reset",
        "connection refused", "connection timed out", "i/o timeout",
        "tls handshake timeout", "temporary failure in name resolution",
        "429 too many requests", "500 internal server error", "502 bad gateway",
        "503 service unavailable", "504 gateway timeout",
    ))


def resolve_versions(packs, revision, folder, env, timeout):
    # A hash passed to `go get` is an ambiguous package query: Go may probe
    # ancestor modules, including this very large repository's root. Resolve
    # the known nested modules first, then install their exact versions.
    paths = {f"{MODULE}/icons/{pack['prefix']}" for pack in packs}
    output = run("go", "list", "-m", "-json",
                 *[f"{MODULE}/icons/{pack['prefix']}@{revision}" for pack in packs],
                 cwd=folder, env=env, timeout=timeout)
    decoder = json.JSONDecoder()
    versions = {}
    while output.strip():
        module, end = decoder.raw_decode(output.lstrip())
        output = output.lstrip()[end:]
        path, version = module.get("Path"), module.get("Version")
        if path not in paths or path in versions or not isinstance(version, str) or not version:
            raise RuntimeError(f"Unexpected resolved module: {module}")
        if version.rsplit("-", 1)[-1].lower() != revision[:12].lower():
            raise RuntimeError(f"{path} resolved to a version for a different Git revision: {version}")
        if module.get("Replace"):
            raise RuntimeError(f"{path} must resolve without a replacement")
        origin = module.get("Origin") or {}
        if origin.get("Hash") and origin["Hash"] != revision:
            raise RuntimeError(f"{path} resolved to a different Git revision")
        versions[path] = version
    if versions.keys() != paths:
        raise RuntimeError("Module resolution did not cover every requested pack")
    return versions


def install_packs(packs, revision, folder, env, batch_size, timeout, attempts=3):
    for start in range(0, len(packs), batch_size):
        batch = packs[start:start + batch_size]
        end = start + len(batch)
        print(f"Installing packs {start + 1}-{end}/{len(packs)}: " +
              ", ".join(pack["prefix"] for pack in batch), flush=True)
        versions = None
        for attempt in range(1, attempts + 1):
            try:
                if versions is None:
                    versions = resolve_versions(batch, revision, folder, env, timeout)
                run("go", "get", *[f"{path}@{version}" for path, version in versions.items()],
                    cwd=folder, env=env, timeout=timeout)
                break
            except (RuntimeError, subprocess.TimeoutExpired) as error:
                if attempt == attempts or not transient_install_error(error):
                    raise
                # The public proxy/checksum service can cache a transient 404
                # containing an upstream connection failure for one minute.
                print(f"Temporary installation failure ({attempt}/{attempts}): {error}\n"
                      "Retrying the same batch in 60 seconds with checksum verification enabled",
                      flush=True)
                time.sleep(60)
        for pack in batch:
            pack["resolved_module_version"] = versions[f"{MODULE}/icons/{pack['prefix']}"]
        print(f"Installed {end}/{len(packs)} public pack modules", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", default="HEAD", help="already pushed local Git revision (default: HEAD)")
    parser.add_argument("--prefix", default="", help="comma-separated prefixes to install (default: every pack)")
    parser.add_argument("--batch-size", type=int, default=16, help="pack modules per go get (default: 16)")
    parser.add_argument("--timeout", type=int, default=1800, help="timeout in seconds per resolution or installation command (default: 1800)")
    parser.add_argument("--attempts", type=int, default=3, help="attempts per batch for transient network failures (default: 3)")
    parser.add_argument("--output", default=str(ROOT / "reports/installation-results.json"), help="installation evidence JSON path")
    args = parser.parse_args()
    if args.batch_size < 1 or args.timeout < 1 or args.attempts < 1:
        parser.error("--batch-size, --timeout and --attempts must be positive")
    revision = run("git", "rev-parse", "--verify", args.revision + "^{commit}")
    wanted = [part.strip() for part in args.prefix.split(",") if part.strip()]
    try:
        manifests = pack_manifests(ROOT / "icons", wanted)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    packs = []
    for manifest in manifests:
        meta = json.loads(manifest.read_text())
        if meta.get("prefix") != manifest.parent.name:
            raise RuntimeError(f"Manifest prefix {meta.get('prefix')!r} does not match directory {manifest.parent.name!r}")
        name = meta["generated_files"][0]
        source = (manifest.parent / (name + ".go")).read_text()
        symbol = re.search(r"func ([A-Za-z0-9_]+)\(\) \*core\.SVG", source)
        if symbol is None:
            raise RuntimeError(f"No accessor in {manifest.parent / (name + '.go')}")
        packs.append({"prefix": meta["prefix"], "icon": name, "accessor": symbol.group(1)})
    if not packs:
        raise RuntimeError("No bundled packs found")

    env = dict(os.environ, GOWORK="off")
    with tempfile.TemporaryDirectory(prefix="nsgo-iconify-installation-") as folder:
        # A public-install check must not depend on modules populated by a
        # previous direct/checksum-excluded run. In particular, cached ancestor
        # metadata can change Go's package-query probes. Keep checksum policy
        # unchanged and exercise a genuinely independent module cache.
        env["GOMODCACHE"] = str(pathlib.Path(folder) / "modcache")
        run("go", "mod", "init", "example.org/iconify-consumer", cwd=folder, env=env)
        print(f"Installing {len(packs)} public packages at {revision}", flush=True)
        install_packs(packs, revision, folder, env, args.batch_size, args.timeout, args.attempts)
        imports = ['"fmt"', '"github.com/nsgo-dev/nsgo/core"']
        calls = []
        for index, pack in enumerate(packs):
            imports.append(f'pack{index} "{MODULE}/icons/{pack["prefix"]}"')
            calls.append(f'{{{json.dumps(pack["prefix"])}, pack{index}.{pack["accessor"]}()}},')
        source = "\n".join([
            "package main",
            "import (" + ";".join(imports) + ")",
            "func main() {",
            "for _, icon := range []struct { prefix string; svg *core.SVG }{",
            *calls,
            "} {",
            "w, h := icon.svg.Size()",
            'if w <= 0 || h <= 0 { panic("invalid SVG size: " + icon.prefix) }',
            'fmt.Printf("%s %gx%g\\n", icon.prefix, w, h)',
            "}}",
        ]) + "\n"
        pathlib.Path(folder, "main.go").write_text(source)
        output = run("go", "run", "-mod=readonly", ".", cwd=folder, env=env)
        rows = output.splitlines()
        if len(rows) != len(packs):
            raise RuntimeError(f"Unexpected consumer output: {output}")
        for pack, row in zip(packs, rows):
            prefix, size = row.split()
            if prefix != pack["prefix"]:
                raise RuntimeError(f"Unexpected pack in consumer output: {row}")
            pack["svg_size"] = size
        for pack in packs:
            installed = json.loads(run("go", "list", "-m", "-json", f"{MODULE}/icons/{pack['prefix']}", cwd=folder, env=env))
            if installed.get("Replace"):
                raise RuntimeError(f"{pack['prefix']} must install without a local replacement")
            if installed.get("Version") != pack["resolved_module_version"]:
                raise RuntimeError(f"{pack['prefix']} installed a different module version")
            pack["module_version"] = installed["Version"]
        installed = json.loads(run("go", "list", "-m", "-json", f"{MODULE}/icons/{packs[0]['prefix']}", cwd=folder, env=env))

    report = {
        "revision": revision,
        "module": installed["Path"],
        "version": installed["Version"],
        "go_version": run("go", "version"),
        "goos": run("go", "env", "GOOS"),
        "goarch": run("go", "env", "GOARCH"),
        "go_environment": json.loads(run("go", "env", "-json", "GOPROXY", "GOSUMDB",
                                         "GONOSUMDB", "GOPRIVATE", "GONOPROXY", env=env)),
        "method": f"go list -m -json resolves {'every bundled pack module path' if not wanted else 'the selected pack module paths'} at the pushed revision; go get installs those exact versions in a temporary independent module and fresh module cache with GOWORK=off and no replace; go run -mod=readonly exercises one accessor per pack; installed versions must match resolution; inherited proxy and checksum policy is recorded unchanged",
        "limitations": "Covers the recorded revision and one accessor per installed pack under the recorded Go environment. A direct or checksum-excluded run does not establish availability through the default public proxy/checksum services. Does not create or verify a release tag, test every accessor, or establish native visual equivalence.",
        "collections": packs,
    }
    target = pathlib.Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2) + "\n")
    print(output)
    print(f"Installed {report['module']}@{report['version']}; wrote {target}")


if __name__ == "__main__":
    main()
