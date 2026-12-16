---
type: Decision
title: "The knowledge-substrate drivers and their closure from beep-effect are owned ports, not vendored copies"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Owned ports"
  - "Hash-locked vendor copies"
recommended: "Owned ports"
answer: "Owned ports"
decides: goals/knowledge-substrate-ports
---

# The knowledge-substrate packages are owned ports

## Question

On 2026-12-09 Benjamin asked for six of beep-effect's drivers (exiftool, github, github-actions, libpff, n3,
nlp-mcp), their dependency closure, and a longer list of drivers, to be brought into this repository. That is
about forty packages not here yet. Should they arrive the way `goals/modeling-ports` brings its fourteen, as code
this repository owns, or as hash-locked copies kept by `bun run beep vendor sync`?

The reasons that settled modeling-ports apply here too. Each package imports the old multi-module
`@beep/identity`, which this repository replaced with a one-file redesign. Each also exports `./*` and
`./internal/*`, which the public-surface standard refuses.

## Answer

"Owned ports". The same route as
[the fourteen modeling packages](2026-12-05-the-fourteen-modeling-packages-are-owned-ports.md): each package is
copied once from a recorded beep-effect commit, made with `bun run beep create-package`, and held to every law from
its first commit. There is no `vendor.json` and no re-sync. Where a file came from is recorded in the goal's
history.

- Rejected: "Hash-locked vendor copies". They keep a re-sync possible, but the identity rewrite becomes a recorded
  patch in most files.
- Lands with: [goals/knowledge-substrate-ports](../../../goals/knowledge-substrate-ports/SPEC.md).
- Reverse: delete the ported packages and add them to `VendorSubset.data.ts` as whole packages.
