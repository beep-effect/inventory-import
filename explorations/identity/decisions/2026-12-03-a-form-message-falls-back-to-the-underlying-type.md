---
type: Decision
title: "a form field's wrong-type message falls back to the underlying type, never the schema's identifier"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "The underlying type"
  - "One plain sentence"
  - "Each field's own words"
  - "Leave it, drop the test"
recommended: "The underlying type"
answer: "The underlying type"
---

Raised by step 2 of [goals/identity](../../../goals/identity/SPEC.md). Its acceptance asks for a test in the form
package that no form message carries an identifier. The test was written and failed on the code as it was: a text
field whose schema has a name, sent the number 42, put `Expected @beep/inventory/form/test/Form/SupplierCode` on the
field, where an unnamed text field says `Expected string`. The leak is older than the new composer; the new one
would only change the identifier's spelling. No real form was found where a wrong type reaches a named field, and
the message was not seen on a screen. He was asked by dialog, with the recommended option first, and chose it.

- Question: what does a field say when its named schema gets a value of the wrong type and writes no message of
  its own?
- Answer: "The underlying type (Recommended)". The form's message falls back to what an unnamed field says today,
  here `Expected string`. A message a schema writes itself is kept as it is.
- Rationale: the smallest change that keeps an identifier off a screen: no new wording, and named and unnamed
  fields read alike. Rejected: "One plain sentence" (it also changes what unnamed fields say, and the sentence is
  his to choose), "Each field's own words" (the best words for the person, but every form's owner writes them and
  a check has to hold it: more than this step) and "Leave it, drop the test" (the acceptance line would stay open).
- Reverse: take the fallback out of the form's issue formatter; the test then fails again and goes with it.
- Lands with: step 2 of [goals/identity](../../../goals/identity/PLAN.md).
