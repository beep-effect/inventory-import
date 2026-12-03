---
type: Decision
title: "Regenerate generated pages from the merged tree"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options: ["Driver regenerates", "Gate names it", "Leave it"]
recommended: "Driver regenerates"
answer: "Driver regenerates"
---

I chose “Driver regenerates”. The agent recommended the same. A branch that merges a change to command help should
carry the current commands page in the merge commit. Pull request 903 lost a CI round to a stale page.
