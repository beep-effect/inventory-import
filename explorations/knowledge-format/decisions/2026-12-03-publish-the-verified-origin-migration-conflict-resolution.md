---
type: Decision
title: Publish the verified origin migration conflict resolution
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Push after focused verification
  - Wait for the full changed check
recommended: Push after focused verification
answer: Push after focused verification
reversal: Require the full changed check before a later update is pushed.
---

Pull request 940 needed its origin migration reconciled with the term schema and broader links on main. I chose to publish the conflict resolution after its focused checks so hosted CI could start while the full local changed check runs. The full changed check and the exact-head merge gate still apply.
