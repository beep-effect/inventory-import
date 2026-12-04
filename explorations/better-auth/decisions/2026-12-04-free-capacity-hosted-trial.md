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
---

# Use existing free capacity for the hosted trial

Benjamin will operate the deployment and redeem the code in a controlled inbox. The trial may use the inventory-preview Cloudflare account and an existing Neon account at zero incremental spend. Remove the trial resources after collecting evidence. Before deployment the operator must identify the preview zone, Neon account and destination mailbox and verify the existing entitlements cover the trial.

Benjamin then selected “Operator supplies inputs” over “Give references now”. He will enter the preview zone, Neon organization and verified destination privately during deployment. The receipt can record the hostname, account match and inbox result. Sending to a verified destination is free under Cloudflare’s published terms. [Cloudflare Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/)
