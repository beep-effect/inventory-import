---
type: Decision
title: "Secrets and emails are Redacted by type; names, rows and typed text stay clear and are guarded at the sinks"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same.

- Question: which kinds of value the goal holds as `effect/Redacted` by type. The census of that day read 157 sites:
  secrets mostly Redacted already (gaps: `Credentials.password` a plain `S.String`, the signing secret and the
  OpenRouter key opened early); emails (`AccountEmail`, 13 source files and about 84 references, with `SignUpEmail`,
  `EmailToFind`, `AuthEmail` and the stack's access emails); person names (`DisplayName`, 49 files, shared with
  organization names); file content and typed text (the whole import).
- Answer: "Secrets and emails (Recommended)". A password, token, key, signing secret and every email is a
  `Redacted` from the schema that decodes it. A name, a file row and what a person typed stay clear, and rules at
  the sinks keep them out of logs and spans.
- Rejected: person names too (every toast, Activity line and refusal sentence names a person by my earlier
  decisions, and the prover's budget on `Actor.name` is tight); secrets only (leaves emails, my own example,
  unprotected by type); everything personal with rows (against the import rules: a reason names the value).
- Where: the goal's ledger and steps; `docs/standards/schema-first.md` SF-2.
- Reverse: a kind is added to or taken from the list, and the goal's ledger is re-read for it.
