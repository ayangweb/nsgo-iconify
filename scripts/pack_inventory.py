"""Discover bundled packs without silently skipping a damaged manifest."""
import pathlib


def pack_manifests(directory, wanted=()):
    directory = pathlib.Path(directory)
    packs = {path.name: path for path in directory.iterdir()
             if not path.name.startswith(".") and (path.is_dir() or path.is_symlink())}
    if not packs:
        raise ValueError("no bundled pack directories found")
    missing = set(wanted) - packs.keys()
    if missing:
        raise ValueError("unknown pack prefixes: " + ", ".join(sorted(missing)))
    manifests = []
    for prefix in sorted(wanted or packs):
        pack = packs[prefix]
        if pack.is_symlink():
            raise ValueError(f"refuse linked pack directory: {pack}")
        manifest = pack / "upstream.json"
        if manifest.is_symlink() or not manifest.is_file():
            raise ValueError(f"{prefix}: missing or linked pack manifest {manifest}")
        manifests.append(manifest)
    return manifests
