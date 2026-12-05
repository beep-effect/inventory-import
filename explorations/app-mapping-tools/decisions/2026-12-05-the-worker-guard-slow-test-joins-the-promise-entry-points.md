---
type: Decision
title: "The worker-guard slow test joins the promise entry points"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Add WorkerGuard too"
  - "Restructure it"
recommended: "Add WorkerGuard too"
answer: "Add WorkerGuard too"
---

# The worker-guard slow test joins the promise entry points

## Question

`packages/tooling/tool/app-map/test/WorkerGuard.slow.test.ts` has the same Playwright route handler
(`context.route("**/*", …)`, which Playwright calls and awaits) as the five slow tests already listed in
`promiseEntryPoints`. May it join them?

## Answer

Yes, for the same reason as the five: Playwright calls its route handler and awaits it.
