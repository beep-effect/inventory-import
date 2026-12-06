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
| 3 | Inventory Import | Move GitHub environments, repo and queue rulesets, branch settings and cache configuration to code. Run the cache probes. | 1 | doing [history](history/2026-12-05-step-3-github-settings.md) |
| 4 | Inventory Import | Move preview Access, signup allowlist and HTTPS redirect to Alchemy where supported. Verify the preview and staging acceptance paths, rotation and the dedicated stage. | 2 | doing [history](history/2026-12-05-step-4-preview-access.md) |
| 5 | Inventory Import | Close the doc-site deploy and hosted Alchemy move holds as their dependencies are ready. Record proofs and remaining conditional holds against report 02. | 3, 4 | todo |

## Account changes

Each is detailed in the step's history note.

| Date | Step | Account | Change |
| --- | --- | --- | --- |
| 2026-12-05 | 1 | GitHub `beep-effect` | Registered the private App `beep-agents` (ID 6078965) and installed it on `inventory-import` only (installation 189532413). |
| 2026-12-05 | 1 | 1Password `BEEP_SECRETS` | `beep-agents GitHub App` holds the key and secrets; two witness token items, the first empty (see the note), the second revoked. |
| 2026-12-05 | 2 | Cloudflare user `elpresidank@pm.me` | Created the user token `beep-agents token minter` ("Create additional tokens", expires 2027-12-06); minted and revoked one 15-minute Access token. |
| 2026-12-05 | 2 | Cloudflare preview account `29979135…` | Created and deleted one reusable Access policy as the allowed-edit witness. |
| 2026-12-05 | 2 | 1Password `BEEP_SECRETS` | `Cloudflare token minter (beep-agents)` holds the minter; one revoked witness token item. |
| 2026-12-05 | 3 | 1Password `BEEP_SECRETS` | One read-only installation token item for the settings readback. No setting changed. |
| 2026-12-05 | 4 | Cloudflare user `elpresidank@pm.me`; 1Password `BEEP_SECRETS` | Minted and revoked one 20-minute read-only preview token, stored as an item. No setting changed. |
