---
type: Decision
title: "Who chose, what was offered, what was recommended and what was answered are fields a new decision must carry"
date: 2026-12-03
state: answered
reversal: "Make the four fields optional, or drop them and keep the sentence in the body."
---

Question: do who chose, what was offered, what was recommended and what was answered become frontmatter fields on a decision, so the decisions taken against a recommendation can be listed? Today it is a sentence in about 300 spellings ("I chose; the agent recommended the same"). [A decision is frozen once answered](2026-12-03-a-decision-is-frozen-once-answered.md) left this open.

Answer: fields, required on new decisions. A decision `main` does not hold yet must carry `chose:` (Benjamin, or the orchestrator under delegation), `options:`, `recommended:` and `answer:`; agreement is computed as agree or against. The 489 decisions on `main` today are not backfilled and are listed as unknown. The sentence may stay in the body. "I chose; the agent recommended the same."

Rationale: a list of the decisions taken against a recommendation is only complete if every new decision says both. Old files are left alone because [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) invents no answer or recommendation for them. "New" is read by comparing with `main`, as the freeze does, never by a date. Rejected: optional fields (the list stays incomplete for as long as writers skip them); no fields.

Not settled by this, each asked when step 2 of `decisions-frozen` is built: the exact names and shapes of the fields, and what an open decision carries before it has an answer.
