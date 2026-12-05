---
type: Decision
title: "Use existing free capacity for the hosted trial"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Existing free capacity"
  - "Set different terms"
  - "Defer hosted trial"
recommended: "Existing free capacity"
answer: "Existing free capacity"
decides: goals/auth-provider-foundations#6
superseded_by:
  - "explorations/better-auth/decisions/2026-12-04-allow-metered-access-trial#zero incremental spend for the access trial"
  - "explorations/better-auth/decisions/2026-12-04-allow-metered-inbox-trial#zero incremental spend for the hosted inbox trial"
---

# Use existing free capacity for the hosted trial

Benjamin will operate the deployment and redeem the code in a controlled inbox. The trial may use the inventory-preview Cloudflare account and an existing Neon account at zero incremental spend. Remove the trial resources after collecting evidence. Before deployment the operator must identify the preview zone, Neon account and destination mailbox and verify the existing entitlements cover the trial.

Benjamin then selected “Operator supplies inputs” over “Give references now”. He will enter the preview zone, Neon organization and verified destination privately during deployment. The receipt can record the hostname, account match and inbox result. Sending to a verified destination is free under Cloudflare’s published terms. [Cloudflare Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/)

Benjamin chose “Decide after trial” for broader authentication adoption. He will decide after seeing both Workers refuse Prairie access, Northline’s independent session continue working, a controlled inbox receive a code redeemed through the browser, and the teardown readback. The draft PR stays outside the merge queue until that decision. The verified-only email decision has its own [hosted regression condition](../../../decisions/2026-12-04-email-codes-serve-verified-accounts-only.md).
