---
type: Decision
title: "The Alchemy repin leaves symlinks out of the vendored packages"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Skip symlinks"
  - "Keep symlinks"
recommended: "Skip symlinks"
answer: "Skip symlinks"
---

Asked during the 12-21-26 dependency update. Upstream Alchemy's alchemy-run/alchemy#4579 added a symlink test fixture
(`src/rolldown/test/fixtures/module-rules-symlink-dir/linked`, pointing at `real`) to `@alchemy.run/cloudflare-runtime`.
The repin's tarball reader takes only regular files, so the move to upstream main stopped.

**Question:** what should the repin do with a symlink in an upstream build?

**Answer:** I chose to skip symlinks; the agent recommended the same. Benjamin had said first: "I just want the latest
main on alchemy deps synced with our vendored versions", which ruled out pinning before #4579. The repin drops each
symbolic link from the vendored file and prints its name. Every other member type is still refused by name, and so is a
link in the npm release the ceiling check reads.

**Why:** `npm pack` leaves symlinks out too, so the vendored file matches what the npm release will hold, and this
fixture is never loaded at runtime. Rejected: keeping links that point inside the package. That copies upstream more
closely, but it loosens the reader's rule and needs bun's install of a linked tarball proven.
