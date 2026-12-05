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
| 2 | Inventory Import | Witness GitHub confirm access and Cloudflare login via op-clip. Add the observed flows and handoff rule to the skill. | 1; GitHub second factor (Benjamin) | doing [notes](history/2026-12-05-step-2-witness.md) |
| 3 | Inventory Import | Record the throwaway-account spike for agent-desktop confirming the 1Password extension prompt. | 2 | todo |
| 4 | Inventory Import | Record the throwaway-account spike for an agent-owned Chrome virtual authenticator passkey with its key in 1Password. Add a proven route to the skill. | 2 | todo |

## Status, 2026-12-05

Row 1 is done. The GitHub owner login item is in the agent vault `beep-automation-admin`, as `Github krieg.cloud`
(item id `t5edvv4jnolkssxl3ytqac2wym`). The orchestrating agent moved it from `personal` on 2026-12-05, in Benjamin's
signed-in 1Password web tab and at his instruction, with no field revealed or copied. The service account lists it.
Its fields are username, password, a passkey (created 2025-11-29) and notes. It has no one-time-code field.

Row 2 is half done. The agent profile signed into Cloudflare and loaded the dashboard. For GitHub, the password was
accepted and the run stopped at "Two-factor authentication", which asks for the passkey and offers GitHub Mobile, an
authenticator app, SMS or a recovery code. The item holds none of those. Confirm access waits on Benjamin's choice of
how the agent gets a GitHub second factor. The skill now runs the profile on a hidden display, driven over the DevTools
protocol (Benjamin, 2026-12-05), and gives the exact screens where an agent stops and asks. See the
[step 2 notes](history/2026-12-05-step-2-witness.md).
