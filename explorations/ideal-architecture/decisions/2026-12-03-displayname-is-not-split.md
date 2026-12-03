---
type: Decision
title: "DisplayName is not split into a person's and an organization's name"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same.

- Question: names stay clear
  ([decision](2026-12-03-secrets-and-emails-are-redacted-by-type-names-and-rows-stay-clear.md)); should `DisplayName`
  (49 files, 173 references, one brand for both) still be split?
- Answer: "Leave DisplayName (Recommended)". No span key carries a name and a refusal's log line says its tag, never
  its reason, so the census found no name in a log or span. The goal's ledger records that as the verdict of every
  name site.
- Rejected: two clear brands (a 49-file sweep through Activity, the events and the prover's `Actor` for no leak
  found).
- Reverse: a goal of its own splits the brand.
