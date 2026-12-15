---
type: Decision
title: "Shared numeric values use decimal (decision 50)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Decimal for shared values, double for standalone floats — Write counts as digits and shared measurements as shortest round-trip decimals without exponents, matching SHACL datatype to the property."
  - "Decimal for all non-integers — Use xsd:decimal even on standalone floating fields, treating rendered digits as exact."
  - "Require explicit field types — Defer numeric projection until each record schema declares an explicit RDF datatype."
recommended: "Decimal for shared values, double for standalone floats — Write counts as digits and shared measurements as shortest round-trip decimals without exponents, matching SHACL datatype to the property."
answer: "Decimal for shared values, double for standalone floats — Write counts as digits and shared measurements as shortest round-trip decimals without exponents, matching SHACL datatype to the property."
decides: goals/catalog-and-shacl
---

# Shared numeric values use decimal (decision 50)

## Question

(Decision 50) The crate has 3911 boxes and dimensions of 97.4, 6.9, and 4.4 cm. Which RDF datatypes should represent integer counts and floating measurements on a shared numericValue property?

## Answer

Benjamin chose the recommended option. Use xsd:decimal for numericValue when it carries counts and floating measurements. Write integers as digits and expand the shortest round-trip decimal for a measurement without exponent notation. Use xsd:double for standalone floating fields. Match each SHACL datatype to its property.

## Rationale

The crate’s 3911 BX and its 97.4, 6.9 and 4.4 cm measurements share one property range. The shortest decimal preserves the round trip without claiming to reproduce the exact binary fraction. Applying decimal everywhere loses the standalone float distinction. Waiting for field annotations would defer the shared quantity checks. [Decision 59](2026-12-15-catalog-money-uses-scale-four.md) separately governs exact money.

## How to reverse

Revise the property range, lexical conversion and shapes together. Verify integer, fractional and exponent-form inputs against the new rule.
