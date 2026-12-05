---
type: History
title: Cloudflare account selection in infrastructure setup
description: Measure login, production zone discovery and the choice of accounts for a preview or production.
---

# Cloudflare account selection

At `e08fa50ba` the full CLI suite measured `cloudflare` at 35 cyclomatic, 32 cognitive and
35.2 CRAP, with 95% coverage. The focused comparison uses the same simulated workstation suite at
the test-only revision `f693e072e` and the refactored revision. The test runs supply their own
coverage maps for the infrastructure setup module.
[Original CLI measurement](https://github.com/beep-effect/inventory-import/actions/runs/47512552596/artifacts/15929558229)

Token-backed previews can inspect the production zone through an existing login. Runs that need an
account from the CLI still establish a login, require an account for the production zone when
requested, choose accounts and confirm the pair. The suite covers a missing zone owner, a single
account for both roles, swapped flags, the automatically suggested pair and explicitly named accounts.
The two refusal cases check the message and that setup stops before starting Alchemy.
