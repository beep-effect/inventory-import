---
type: Decision
title: "The agent record's Worker keeps running as it is"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave it running"
  - "Take it down too"
recommended: "Leave it running"
answer: "Leave it running"
---

# The agent record's Worker keeps running as it is

**Question.** The agent record's Worker is still live in the production account, with its bucket. It belongs to this
repository but not to the app. Should it come down with the rest?

**Answer.** I chose to leave it running. The agent recommended the same. It keeps the version it has: the pause covers
it too, so nobody deploys a new one until [deployments resume](2026-12-24-no-deployments-until-further-notice.md).

**Reversal.** A new decision of mine that takes it down. `alchemy destroy` on its stack still runs.
