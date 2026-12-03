---
type: Decision
title: "Always Use HTTPS and production's model key wait for the release"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave them for the release"
  - "Write me the exact steps now"
recommended: "Leave them for the release"
answer: "Leave them for the release"
---

**Question:** two steps only I can take are open before any release to production: Always Use HTTPS is off on
Cloudflare, and production has no model key. Should anything be done about them now?

**Answer:** no; they wait for the release. I chose; the agent recommended the same (by dialog, 2026-12-03).

- Both stay mine, listed in `goals/infra/PLAN.md`, and are done when I ask for the release
  ([when I say](2026-12-03-the-next-release-is-cut-when-i-say.md)).
- No agent changes a Cloudflare setting, sets the key, or writes steps or a script for either until I ask.
