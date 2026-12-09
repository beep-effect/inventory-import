---
type: Decision
title: "toml-test's common-17 fixture has its Windows path respelled"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Respell the path"
  - "Exempt fixtures from the law"
  - "Drop that one case"
recommended: "Respell the path"
answer: "Respell the path"
decides: goals/modeling-ports
---

# toml-test's common-17 fixture has its Windows path respelled

## Question

toml-test's `valid/spec-1.1.0/common-17.toml` and its expected `.json`, ported byte for byte into toml's
`test/fixtures/`, hold a Windows path into the `Users` folder of drive `C:`, an account
named `nodejs`. The private-paths law refuses a path into a person's home folder
anywhere git would commit it. Is the path respelled, are the fixtures exempted from the law, or is the case dropped?

## Answer

"Respell the path". The fixture and its expected `.json` respell that path as `C:\Tools\nodejs\templates`, a neutral Windows path with no `Users` or
home folder, so the private-paths law passes; what the case tests (backslashes in a literal string) is
unchanged. That one fixture no longer matches upstream byte for byte.

- Rejected: "Exempt fixtures from the law", a new exception that would reach every ported fixture; "Drop that one
  case", which loses a conformance case of the spec.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: restore upstream's bytes and except the fixture from the private-paths law.
