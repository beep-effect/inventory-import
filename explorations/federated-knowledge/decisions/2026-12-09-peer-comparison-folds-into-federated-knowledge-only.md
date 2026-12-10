---
type: Decision
title: "Comparative peer research folds into federated-knowledge only"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "explorations/federated-knowledge only — keeps all comparative dossiers, donor matrices, and design/brief updates in this repo's active packet before graduation, distilling prior beep-effect studies as read-only inputs without touching graduated packets or another repo."
  - "explorations/federated-knowledge plus graduated knowledge-format and erp-ontology — also folds RDF, ontology, and document-format findings (TypeDB, TerminusDB, Oxigraph, Jena, Basic Memory, QMD) back into those graduated packets in this repo."
  - "explorations/federated-knowledge here plus sibling knowledge packets in beep-effect — updates packets across both repositories, expanding scope to separate branches and pull requests in beep-effect."
recommended: "explorations/federated-knowledge only — keeps all comparative dossiers, donor matrices, and design/brief updates in this repo's active packet before graduation, distilling prior beep-effect studies as read-only inputs without touching graduated packets or another repo."
answer: "explorations/federated-knowledge only — keeps all comparative dossiers, donor matrices, and design/brief updates in this repo's active packet before graduation, distilling prior beep-effect studies as read-only inputs without touching graduated packets or another repo."
---

# Comparative peer research folds into federated-knowledge only

I chose; the agent recommended the same.

## Question

Which exploration packet(s) should receive the comparative peer research and synthesized design updates? In this
repository, `explorations/federated-knowledge/` is the only active knowledge packet (`stage: shape`, 32 decisions,
`BRIEF.md`), while `explorations/knowledge-format/` and `explorations/erp-ontology/` are already graduated, and the
sibling `beep-effect` repository holds separate knowledge packets.

## Answer

`explorations/federated-knowledge` only, in this repository. All comparative dossiers, donor matrices, and design or
brief updates stay inside this active packet before it graduates. Prior studies from `beep-effect` are distilled as
read-only inputs and cited by title and repository-relative path without modifying graduated packets or opening
cross-repository branches.

## Rationale

`explorations/federated-knowledge` is the active packet whose architecture and graduation brief directly depend on
the comparison. Reopening graduated packets (`knowledge-format`, `erp-ontology`) or coordinating edits across a
second repository would widen blast radius without helping settle `federated-knowledge` first.

## Rejected options

- **Also update graduated `knowledge-format` and `erp-ontology`**: mixes active shaping work with already-graduated
  packets whose goals are independently tracked.
- **Also update sibling knowledge packets in `beep-effect`**: adds multi-repo PR coordination overhead before the
  synthesis itself is complete.

## How to reverse

Record a new decision if any comparative finding warrants opening a follow-up update PR in `knowledge-format`,
`erp-ontology`, or a `beep-effect` packet.
