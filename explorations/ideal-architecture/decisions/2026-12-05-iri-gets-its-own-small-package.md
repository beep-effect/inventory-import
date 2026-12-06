---
type: Decision
title: "IRI gets its own small foundation package"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "New small package"
  - "Local IRI in jsonc and text"
  - "IRI into @beep/identity"
  - "rdf stops importing text"
recommended: "New small package"
answer: "New small package"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-05-rdf-keeps-its-iris-and-registry-itself#the IRI schema"
decides: goals/modeling-ports
---

# IRI gets its own small foundation package

## Question

The port found that `IRI` is not reached by rdf alone. jsonc (`ActivityStart`) and text (`Selector`) import it too,
text imports jsonc, and rdf imports text. With `IRI` inside `@beep/rdf`, as the earlier decision put it, jsonc and
text would import rdf, and the packages would import each other in a circle. Where does `IRI` live?

## Answer

"New small package". A new foundation modeling package, `@beep/iri`, made with `bun run beep create-package iri
--family foundation --kind modeling`, holds the IRI schema module ported from the old identity package (which
imports only `effect`). jsonc, text and rdf import it. `@beep/rdf` keeps the registry, `PnLocal` and term modules, as
the earlier decision says; only the IRI schema leaves it. The goal ports twenty packages, not nineteen.

- Rejected: "Local IRI in jsonc and text", three copies of one schema; "IRI into @beep/identity", which undoes part
  of the one-file redesign; "rdf stops importing text", the most rewriting of upstream for no gain.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: move the module into `@beep/rdf` once nothing below rdf imports it, and delete the package.
