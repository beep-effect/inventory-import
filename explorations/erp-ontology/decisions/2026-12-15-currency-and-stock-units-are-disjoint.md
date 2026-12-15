---
type: Decision
title: "Currency and stock units are disjoint (decision 62)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Disjoint unit classes — Put Currency and local UnitOfMeasure under gist:UnitOfMeasure and declare them disjoint so USD cannot serve as a stock unit."
  - "Independent currency class — Give Currency no gist parent and document an exception to the parent rule."
  - "Currency codes only — Represent currencies in an ISO 4217 code scheme without a Currency class."
recommended: "Disjoint unit classes — Put Currency and local UnitOfMeasure under gist:UnitOfMeasure and declare them disjoint so USD cannot serve as a stock unit."
answer: "Disjoint unit classes — Put Currency and local UnitOfMeasure under gist:UnitOfMeasure and declare them disjoint so USD cannot serve as a stock unit."
decides: goals/catalog-and-shacl
---

# Currency and stock units are disjoint (decision 62)

## Question

(Decision 62) The crate costs USD 4.58 per BX. How should the ontology distinguish the monetary unit USD from the quantity unit BX?

## Answer

Benjamin chose the recommended option. Give Currency and the local UnitOfMeasure the common parent gist:UnitOfMeasure. Declare the two local classes disjoint. USD is an instance of Currency.

## Rationale

The crate’s USD 4.58 per BX uses USD for the money amount and BX for the quantity denominator. [Decision 88](2026-12-15-both-catalog-costs-bind-to-usd.md) fixes the currency and [decision 61](2026-12-15-catalog-unit-codes-name-typed-units.md) gives BX a unit type. The common parent preserves their unit semantics. Disjointness makes classifying USD as a stock unit inconsistent. A code scheme alone supplies no such class constraint.

## How to reverse

Specify a replacement currency model and prove that using USD as a stock unit still fails while a price in USD per BX passes.
