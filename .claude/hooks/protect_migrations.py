"""Block edits to migrations already on main, which other databases may have applied."""

import json
import subprocess
import sys
from pathlib import Path

path = Path(json.load(sys.stdin)["tool_input"]["file_path"]).resolve()
versions = Path("migrations/versions").resolve()

if path.is_relative_to(versions):
    relative = path.relative_to(Path.cwd()).as_posix()
    on_main = subprocess.run(
        ["git", "cat-file", "-e", f"origin/main:{relative}"], capture_output=True
    )
    if on_main.returncode == 0:
        print(f"{relative} is already on main. Add a new migration instead.", file=sys.stderr)
        sys.exit(2)
