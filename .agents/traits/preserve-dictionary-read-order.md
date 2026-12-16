---
name: preserve-dictionary-read-order
subject: "Owned TypeScript that copies, updates or traverses a string-keyed dictionary."
requirement: "Prefer the direct effect/Record operation when it preserves the caller’s contract, including which properties are read and when. Keep the original read order when a getter, proxy, callback or replacement expression can observe the difference."
applicability: "Includes tests and tooling. Excludes named structs, schema-owned operations, protected sources and cases already decided by a blocking law."
purpose: "Avoid changing results or side effects when replacing a spread, eager snapshot or short-circuiting traversal."
---

With a known origin, use `R.set(headers, "origin", origin)` to update a request.
Changing `{ ...rows, [id]: next() }` to `R.set(rows, id, next())` can change
the copy if `next()` edits a row. Keep the spread in that case.

A snapshot from `R.toEntries(resources)` reads every resource before processing
the first one. If reading one resource's operations can replace another
resource, switching to `R.collect` can lose the original value. Keep the
snapshot there. Use `R.collect` for a stable dictionary with a pure projection.
