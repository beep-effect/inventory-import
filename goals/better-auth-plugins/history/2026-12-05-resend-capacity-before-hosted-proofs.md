---
type: History
title: "Resend capacity before the hosted plugin proofs"
description: "Read-only domain and account observations before provisioning the integration stage."
---

# Resend capacity before the hosted plugin proofs

On 2026-12-05 at 11:01 UTC, the operator used the repository’s Distilled Resend client and the existing operator credential to list domains, match the configured sender domain, and read that domain and account usage. Resend reported the domain as verified with sending and receiving enabled.

| Account-wide window | Used | Limit | Remaining |
| --- | ---: | ---: | ---: |
| Daily | 10 | 100 | 90 |
| Monthly | 10 | 3,000 | 2,990 |

These reads issued no credentials, sent no email, and allocated no resources. The counters include prior activity. Read them again immediately before and after a delivery to measure the change during that proof.
