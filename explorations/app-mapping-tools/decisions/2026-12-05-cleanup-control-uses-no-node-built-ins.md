---
type: Decision
title: "The cleanup control talks JSON lines over a short socket path, with no Node built-in the checker flags"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Rework without node built-ins"
  - "Allow two directives"
  - "Effect platform HTTP"
recommended: "Rework without node built-ins"
answer: "Rework without node built-ins"
---

# The cleanup control talks JSON lines over a short socket path, with no Node built-in the checker flags

## Question

The cleanup control in `packages/tooling/tool/app-map/src/CleanupControl.task.ts` opened the journal's directory
with `node:fs/promises` to build its socket path from the descriptor (`/proc/self/fd/<fd>/…`), and served HTTP
over that Unix socket with `node:http`. With every TypeScript file now under `@effect/tsgo` 0.76.0, both imports
fail `nodeBuiltinImport`, and a suppression directive fails the diagnostics ledger, which allows no more than
`main`'s zero. How does the control clear them?

## Answer

I chose to rework it; the agent recommended the same. The socket moves to a short path that fits the Unix socket
address limit without the descriptor, and the owner and the command line talk newline-delimited JSON over
`node:net`, decoded with Effect Schema, instead of HTTP. The two ship together, so no old client needs the old
protocol. The repository keeps zero suppression directives.

## Considered

- Allowing two directives: the smallest change, but it would start the repository's first suppressions.
- Effect's platform HTTP: still needs `node:http` to create the server, so one directive would stay, and it would
  make `@effect/platform-node` a runtime dependency whose Unix socket client is untested under Bun.
