# 2. CI enforces the rules, hooks give faster feedback

**Date:** 2026-12-24

## Context

The README said linting was enforced by pre-commit, but the hook only runs where someone has installed it.
Nothing checked pull requests.
The committed UI build in `app/static/` could also fall behind its source without anyone noticing.

## Decision

GitHub Actions runs the tests, every pre-commit check, and a fresh UI build on each pull request.
It fails if the fresh build differs from the committed one.
Claude Code hooks run only quick checks: ruff on the edited Python file, and a block on migrations already on `main`.

## Tradeoffs

- Edit hooks do not see files changed through shell commands, so they are a convenience and not a guarantee.
- Committing the UI build adds noise to diffs, but the app runs from a clone without Node.
- There is no type checker yet. Tests and Pydantic models at the API boundary cover part of that gap.
