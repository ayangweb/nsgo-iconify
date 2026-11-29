#!/usr/bin/env python3
"""Report upstream changes for review without changing catalog, pins or packs."""
import argparse
import datetime
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
FIELDS = ("name", "version", "total", "author", "license")


def get_json(url):
    request = urllib.request.Request(url, headers={"User-Agent": "nsgo-iconify-maintenance"})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read(16 * 1024 * 1024 + 1)
    if len(data) > 16 * 1024 * 1024:
        raise ValueError("upstream metadata exceeds 16 MiB")
    return json.loads(data)


def compare_catalogs(before, after):
    changed = []
    for prefix in sorted(before.keys() & after.keys()):
        fields = {key: {"before": before[prefix].get(key), "after": after[prefix].get(key)}
                  for key in FIELDS if before[prefix].get(key) != after[prefix].get(key)}
        if fields:
            changed.append({"prefix": prefix, "fields": fields})
    return {"added": sorted(after.keys() - before.keys()),
            "removed": sorted(before.keys() - after.keys()), "changed": changed}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default=str(ROOT / "docs/upstream-status.json"))
    args = parser.parse_args()
    pin = json.loads((ROOT / "data/source.json").read_text(encoding="utf-8"))
    catalog = json.loads((ROOT / "data/collections.json").read_text(encoding="utf-8"))
    latest = get_json("https://api.github.com/repos/iconify/icon-sets/commits/master")["sha"]
    if not re.fullmatch(r"[0-9a-f]{40}", latest):
        raise ValueError("invalid upstream source commit")
    current = get_json(f"https://raw.githubusercontent.com/iconify/icon-sets/{latest}/collections.json")
    nsgo = get_json("https://proxy.golang.org/github.com/nsgo-dev/nsgo/@latest")
    match = re.search(r"^require github.com/nsgo-dev/nsgo (\S+)$",
                      (ROOT / "go.mod").read_text(encoding="utf-8"), re.MULTILINE)
    if match is None:
        raise ValueError("cannot find the pinned NSGo requirement")
    report = {
        "checked_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "source_commit": pin["commit"], "upstream_commit": latest,
        "source_update_available": pin["commit"] != latest,
        "nsgo": {"pinned": match.group(1), "latest": nsgo["Version"],
                 "update_available": match.group(1) != nsgo["Version"]},
        "catalog_changes": compare_catalogs(catalog, current),
        "limitations": "Metadata comparison only. Icon bodies and upstream license text can change "
                        "without catalog changes. No pins, license locks, dependencies or packs were updated.",
        "review_guide": "docs/maintenance.md",
    }
    target = pathlib.Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    changes = report["catalog_changes"]
    print(f"Source {pin['commit']} -> {latest}")
    print(f"Catalog: {len(changes['added'])} added, {len(changes['removed'])} removed, "
          f"{len(changes['changed'])} changed; NSGo {match.group(1)} -> {nsgo['Version']}")
    print(f"Review report: {target}")


if __name__ == "__main__":
    main()
