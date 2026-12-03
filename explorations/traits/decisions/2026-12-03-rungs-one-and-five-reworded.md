---
type: Decision
title: "The reworded rung 1 and rung 5 traits are approved"
date: 2026-12-03
state: answered
reversal: "Return either trait to its first approved wording and rerun the 24 files."
---

Question: whether the two reworded traits are approved: `behaviour-sits-on-its-schema` (a free function breaks it wherever it lives, the schema's own file included; a name that only re-exports the static does not) and `schema-carries-the-invariant` (a rule about a decoded value's own fields that code tests again after decoding, with exceptions for classifying a raw value at entry and for a rule only described, and the `editProblem` example in its body).

Answer: both approved as shown to him on 2026-12-03. With them and rung 2 removed, `perplexity/pplx-decider-v1.2` gave 32 findings on the 24 files, 30 true, 1 wrong and 1 arguable, the same on both runs, and found 9 of the 10 known files. Five traits go into the brief. "I chose; the agent recommended the same."

Rationale: the rewordings follow his answers on rungs 1 and 5. Rejected: rewording again. This supersedes the wording of those two in `2026-12-03-six-trial-traits-approved.md`.
