---
type: Decision
title: "Close #1623 and keep vendor/alchemy repinned to Alchemy main"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Close #1623 and keep vendor/alchemy repinned to Alchemy main"
  - "Keep #1623 open as a held draft while repinning vendor/alchemy to main"
  - "Stop the Alchemy repin and wait for a newer npm release to land #1623"
recommended: "Close #1623 and keep vendor/alchemy repinned to Alchemy main"
answer: "Close #1623 and keep vendor/alchemy repinned to Alchemy main"
---

# Close #1623 and keep vendor/alchemy repinned to Alchemy main

I chose; the agent recommended the same.

## Question

Pull request #1623 (`alchemy-off-the-pin/steps-2-5`) deletes `vendor/alchemy` to take `alchemy@2.0.0-beta.88` from npm.
It conflicts with `main`, fails `Preview` because `@alchemy.run/cloudflare` `2.0.0-beta.88` ships a v9 state-store
client incompatible with the live v11 `alchemy-state-store`, and predates `@alchemy.run/ontology` (Alchemy PR #3873,
merged to Alchemy `main` on 2026-12-13, not yet published to npm). What should happen to #1623 while Alchemy is
re-pinned?

## Answer

Close #1623 and keep `vendor/alchemy` repinned to Alchemy `main`. Revisit `goals/alchemy-off-the-pin` once npm
publishes a release newer than `2.0.0-beta.88` carrying the v11 state-store client and `@alchemy.run/ontology`.

## Rationale

Taking `2.0.0-beta.88` from npm would regress Cloudflare state-store compatibility and drop `@alchemy.run/ontology`,
while directly conflicting with repinning `vendor/alchemy` to Alchemy `main`. Closing #1623 keeps the open pull request
queue clean until a compatible npm release exists.

## How to reverse

Open a new pull request for `goals/alchemy-off-the-pin` once `bun run beep vendor alchemy ceiling` passes on a newer
npm release that also supports the live state store version.
