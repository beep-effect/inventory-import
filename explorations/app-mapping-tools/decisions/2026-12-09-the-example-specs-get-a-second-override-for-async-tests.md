---
type: Decision
title: "The example specs get a second override for async tests"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Second override"
  - "Rewrite specs without async"
  - "Exempt the specs folder"
recommended: "Second override"
answer: "Second override"
decides: goals/app-mapping-tools#23
---

# The example specs get a second override for async tests

I chose; the agent recommended the same.

## Question

The example Playwright specs under `packages/tooling/tool/app-map/targets/specs/` write `async` tests, as Playwright
Test does. Effect's `asyncFunction` diagnostic refuses them, so the `deprecated` and `configs` laws fail on them. The
earlier decision, [the guarded Playwright test is a fixture kind with one override](2026-12-09-the-guarded-playwright-test-is-a-fixture-kind-with-one-override.md),
allowed exactly one override. How do the specs pass?

## Answer

A second override turns `asyncFunction` off for `packages/tooling/tool/app-map/targets/specs/**` alone. The check of
the overrides accepts exactly these two entries and refuses any other, and its test says so. The specs keep Playwright
Test's own language; the spec check still holds them to the guarded fixture.
