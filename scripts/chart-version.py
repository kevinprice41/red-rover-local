#!/usr/bin/env python3
"""Print a chart version from the sibling GitOps catalog."""

from __future__ import annotations

import sys
from pathlib import Path

try:
    import yaml
except ImportError:
    yaml = None


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: chart-version.py <versions.yaml> <chart>", file=sys.stderr)
        return 2
    path = Path(sys.argv[1])
    name = sys.argv[2]
    text = path.read_text()
    if yaml is not None:
        data = yaml.safe_load(text)
        version = data["spec"]["charts"][name]["version"]
        print(version)
        return 0
    needle = f"    {name}:"
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if line == needle:
            for follow in lines[index + 1 : index + 6]:
                if follow.strip().startswith("version:"):
                    print(follow.split(":", 1)[1].strip())
                    return 0
    print(f"chart {name} missing from {path}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
