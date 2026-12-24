# 5. Host the demo on Fly.io and Neon

**Date:** 2026-12-24

## Context

The demo should load straight away when someone opens the link, and cost little or nothing.
It needs PostGIS, and enough memory to look up existing buildings.

## Decision

One always-on 512 MB server on Fly.io runs the app, and Neon's free plan holds the database.
Both are in Virginia.
Building tiles are kept in temporary files instead of memory, which made 512 MB enough.

## Options not chosen

- **Google Cloud Run:** likely free, but the first visit after a quiet spell is slow.
- **Render:** its free plan takes about a minute to wake up, and its free database expires after 30 days.
- **Hugging Face Spaces:** Docker apps need a paid plan.

## Tradeoffs

- The server costs about $3.69 a month, which Fly's $5 monthly credit covers. Going over the credit moves the account to paid use.
- The first building lookup in an area takes about 8 seconds, and took 45 seconds in central Los Angeles. Later ones there are quick.
- Flood zones cover Hays County, Texas only. Everywhere else they are listed as not checked.
- Deploys are run by hand, not by CI, so no deploy key is stored on GitHub.
