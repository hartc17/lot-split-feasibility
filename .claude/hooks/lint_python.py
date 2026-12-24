"""Lint the one Python file that was just edited, and report problems back to Claude."""

import json
import subprocess
import sys

path = json.load(sys.stdin)["tool_input"]["file_path"]

if path.endswith(".py"):
    # F401 is left to pre-commit, because imports are often added before the code that uses them.
    ruff = [sys.executable, "-m", "ruff", "check", "--quiet", "--extend-ignore", "F401", path]
    result = subprocess.run(ruff, capture_output=True, text=True)
    if result.returncode != 0:
        print(result.stdout + result.stderr, file=sys.stderr)
        sys.exit(2)
