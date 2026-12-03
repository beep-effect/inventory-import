---
type: Decision
title: "Whole sessions are shared with the team after secrets are stripped on the machine"
date: 2026-12-03
state: answered
reversal: "Stop uploading content and keep only the metadata rows; delete the content objects from the shared store."
---

Question: what may leave a teammate's machine for the shared store: full session content (prompts, tool output, code) or only metadata? beep-effect chose metadata only ("privacy by unrepresentability": no field can hold content), collected no outcome data, and none of its improvement loops reached an experiment. Replaying a session as an eval and tuning a skill both need content.

Answer: redacted transcripts. A whole session is shared after secrets are stripped on the machine that made it. "I chose; the agent recommended the same."

Rationale: the three things asked for (an MCP server agents query, an out-of-band agent, a harness that improves from evidence) each read what the agent did, not only how long it took. The cost is a redaction step that has to be trusted, and that a teammate's prompts become readable by the team. Rejected: metadata only (improvement limited to what numbers show); metadata always with content pulled from its owner's machine on request (private by default, but an unattended agent cannot read content).

Not settled by this: what the redaction removes and how it is proven, who on the team may read content, and how long content is kept.
