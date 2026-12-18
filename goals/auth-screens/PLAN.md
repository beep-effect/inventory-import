---
type: Plan
title: Plan for the auth screens
description: Four pull requests, each releasable alone - the driver and sign-in card, the settings page, mail on D1 previews, and the organization's screens.
---

# Plan for the auth screens

The [specification](SPEC.md) holds the acceptance checks; the
[brief's Map](../../explorations/auth-screens/BRIEF.md#map) names the files of each step.

| # | Step | Status |
| --- | --- | --- |
| 0 | The exploration's pull request: research, decisions, brief, this goal, and the kit's dialog centring fix, seen on screen. | done |
| 1 | Pull request 1: driver outcomes, stage flags, the fresh sign-in prompt, and the sign-in card with its machines, second-factor step, code steps and the ten details. | done |
| 2 | Pull request 2: the settings page with Profile, Security, Sessions and Apps; the QR rule over `uqr`; new recovery codes; the account-switch notice fault diagnosed and fixed first. | done |
| 2a | Stage flags move from pull request 1 to pull request 2, where the settings page reads them. | done |
| 3 | Pull request 3: emailed codes on D1 previews with production's switch off, and one mail per purpose. | done |
| 4 | Pull request 4: the organization page with rename and SSO, People's views, the device and consent frame, and the operator banner. | done |
| 4a | Finish acceptance item 1 in pull request 4 by moving every remaining browser call through the driver. | done |
| 5 | Close: check every acceptance item against `main`, record what was seen in `history/`, and set the goal done. | done [Closing note](history/2026-12-17-acceptance.md#closing-note) |

## Blockers

Step 3 needs a mail sender's key on preview stages; an operator stores it, since this guest's 1Password route is
read only.
