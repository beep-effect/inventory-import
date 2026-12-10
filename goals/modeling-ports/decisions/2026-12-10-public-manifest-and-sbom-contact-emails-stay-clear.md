---
type: Decision
title: "Public manifest and SBOM contact emails stay clear"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Add published manifest and SBOM contact email fields to secretFieldsSpec.exceptions"
  - "Wrap manifest and SBOM contact email fields in S.RedactedFromValue"
recommended: "Add published manifest and SBOM contact email fields to secretFieldsSpec.exceptions"
answer: "Add published manifest and SBOM contact email fields to secretFieldsSpec.exceptions"
---

# Public manifest and SBOM contact emails stay clear

## Question

How should `schema-types:check` (SF-2) treat the public `email` metadata fields in `@beep/package-json` (`PersonFields` and `Person` in `Person.schema.ts`) and `@beep/sbom` (`SbomDocument.ts`)?

## Answer

Add the public `package.json` and SBOM contact `email` fields to `secretFieldsSpec.exceptions` in `ShapeRules.check.ts`, naming each file and place count with the reason that these fields carry published package or SBOM contact metadata rather than private credentials or account emails.

This covers the two `email` fields in `packages/foundation/modeling/package-json/src/Person.schema.ts` now and the one `email` field in `packages/foundation/modeling/sbom/src/SbomDocument.ts` when `@beep/sbom` opens, keeping the strings clear so the upstream API and tests stay intact.

- Lands with [modeling-ports](../SPEC.md).
