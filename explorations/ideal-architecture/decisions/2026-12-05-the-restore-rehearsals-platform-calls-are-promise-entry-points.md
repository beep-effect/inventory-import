---
type: Decision
title: "The restore rehearsal's platform calls are promise entry points"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "All four files"
  - "Only the two src files"
  - "None"
recommended: "All four files"
answer: "All four files"
---

# The restore rehearsal's platform calls are promise entry points

## Question

The restore rehearsal in `apps/model` hands Promises to Cloudflare: its Durable Object RPC methods in
`src/internal/rehearsalEntrypoints.ts`, its Workflow's `run` in `src/internal/rehearsalWorkflow.ts`, and the two
stand-in Workers of its slow test, `test/fixtures/RehearsalStorageWorker.ts` and
`test/fixtures/RehearsalSourceWorker.ts`. Each runs one Effect per platform call. The promises law allows that only
in a file listed in `promiseEntryPoints`. Which of them may join the list?

## Answer

All four, each with what calls it, like the Worker's root and the test fetch stand-ins already listed: Cloudflare
calls each method and awaits it, so the file is where the platform takes a Promise.
