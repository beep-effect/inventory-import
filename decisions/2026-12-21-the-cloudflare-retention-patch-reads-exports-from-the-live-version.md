---
type: Decision
title: "The retained-storage patch reads a Worker's exports from its live version"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Read it from the live version"
  - "Port it, accept the gap"
  - "Drop the patch"
recommended: "Read it from the live version"
answer: "Read it from the live version"
---

Asked while moving the Alchemy pin from 6f7c0aa to dcfcb24. The new `@distilled.cloud/cloudflare` renamed its Workers
and D1 operations, and its Worker settings response no longer declares `exports`. The response is decoded by a schema
that drops undeclared fields, so `packages/patches/alchemy-cloudflare/01-verify-retained-storage.patch` would read no
exports on an unpinned deploy and its Durable Object storage check would pass without checking.

**Question:** how should the re-made patch close that gap?

**Answer:** I chose to read it from the live version; the agent recommended the same. With no version pinned, the
patch reads the Worker's deployment, takes the one version that serves all its traffic, and compares that version's
exports. A deployment it cannot reduce to one such version is refused as unavailable, as before for a missing identity.

**Why:** the check stays as strict as it was. Rejected: porting the renames and accepting a weaker check on unpinned
deploys, and dropping the patch while Cloudflare is spun down.
