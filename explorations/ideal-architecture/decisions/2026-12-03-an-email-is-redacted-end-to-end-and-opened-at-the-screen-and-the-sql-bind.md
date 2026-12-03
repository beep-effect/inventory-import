---
type: Decision
title: "An email is Redacted end to end, opened only at the screen, the SQL bind and the sentence that names it"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same.

- Question: where an email is Redacted and where it is opened. The contract sends emails to the browser
  (`SessionState`, `Person`, `TestAccount`, `AddPerson`), People and the account menu show them, and `PeopleStore`
  binds one as an SQL parameter.
- Answer: "Redacted end to end (Recommended)". The schema is `S.RedactedFromValue` over the checked, branded text,
  so the decoded side is a `Redacted` in the contract, the domain, the host and the browser, and the encoded side
  stays a string: the wire, the D1 columns and the OpenAPI document do not change. `Redacted.value` is called only
  where a screen shows it, where SQL binds it and where a sentence for the person names it.
- Rejected: Redacted on the server only (two types for one thing, and the browser's logs and telemetry still print
  it); a clear brand with a law over the sinks (a sink the law misses leaks silently); clear values with Redacted
  fields in errors and records only (the same value redacted in some shapes and clear in others).
- Watch: `deepStrictEqual`, `assertSome` and `toEqual` pass on any two `Redacted` values, so a test compares with
  `Equal.equals` or the opened values; equality is strict on the inner text, so the text is normalized before it
  is wrapped ([census](../../../goals/redacted-audit/census/effect-api.md), Traps).
- Reverse: the schemas return to the branded text and the openings are removed.
