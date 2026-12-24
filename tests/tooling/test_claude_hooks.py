"""Tests for the Claude Code edit hooks, run as real processes the way Claude Code runs them."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

_HOOKS = Path(".claude/hooks").resolve()


def _run_hook(name: str, file_path: Path, cwd: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(_HOOKS / name)],
        input=json.dumps({"tool_input": {"file_path": str(file_path)}}),
        cwd=cwd,
        capture_output=True,
        text=True,
    )


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """A git repo whose origin/main holds one migration."""

    def git(*args: str) -> None:
        identity = ["-c", "user.name=t", "-c", "user.email=t@example.com"]
        subprocess.run(["git", *identity, *args], cwd=tmp_path, check=True, capture_output=True)

    versions = tmp_path / "migrations" / "versions"
    versions.mkdir(parents=True)
    (versions / "merged.py").write_text("")
    git("init")
    git("add", ".")
    git("commit", "-m", "initial")
    git("update-ref", "refs/remotes/origin/main", "HEAD")
    return tmp_path


def test_protect_migrations_merged_migration_is_blocked(repo):
    result = _run_hook("protect_migrations.py", repo / "migrations/versions/merged.py", repo)
    assert result.returncode == 2
    assert "Add a new migration" in result.stderr


@pytest.mark.parametrize("path", ["migrations/versions/new.py", "app/main.py"])
def test_protect_migrations_other_files_are_allowed(repo, path):
    assert _run_hook("protect_migrations.py", repo / path, repo).returncode == 0


def test_lint_python_problem_is_reported(tmp_path):
    bad = tmp_path / "bad.py"
    bad.write_text("print(undefined_name)\n")
    result = _run_hook("lint_python.py", bad, tmp_path)
    assert result.returncode == 2
    assert "F821" in result.stderr


@pytest.mark.parametrize(
    ("name", "content"),
    [("unused_import.py", "import os\n"), ("notes.md", "print(undefined_name)\n")],
)
def test_lint_python_acceptable_file_passes(tmp_path, name, content):
    (tmp_path / name).write_text(content)
    assert _run_hook("lint_python.py", tmp_path / name, tmp_path).returncode == 0
