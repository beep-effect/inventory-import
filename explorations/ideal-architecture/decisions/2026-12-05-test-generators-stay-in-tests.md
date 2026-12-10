---
type: Decision
title: Test-only generators stay in tests
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Keep test generators local
  - Own generators on schemas
recommended: Keep test generators local
answer: Keep test generators local
decides: goals/schema-owned-operations
---

Tests may derive a generator with `Arbitrary.schema(Owner)`. A production schema exposes the operations used to work with its data. Test data generation alone requires no generator import on the production path.
