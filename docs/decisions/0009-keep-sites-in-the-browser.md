# 9. Keep sites in the browser

**Date:** 2026-12-24

## Context

Someone comparing parcels needs a list of them that is still there tomorrow.
Until now the work was lost when the browser tab closed.
The app has no user accounts.

| Option | Good | Bad |
|---|---|---|
| Browser storage | No sign-in, and nothing leaves the user's computer | One browser only, about 5 MB |
| Database, with accounts | Works on every device | Sign-in, password resets, and looking after people's data |
| Database, with a secret link per user | Works on every device without sign-in | Losing the link loses the list, and anyone with it can change the list |

## Decision

Save sites in the browser's local storage.
Each site is its own record, so two open tabs do not overwrite each other's list.
A change in one tab shows up in the others.

A site's status is worked out from its data and never stored, so it cannot disagree with the site.
It is completed while it has results, and editing the parcel or its rules clears those.

## Consequences

- Sites do not follow the user to another device, and clearing the browser's data removes them. The Sites page says so.
- The sample parcel takes about 13,000 characters, so a browser holds a few hundred sites like it.
- If a site cannot be saved, the app says so.
- If two tabs edit the same site, the last change wins.
- Records carry a version number. A later change to their shape has to convert old records, not drop them.
- A shared report is still the way to send a result to someone. Notes are not part of it.
