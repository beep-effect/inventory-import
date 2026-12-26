---
type: Decision
title: "A session whose source is gone is held back and counted"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Hold it back and count it"
  - "Hold back only visible carry-overs"
  - "Capture it"
recommended: "Hold it back and count it"
answer: "Hold it back and count it"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/PrivateSessions.task.ts
---

# A session whose source is gone is held back and counted

**Question.** When a session carries on from an earlier one whose transcript is gone from this computer, may it be
captured into the agent record?

**Answer.** Hold it back and count it.

**Rationale.** Such a session begins with a summary or with copied words of the earlier one. Nobody can tell whether the
earlier one ran under my private launcher.

**What follows.**

- A session waits when it names a source of which this computer holds no transcript, when its link to the source gives no
  id, and when a session further back in the chain has such a gap.
- Each capture says how many sessions wait for this reason, apart from the private ones. The count of owners holds them
  back in the same way.
- The transcripts stay where they are. If the missing one turns up, the next capture decides again.
- Ordinary sessions whose earlier half was cleaned up are missing from the record too. Nobody has counted how many there
  are. If there are many, I can loosen the rule for the transcripts that are still on disk.
