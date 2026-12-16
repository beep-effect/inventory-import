---
type: Decision
title: "Benjamin keeps plain Vite answering live reads"
date: 2026-12-16
state: answered
chose: benjamin
asked: chat
options:
  - "Keep answering live reads"
  - "Go back to the read-only review there"
recommended: "Keep answering live reads"
answer: "keep plain Vite answering live reads"
confirms:
  - "explorations/alchemy-domain/decisions/2026-12-16-plain-vite-answers-live-reads"
---

# Benjamin keeps plain Vite answering live reads

I chose; the agent recommended the same. It confirms the orchestrator's delegated choice of the same day.

## Question

Should the plain Vite development server keep answering live reads? It now does, so the import review can be used
there, and that reverses my choice of 2026-12-03. Going back would make the review read-only there again.

## Answer

"keep plain Vite answering live reads"

## Rationale

I gave no reason of my own. The case put to me is the one in the choice this confirms. This time I was told that it
reverses my earlier one.

## How to reverse

A new decision that supersedes the one this confirms, and a change that takes `liveReadsOn` out of
`apps/inventory/src/server/WorkerApp.layer.ts`.
