# 6. Store report snapshots

**Date:** 2026-12-24

## Context

Someone who finds a promising parcel wants to send the result to a colleague.
The engine and the flood data will keep changing, and the demo has no accounts.

## Decision

A report is a saved copy of the request and the response, opened at `/r/{id}`.

- **A link shows the original answer.** It does not rerun the analysis, so the result a person was sent does not change.
- **The server computes what it saves.** It takes the same input as an analysis and ignores any result the browser sends, so a link cannot show an answer the app did not give.
- **Nothing is saved until the user asks.** Running an analysis stores nothing.
- **IDs are random, and there is no list.** Report pages ask search engines not to index them.
- **Storage has a ceiling.** One report is limited to 300 KB and the table to 1,000 reports, about 300 MB. When it is full, new links are refused and old ones keep working.

## Tradeoffs

- Anyone with a link can open it, and there is no way to delete one from the app.
- Changes to the request or response must still read older reports, so new fields need a default.
- One visitor could fill the table. Deleting the oldest reports instead would let them break other people's links.
- The analysis runs a second time when a link is made. It takes well under a second.

## Alternatives

- **Put the input in the URL:** needs no storage, but the link would be very long and the answer could change.
- **Rerun on every open:** stores less, but two people could see different answers from one link.
