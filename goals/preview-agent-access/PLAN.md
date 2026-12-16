---
type: Plan
title: "preview-agent-access, plan"
description: "The steps of the preview-agent-access goal: the token's policy on each preview, its secret in 1Password and the preview environment, the journeys pointed at a preview, and the close."
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance. Seeded on 2026-12-13; closed the same day. Status is
`todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Mint the Access service token on the previews' account and store its id and secret in 1Password; reference both in `op.env.local` and the repository's stack, as `PREVIEW_ACCESS` is | The 1Password item and the `preview` environment's secrets listed by name; the account change recorded here | | done |
| 2 | Each preview's Access application gains a service-token allow policy beside the email policy | A preview's plan shows both policies; with the headers the preview answers the app, without them the Access login | 1 | done |
| 3 | The journeys take a preview: the token's headers and a preview test account's sign-in | `journey take-back --cut-off` passing against a pull request's preview, its record naming the address | 2 | done |
| 4 | Close: SPEC `status: done`, Acceptance checked, in a Markdown-only pull request | `bun run beep goals done preview-agent-access` prints complete | 1 to 3 | done |

## Closing note

Closed on 2026-12-13. Step 1 minted the token and stored it in 1Password and the `preview` environment
([history](history/2026-12-13-step-1-the-token.md)); step 2 put its policy beside the emails on each preview
([history](history/2026-12-13-step-2-the-policy-on-a-preview.md)); both are in pull request 1759. Step 3 pointed the
journeys at a preview, and `journey take-back --cut-off --preview` passed on pull request 1761's preview
([history](history/2026-12-13-step-3-the-journeys-take-a-preview.md)). The GitHub stack was never applied and was
not needed; the apply stays held for Benjamin
([decision](decisions/2026-12-13-the-github-stack-apply-is-held-for-benjamin.md)).

After closure, [pull request 1927](https://github.com/beep-effect/inventory-import/pull/1927) made the take-back
journey identify its own Activity row and recover its own pending import on a persistent preview. The
[repeat-run record](history/2026-12-15-take-back-retries.md) gives the evidence and recovery limits.

The cut-off journey remains timing-dependent on a deployed Worker. Two of four runs caught the walk mid-way.
The [deployed Worker question](../../explorations/verification-ladder/decisions/2026-12-13-the-deployed-workers-question-stays-open.md)
remains open.
