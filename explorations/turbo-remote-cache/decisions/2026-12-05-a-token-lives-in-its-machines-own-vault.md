---
type: Decision
title: "A machine's write token lives in its own vault where it has one"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Its own vault where it has one"
  - "All in BEEP_SECRETS"
recommended: "Its own vault where it has one"
answer: "Its own vault where it has one"
---

Question: every worker's service account reads the shared vault `BEEP_SECRETS`, which holds the three existing
inventory tokens. dankserver and tbk-worker also each have a vault that only they and DankStation read. Where does
each machine's write token live in 1Password?

Answer: in its own vault where it has one: dankserver's in `dankserver-worker-development`, tbk-worker's in
`tbk-worker-development`. beep-worker reads only `BEEP_SECRETS`, so its token goes there beside DankStation's.
"I chose; the agent recommended the same."

Rationale: dankserver and tbk-worker cannot read each other's token, so revoking one machine is not undone by
another machine holding its token. Rejected: every token in `BEEP_SECRETS`, where each machine reads every
machine's write token. What is left open by it: beep-worker and DankStation's tokens are readable by every
machine that reads `BEEP_SECRETS`, until beep-worker has a vault of its own.

Reverse: move an item to another vault and run the enroll command again with the new reference.
