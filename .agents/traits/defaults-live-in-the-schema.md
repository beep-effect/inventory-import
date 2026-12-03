---
name: defaults-live-in-the-schema
subject: "A constant default for a field of schema-described data."
requirement: >-
  The default is declared on the schema field (a decoding or constructor default), not applied by spreading a `*Defaults` object, by `?? constant`, or by a helper that fills in missing fields.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a default that depends on the request, the person or the time.
purpose: "Every reader of the value gets the same default, and the schema shows it."
---
