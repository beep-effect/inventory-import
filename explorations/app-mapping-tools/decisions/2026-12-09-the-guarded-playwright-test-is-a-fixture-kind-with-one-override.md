---
type: Decision
title: "The guarded Playwright test is a fixture kind with one override"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "New kind + one override"
  - "Cast inside an existing kind"
  - "Keep both failing"
recommended: "New kind + one override"
answer: "New kind + one override"
decides: goals/app-mapping-tools#23
---

# The guarded Playwright test is a fixture kind with one override

I chose; the agent recommended the same.

## Question

`map test` exports a guarded Playwright `test` from `packages/tooling/tool/app-map/src/Playwright.fixture.ts` as
`@beep/app-map/playwright`, so a spec cannot reach an unguarded browser. Effect's diagnostics ask that an exported
function be pipeable, which Playwright's own `test` can never be, and `laws block-files` has no registered kind for a
`.fixture.ts` file in `src/`. How does it pass?

## Answer

The module-kind registry gains a `fixture` kind: a source file that adapts a third-party test runner. That one file
gets a type-check override of the pipeable-signature diagnostic, with its reason. The guarded `test` export stays as
built.
