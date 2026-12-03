---
type: Decision
title: "Everything a harness records is kept, and the settings a run was under are fields of the model"
date: 2026-12-03
state: answered
reversal: "Name a list of kept fields and drop the rest at collection."
---

Question: how much of what a harness records is collected: a chosen set of fields, or all of it?

Answer: all of it. "models, effort levels, ultra code, fast mode, tool calls, reasoning, harness, we want all of the data." Benjamin said this unasked ([CAPTURE.md](../CAPTURE.md)).

Rationale: the settings a run was under (the model asked for and the model that answered, the effort level, ultracode, fast mode, the harness and its version, the route through a proxy) are what a comparison between runs is made on, and a field dropped at collection cannot be recovered when a harness later changes its format. It fits [redacted transcripts are shared](2026-12-03-redacted-transcripts-are-shared.md): content and reasoning are kept too. What follows for the design: the raw record of each harness is kept whole after redaction, so a field no schema names yet is still there; the neutral model names the run's settings as fields of their own, not as a bag of attributes; and a setting a harness does not record is "unknown", never a default.

Not settled by this: reasoning that a provider returns only encrypted or summarised is kept as it arrives; whether anything more can be had is a question for the research.
