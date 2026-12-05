---
type: History
title: "Measure Resend usage for an inbox proof"
description: "The operator command for checking the trial domain and recording both account usage windows."
---

# Measure Resend usage for an inbox proof

The operator supplies the existing domain ID in `AUTH_INTEGRATION_RESEND_DOMAIN_ID`, the sender in `AUTH_INTEGRATION_RESEND_FROM` and the controlled recipient in `AUTH_INTEGRATION_MAILBOX`. The identity used to read the domain and account usage comes from `AUTH_INTEGRATION_RESEND_OPERATOR_KEY`. Keep it in the operator environment. The website uses its own domain-scoped sending key. [Foundation inbox receipt](../../auth-provider-foundations/history/2026-12-05-inbox-trial-receipt.md)

Before sending, run `bun run beep app auth trial-inbox --messages 2`, replacing two with the number of deliveries planned for the proof. The command reads the domain by ID and checks both addresses, verified status and the sending and receiving capabilities. A message sent to the controlled Resend inbox consumes one send and one receive. The check requires room for both in the daily and monthly counters. Capacity is observed at the time of the check. [Resend domain readback](https://resend.com/docs/api-reference/domains/get-domain)

After the journey, run `bun run beep app auth trial-inbox` and retain both outputs with the delivery observations. Compare counters within the same reset window. The account totals include any other activity during that period. When a boundary resets or unrelated activity is present, use the observed trial messages for the trial count and record the limitation on the account delta.
