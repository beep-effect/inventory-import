---
type: Plan
title: "Agent sign-in, plan"
description: The steps and current status of agent sign-in.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/agent-autonomy/BRIEF.md) gives the sketch.
Use one pull request per repository step and record it here. Where a row covers more than one repository, land each
repository's change in its own pull request in the stated order. For a home file that no repository owns, edit in
place with a dated backup, except for the obsolete credential backup slated for deletion.

Benjamin started this goal on 2026-12-04. [Start decision](../../explorations/agent-autonomy/decisions/2026-12-04-the-three-builds-start-now.md).

| # | Repository or location | Step | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory Import and home directory | Add the agent sign-in skill and establish a dedicated local Chrome profile. Record the vault item move before the GitHub exercise. | owner login item | done [notes](history/2026-12-05-step-2-witness.md#row-1-the-owner-login-item) |
| 2 | Inventory Import | Witness GitHub confirm access and Cloudflare login via op-clip. Add the observed flows and handoff rule to the skill. | 1 | done [notes](history/2026-12-05-step-2-witness.md#github-confirm-access-with-the-password) |
| 3 | Inventory Import | Record the throwaway-account spike for agent-desktop confirming the 1Password extension prompt. | 2 | done [notes](history/2026-12-05-step-3-extension-spike.md) |
| 4 | Inventory Import | Record the throwaway-account spike for an agent-owned Chrome virtual authenticator passkey with its key in 1Password. Add a proven route to the skill. | 2 | done [notes](history/2026-12-05-step-4-virtual-authenticator.md) |
