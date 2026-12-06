---
type: Plan
title: "Blind secret capture, plan"
description: The steps and current status of blind secret capture.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/agent-autonomy/BRIEF.md) gives the sketch.
Use one pull request per repository step and record it here. Where a row covers more than one repository, land each
repository's change in its own pull request in the stated order. For a home file that no repository owns, edit in
place with a dated backup, except for the obsolete credential backup slated for deletion.

Benjamin started this goal on 2026-12-04. [Start decision](../../explorations/agent-autonomy/decisions/2026-12-04-the-three-builds-start-now.md).

| # | Repository or location | Step | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory Import | Ship the first slice as a CLI command that mints from one provider, writes via stdin and reports the four receipt fields with canary tests. | write route | done [history](history/2026-12-04-step-1-mint-and-receipt.md) |
| 2 | Inventory Import | Add 1Password-native generation and test the same receipt contract. | 1 | done [history](history/2026-12-05-step-2-native-generation.md) |
| 3 | Inventory Import | Add authorized Chrome one-time display capture with blur first. Exercise synthetic values in the agent profile. | 1 and agent sign-in | done [history](history/2026-12-05-step-3-page-capture.md) |
| 4 | Inventory Import | Add local QR seed decoding and the clipboard fallback with Klipper cleanup. Check planted data stays out of output. | 1 | done [history](history/2026-12-05-step-4-workstation-witness.md) |
| 5 | Inventory Import and home harness configuration | Add the tool-output redaction hook, enable it for the supported harness and check canaries against all supported output paths. | 2, 3, 4 | doing [history](history/2026-12-05-step-5-redaction-hook.md) |
