---
type: Decision
title: "`decides:` names a goal, a step or a packet, and a product decision may leave it out"
date: 2026-12-03
state: answered
reversal: "Require `decides:` on a new product decision, or let it name a package once code has identifiers."
---

Question: step 8 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) adds `decides:` to a decision that reaches outside its own folder, chiefly the 83 product decisions of the root `decisions/`, of which about 34 name no goal: they decide the app's behaviour ([report 06](../research/06-the-adhd-run.md), idea 3). What may `decides:` name, and must a product decision have one?

Answer: `decides:` may name a goal (`goals/forms`), one step of it (`goals/forms#7`) or an exploration, each checked to exist. A product decision may leave it out. No existing file gains one by guess: step 8 prints how many product decisions link a goal, and whether those are backfilled is asked then. "I chose; the agent recommended the same."

Rationale: many product decisions decide the app and no goal, so a required field would make them point at a goal that merely prompted the question. A package as a target needs an identifier for code, which [an identifier is a kind and a slug](2026-12-03-a-documents-identifier-is-its-kind-and-slug.md) left for later with the citations in code. Rejected: packages as targets now; `decides:` required on every new product decision.

Not settled by this, Benjamin's when step 8 prints the count: whether the existing product decisions that link a goal are given `decides:` by a command.
