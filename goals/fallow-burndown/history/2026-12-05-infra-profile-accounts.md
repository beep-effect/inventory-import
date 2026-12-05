---
type: History
title: Infrastructure profile connections and account checks
description: Compare the profile setup decisions and preview and production account checks using the simulated workstation.
---

# Infrastructure profile connections and account checks

The CLI report on `e08fa50ba` measured `profileAccountChecked` at 34 cyclomatic, 38 cognitive and 34.0 CRAP
with 100% coverage. The provider connection step measured 13 cyclomatic, 15 cognitive and 13.4 CRAP at 87.2%.
The source was unchanged on this batch's base, `8f07761fd`, while the setup suite had gained cases.
[CLI report](https://github.com/beep-effect/inventory-import/actions/runs/47512552596/artifacts/15929558229)

The connection step creates a missing local profile, connects a token-backed preview provider when requested,
and offers login for the remaining providers. Account validation first checks the selected profile, then the
production zone and, for staging or production, the other profile. The existing setup suite supplies a simulated
workstation and exercises account mismatches, missing profiles, failed provider connections and failed comparisons.
The same suite and coverage scope run against the base and changed source.
