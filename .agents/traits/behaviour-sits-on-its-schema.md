---
name: behaviour-sits-on-its-schema
subject: "A pure function whose one subject is a value of a schema defined in this repository: a decoder, a guard, a derived value."
requirement: >-
  It is a static on that schema's const or class (`Picture.largest(picture)`), not a free function (`largestOf(picture)`), when it needs only what the schema's file already imports. A free function breaks this wherever it lives: in a business-logic file, or exported beside the schema in the schema's own file.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a function of two or more schema subjects, one that would add an import to the schema's file, or one that runs an effect or needs a service. Not a name that only re-exports the static (`export const largest = Picture.largest`).
purpose: "Behaviour is found where the data is defined, and the helper wall at the top of a module goes."
---
