---
type: Decision
title: GitHub native auto-merge is disabled
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Disable for repository
  - Keep current setting
recommended: Disable for repository
answer: Disable for repository
---

I chose to disable GitHub's native auto-merge for inventory-import. The agent recommended the same.

Native auto-merge had been enabled repeatedly on individual pull requests. Clearing it individually left another session free to enable it again. Disabling it on the repository keeps merges on the [exact-head repository gate](2026-11-30-pull-requests-merge-through-a-check-at-merge.md).

The GitHub repository API returned `allow_auto_merge: false` after the change. Restoring native auto-merge requires a new decision and a repository setting change.
