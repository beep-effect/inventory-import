---
type: Decision
title: "Playwright's configs and the example specs stay outside the promises law"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep them left out"
  - "Generate the config at run"
  - "Undo it, keep the law red"
recommended: "Keep them left out"
answer: "Keep them left out"
decides: goals/app-mapping-tools#23
---

# Playwright's configs and the example specs stay outside the promises law

I chose; the agent recommended the same.

## Question

Playwright Test does not await a config's default export, so `packages/tooling/tool/app-map/playwright.config.ts` and
the test fixture config `test/fixtures/Unchecked.config.ts` need a top-level `await`, which the promises law refuses
even at an entry point. The example specs under `targets/specs/` are `async` by design. Keep them out of that law?

## Answer

The two config files and `targets/specs/` stay in the promises law's left-out list, each named with its reason. No
other file is left out.
