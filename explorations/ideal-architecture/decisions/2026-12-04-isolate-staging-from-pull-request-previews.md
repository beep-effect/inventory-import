---
type: Decision
title: Isolate staging from pull request previews
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options: ["Isolate staging", "Keep the accepted boundary"]
recommended: "Isolate staging"
answer: "Isolate staging"
decides: goals/security-audit#2
---

I chose a separate Cloudflare account and credential for staging. The agent recommended the same. Verify that the preview credential cannot reach staging. Someone invited to staging can have a real account there.

This replaces my answer “Keep sharing, say so” to question 2 of the November 22 review in [releases and deploys](../DECISIONS.md#2026-11-22--releases-and-deploys-trunk-release-branches-tags).
