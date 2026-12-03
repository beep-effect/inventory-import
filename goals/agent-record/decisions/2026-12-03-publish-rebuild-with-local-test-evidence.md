---
type: Decision
title: Publish the rebuild with its local test results
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Publish with evidence
  - Require full local pass
recommended: Publish with evidence
answer: Publish with evidence
---

I chose to publish step 5 once the catalog test passed with the pull request's 500-case profile. The agent
recommended the same. All three tests in that file passed in 24.96 seconds. On a separate run at 2,000 cases,
the property reached its 180-second timeout and the other two tests passed. All 16 agent-record tests passed.

The pull request will carry these results. Before merging, hosted CI must pass and the merge gate must confirm
the exact head to be merged.
