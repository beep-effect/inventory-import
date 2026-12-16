---
type: Decision
title: "semantic-web ports without its identity/ folder"
date: 2026-12-14
state: answered
decides: goals/knowledge-substrate-ports#5
chose: benjamin
asked: dialog
options:
  - "Leave identity/ out"
  - "Port a registry into identity"
  - "Hold semantic-web"
recommended: "Leave identity/ out"
answer: "Leave identity/ out"
---

# semantic-web ports without its identity/ folder

I chose; the agent recommended the same.

## Question

Wave B, semantic-web: its `identity/` folder (`IdentityRdfBinding`, `IdentityRegistryDataset`,
`IdentityShaclProjection`) projects beep-effect's identity registry to RDF and SHACL. This repository's one-file
`@beep/identity` has no registry (no `IdentityRegistry`, no `IdentityEntry`). What happens to that folder?

## Answer

Port semantic-web without the `identity/` folder and its tests. The census history records the three files and
their tests as left out, with this decision as the reason.

## Rationale

Nothing here holds a registry to project, and no caller needs the projection in this goal. Adding a registry to
`@beep/identity` would change a package every other package uses, for no caller.

## How to reverse

Record a new decision that gives the projection a source (a registry in `@beep/identity`, or another), then port the
folder and its tests from upstream.
