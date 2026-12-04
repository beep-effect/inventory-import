---
name: match-with-the-owning-union
subject: "Dispatch across the variants of an existing tagged union."
requirement: >-
  Use the union's own `.match` or `$match` when its variants are the dispatch key.
  Use `.matchOrElse` or `$matchOrElse` when unmatched variants deliberately share a fallback.
applicability: >-
  Repo-owned TypeScript source. Applies when the file shows that the existing schema or Data union
  provides the matcher. External values without an owning matcher and branching on additional
  predicates can use `effect/Match`.
purpose: "Keep the case list tied to its type so adding a variant exposes missing handling where exhaustiveness matters."
---

For a schema union `Outcome` with cases `Ready` and `Held`, a generic
`Match.valueTags(outcome, { Ready: showItem, Held: showReason })` bypasses the match API the schema provides.
Use `Outcome.match(outcome, { Ready: showItem, Held: showReason })`.
