---
name: absence-is-an-option-in-the-schema
subject: "A field that can be missing, null or undefined, and the code that reads it."
requirement: >-
  The schema decodes the absence to an `Option`, and the code reads it with `Option` functions. Code does not carry `| null` or `| undefined` on a decoded field or test it with `== null`, `??`, `?.` or a truthiness check.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not the encoded side of a schema, and not the place a third-party value first enters and is converted.
purpose: "Absence is handled once, at decode, and cannot be forgotten later."
---
