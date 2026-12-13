---
type: Plan
title: "preview-agent-access, plan"
description: "The steps of the preview-agent-access goal: the token's policy on each preview, its secret in 1Password and the preview environment, the journeys pointed at a preview, and the close."
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance. Seeded on 2026-12-13; begun the same day, once its seeding merged. Status is
`todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Mint the Access service token on the previews' account and store its id and secret in 1Password; reference both in `op.env.local` and the repository's stack, as `PREVIEW_ACCESS` is | The 1Password item and the `preview` environment's secrets listed by name; the account change recorded here | | done |
| 2 | Each preview's Access application gains a service-token allow policy beside the email policy | A preview's plan shows both policies; with the headers the preview answers the app, without them the Access login | 1 | todo |
| 3 | The journeys take a preview: the token's headers and a preview test account's sign-in | `journey take-back --cut-off` passing against a pull request's preview, its record naming the address | 2 | todo |
| 4 | Close: SPEC `status: done`, Acceptance checked, in a Markdown-only pull request | `bun run beep goals done preview-agent-access` prints complete | 1 to 3 | todo |
