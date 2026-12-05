---
type: Decision
title: "The loop reads the tables, the outcomes and the redacted transcripts"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#1
options:
  - "Tables, outcomes, redacted transcripts"
  - "Tables and outcomes only"
  - "Everything on R2"
recommended: "Tables, outcomes, redacted transcripts"
answer: "Tables, outcomes, redacted transcripts"
---

I chose what the agent recommended. The loop reads the rebuilt Witness, Claim, Outcome and Link tables, and the
redacted session files of the enrolled repositories. It never reads the raw evidence. It writes only to its own prefix
on R2 and to the pull requests it opens.

Step 2 cuts a failing case from a session, so it needs transcript text: tables alone would leave each replay candidate
an id with nothing to replay. The redacted files are the ones
[already shared](2026-12-03-redacted-transcripts-are-shared.md), with secrets stripped. Raw evidence would add bytes
from before redaction for no gain.
