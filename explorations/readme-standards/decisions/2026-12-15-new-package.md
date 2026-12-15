---
type: Decision
title: "Require a description and show a working smoke test"
date: 2026-12-15
state: answered
supersedes:
  - "explorations/ideal-architecture/decisions/2026-11-29-create-package-round-one#Only the exclusion of README.md from the generated shell"
chose: benjamin
asked: dialog
options:
  - "Require --description and generate a working starting point"
  - "Keep --description optional"
  - "Require authored text at creation"
recommended: "Require --description and generate a working starting point"
answer: "Require --description and generate a working starting point"
---

# Require a description and show a working smoke test

## Question

What should create-package write before the package has a public API?

## Answer

Require --description and generate a working starting point. I chose what the agent recommended.

## Rationale

Use --description for the lead. State that no public API exists and show the actual smoke test. Require a Use example when a public entry appears. A generated family description cannot explain purpose. Requiring the full narrative up front makes authors predict an API.

## How to reverse it

Revisit the CLI arguments, examples and migration checks in a superseding decision.
