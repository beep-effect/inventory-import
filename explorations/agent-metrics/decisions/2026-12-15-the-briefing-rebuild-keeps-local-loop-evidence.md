---
type: Decision
title: "The briefing rebuild keeps local evidence for the weekly loop"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#3
options:
  - "Atomically persist enrolled local Witness tables and redacted segments from the existing briefing rebuild, keeping the existing weekly timer."
  - "Add a separate preparatory job before the weekly `agent-loop` timer to materialize enrolled Witness tables and redacted segments (extra reads and scheduling)."
  - "Hold `agent-loop` Step 3 until the briefing rebuild failures are repaired separately (land PR #1845 as readback only)."
recommended: "Atomically persist enrolled local Witness tables and redacted segments from the existing briefing rebuild, keeping the existing weekly timer."
answer: "Atomically persist enrolled local Witness tables and redacted segments from the existing briefing rebuild, keeping the existing weekly timer."
---

I chose to have the existing briefing rebuild on dankserver publish the enrolled Witness tables and redacted
segments together as one local generation. The weekly timer stays in place. If a rebuild fails, the loop
continues to see the previous complete generation, if one exists.

The [weekly loop](2026-12-04-the-loop-runs-on-the-rebuild-machine.md) needs those files after the rebuild's
temporary directory goes away. Keeping them together avoids a second scheduled job and another read of the record.
The [read limits](2026-12-04-the-loop-reads-tables-outcomes-and-redacted-transcripts.md) still apply.
The loop has no access to raw evidence or the rebuild credential.
