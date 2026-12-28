---
paths:
  - "tests/**"
---

# Tests

- Every new module gets a test file. No untested public functions.
- The default `pytest` run must not touch the network or a real database. Mock HTTP with `pytest-mock`.
- Spatial SQL is the exception: put it in `tests/postgis/`, which runs against a throwaway PostGIS database. The default run skips it, and CI runs it.
- Assert on results and side effects. Assert on an internal call only when the call is the contract, such as an adapter's HTTP request.
- Shared parcels and zoning inputs live in `tests/fixtures/`.
- Name tests `test_<thing>_<condition>_<expected>`.
- For geometry bugs, also test the parcel rotated and in another part of the country.
