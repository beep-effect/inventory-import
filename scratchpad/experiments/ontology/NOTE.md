---
status: open
started: 2026-12-05
template: probe
libraries: @alchemy.run/aws, @alchemy.run/gcp, neo4j-driver
---

# ontology

OWL-level ontology modeling on Effect Schema under the repository's `@effect/tsgo` profile.

## What was tried

## What was found
- The Turtle writer omits inverse and equivalent-class axioms, and any axiom whose expression names an inverse property, because the repository's ontology-terms law forbids those constructs in code (Benjamin, 2026-12-05).
