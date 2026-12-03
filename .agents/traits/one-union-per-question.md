---
name: one-union-per-question
subject: "Branching on the state of a value."
requirement: >-
  State that code branches on is one tagged union for each question, nested where the first answer decides the second, and walked with one exhaustive match for each union. It is not two booleans read together, a joined tag such as `"video-locked"`, or a chain of `a.kind === x && a.status === y`.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a single boolean with one reader. Not a union whose variants need different behaviour: an arm for each is correct.
purpose: "No state the type allows and the program cannot mean, and a new case that fails to compile until it is handled."
---
