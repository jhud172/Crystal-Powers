"""Read-only Flyway source-history guard; never connects to a database or repairs history."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

BASELINE = "12aa636b7fc6fa6ba5a47df6e0607a00cca00df6"
LOCATIONS = ("src/main/resources/db/migration", "src/main/java/db/migration")
MAX_FILES = 1000
MAX_BYTES = 2 * 1024 * 1024
VERSIONED = re.compile(r"V([0-9]+(?:[._][0-9]+)*)__[^/]+\.(?:sql|java)\Z")


def version(name):
    match = VERSIONED.fullmatch(name)
    if not match:
        raise ValueError("INVALID_MIGRATION_NAME")
    parts = [int(value) for value in re.split(r"[._]", match[1])]
    while len(parts) > 1 and parts[-1] == 0:
        parts.pop()
    return tuple(parts)


def reject_links(path):
    for item in (path, *path.parents):
        if item.is_symlink() or getattr(item, "is_junction", lambda: False)():
            raise ValueError("LINKED_MIGRATION_PATH")


def git(root, *arguments):
    result = subprocess.run(["git", "-C", str(root), *arguments],
                            capture_output=True, timeout=15, check=False)
    if result.returncode:
        raise ValueError("BASELINE_GIT_READ_FAILED")
    return result.stdout


def entry(path, data):
    if len(data) > MAX_BYTES:
        raise ValueError("MIGRATION_SIZE_LIMIT")
    # Git may check out CRLF on Windows. Every other byte must remain unchanged.
    normalised = data.replace(b"\r\n", b"\n")
    data.decode("utf-8", errors="strict")
    return {"path": path, "version": ".".join(map(str, version(Path(path).name))),
            "sha256": hashlib.sha256(data).hexdigest(),
            "lfSha256": hashlib.sha256(normalised).hexdigest()}


def verify(root, baseline=BASELINE):
    root = Path(root).absolute()
    reject_links(root)
    if not root.is_dir() or not re.fullmatch(r"[0-9a-f]{40}", baseline):
        raise ValueError("IMMUTABLE_BASELINE_REQUIRED")
    resolved = git(root, "rev-parse", "--verify", baseline + "^{commit}").decode().strip()
    if resolved != baseline:
        raise ValueError("BASELINE_PIN_MISMATCH")
    released_paths = git(root, "ls-tree", "-r", "--name-only", baseline, "--", *LOCATIONS).decode("utf-8").splitlines()
    if not released_paths or len(released_paths) > MAX_FILES:
        raise ValueError("BASELINE_INVENTORY_LIMIT")
    released = {path: entry(path, git(root, "show", baseline + ":" + path)) for path in released_paths}
    current = {}
    for location in LOCATIONS:
        directory = root / location
        reject_links(directory)
        if not directory.is_dir():
            continue
        for path in directory.rglob("*"):
            reject_links(path)
            if path.is_file():
                if len(current) >= MAX_FILES or path.stat().st_size > MAX_BYTES:
                    raise ValueError("CURRENT_INVENTORY_LIMIT")
                relative = path.relative_to(root).as_posix()
                current[relative] = entry(relative, path.read_bytes())
    versions = {}
    for path, item in current.items():
        versions.setdefault(item["version"], []).append(path)
    duplicates = {key: sorted(paths) for key, paths in versions.items() if len(paths) > 1}
    missing = sorted(released.keys() - current.keys())
    changed = sorted(path for path in released.keys() & current.keys()
                     if released[path]["lfSha256"] != current[path]["lfSha256"])
    additions = sorted(current.keys() - released.keys())
    ceiling = max(version(Path(path).name) for path in released)
    out_of_order = [path for path in additions if version(Path(path).name) <= ceiling]
    errors = (["DUPLICATE_VERSIONS"] if duplicates else []) + (["RELEASED_MIGRATIONS_MISSING"] if missing else [])
    errors += (["RELEASED_MIGRATIONS_CHANGED"] if changed else []) + (["ADDITIONS_BELOW_RELEASED_CEILING"] if out_of_order else [])
    return {"status": "FAIL" if errors else "PASS", "baselineCommit": baseline,
            "baselineMigrationCount": len(released), "currentMigrationCount": len(current),
            "baselineCeiling": ".".join(map(str, ceiling)), "errors": errors,
            "duplicateVersions": duplicates, "missingReleasedPaths": missing,
            "changedReleasedPaths": changed, "additions": additions, "outOfOrderAdditions": out_of_order,
            "currentManifest": [current[path] for path in sorted(current)],
            "limits": ["Source history only; no database applied-history or upgrade execution proof.",
                       "Comparison permits CRLF/LF differences only; no repair, renumber or checksum rewrite.",
                       "Migration roots accept versioned SQL/Java only; unexpected files fail closed."]}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--baseline-commit", default=BASELINE)
    args = parser.parse_args(argv)
    try:
        report = verify(args.root, args.baseline_commit)
    except (ValueError, OSError, UnicodeError, subprocess.TimeoutExpired) as error:
        code = str(error) if isinstance(error, ValueError) and re.fullmatch(r"[A-Z_]+", str(error)) else "SOURCE_READ_FAILED"
        report = {"status": "FAIL", "errors": [code]}
    print(json.dumps(report, indent=2))
    return 0 if report["status"] == "PASS" else 2


if __name__ == "__main__":
    raise SystemExit(main())
