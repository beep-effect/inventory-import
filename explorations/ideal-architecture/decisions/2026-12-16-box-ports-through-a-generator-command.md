---
type: Decision
title: "box ports through its generator, rewritten as a command, in its own pull request"
date: 2026-12-16
state: answered
decides: goals/knowledge-substrate-ports#9
chose: benjamin
asked: dialog
options:
  - "Generator as a command, own PR"
  - "Hand-write a narrow surface"
  - "Drop box from this goal"
recommended: "Generator as a command, own PR"
answer: "Generator as a command, own PR"
---

# box ports through its generator, rewritten as a command, in its own pull request

I chose; the agent recommended the same.

## Question

Wave F, box: upstream box is mostly a 17,846-line generated model file and a generated operations file, written by a
1,824-line ts-morph script. Ported as it is, it breaks the commands-only rule (the script) and the schema laws (no
`Encoded` namespaces or opaque structs, lower-case literal kits, a `Promise` type). Nothing in this repository imports
`@beep/box` yet. Should the generator become a command, should a narrow surface be written by hand, or should box
leave the goal?

## Answer

The generator becomes an `effect/cli` command in box's own CLI, and its output meets the laws as written: no
exception and no ledger entry. Box is regenerated from it and lands in its own pull request, after the other eight
Wave F connectors merge.

## Consequences

- Wave F's first pull request carries `tesseract`, `poppler`, `pdf-tools`, `ffmpeg`, `m365`, `m365-mcp`, `hubspot` and
  `phoenix`; box keeps its scaffold there.
- The box pull request ports the generator first, then the hand-written modules and tests over its output.
