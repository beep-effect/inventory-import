---
type: Decision
title: "The add-person sentence names the email, as a listed opening of a Redacted in a template"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for steps 3 and 6 of the goal
[`redacted-audit`](../../../goals/redacted-audit/PLAN.md). I chose; the agent recommended the same.

- Question: the add-person refusal "Nobody has signed up with dana@example.test yet." opens the email inside a
  template once the email is a `Redacted`. Step 6 brings a law refusing `Redacted.value` in a template, so the
  sentence is its first exception, which is mine to give.
- Answer: "Keep the email, record exception (Recommended)". The person keeps seeing which email was looked up. Step
  6's law lists this one opening by name (`noAccount`), with its reason. The sentence goes to the screen as a plain
  sentence by design; the failure that carries it is returned as data and never logged whole.
- Rejected: "Nobody has signed up with that email yet." (no exception, but the person no longer sees which email the
  app looked up).
- Bound: this allows the one opening in `noAccount`.
- Reverse: the sentence drops the email and the law loses the exception.
