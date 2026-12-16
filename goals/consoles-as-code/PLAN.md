---
type: Plan
title: "Consoles as code, plan"
description: The steps and current status of consoles as code.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/agent-autonomy/BRIEF.md) gives the sketch.
Use one pull request per repository step and record it here. Where a row covers more than one repository, land each
repository's change in its own pull request in the stated order. For a home file that no repository owns, edit in
place with a dated backup, except for the obsolete credential backup slated for deletion.

Benjamin started this goal on 2026-12-04. [Start decision](../../explorations/agent-autonomy/decisions/2026-12-04-the-three-builds-start-now.md).

| # | Repository or location | Step | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory Import | Register and install the private organization GitHub App and store its key blind. Prove one-hour installation mint and scoped access. | agent sign-in and blind secret capture | done [history](history/2026-12-05-step-1-github-app.md) |
| 2 | Inventory Import | Bootstrap Cloudflare's token-minting credential and prove scoped, expiring tokens with readback. | 1 | done [history](history/2026-12-05-step-2-cloudflare-minter.md) |
| 3 | Inventory Import | Move GitHub environments, repo and queue rulesets, branch settings and cache configuration to code. Run the cache probes. | 1 | done [history](history/2026-12-15-github.md) |
| 4 | Inventory Import | Move preview Access, signup allowlist and HTTPS redirect to Alchemy where supported. Verify the preview and staging acceptance paths, rotation and the dedicated stage. | 2 | done [history](history/2026-12-15-preview.md) |
| 5 | Inventory Import | Close the doc-site deploy and hosted Alchemy move holds as their dependencies are ready. Record proofs and remaining conditional holds against report 02. | 3, 4 | done [history](history/2026-12-15-report-02.md) |

## Closing note

The GitHub and Cloudflare settings now have repeatable setup and readback paths. The staging app and
documentation site deployed separately. A passing docs build alone left the site returning 404, so we
checked the revision in the deployment log and followed the published index to a served module.
The [report 02 ledger](history/2026-12-15-report-02.md#hosted-alchemy-moves) records the vendor access
and stage data each remaining integration needs.
