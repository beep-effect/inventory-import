---
type: Decision
title: "Pilot generated named-import Oxlint overrides in catalog domain"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Pilot generated named-import Oxlint overrides in catalog domain, keeping the boundary law as CI authority"
  - "Stay law-only (no generated Oxlint editor overrides)"
recommended: "Pilot generated named-import Oxlint overrides in catalog domain, keeping the boundary law as CI authority"
answer: "Pilot generated named-import Oxlint overrides in catalog domain, keeping the boundary law as CI authority"
---

# Pilot generated named-import Oxlint overrides in catalog domain

## Question

[Report 03](../research/03-generated-override-trial.md) proved that generating a package-local Oxlint override from the boundary law's permission table flags forbidden named imports directly at the import line and recovers through a dependency rename after regeneration and LSP notification, while the existing boundary law ([report 02](../research/02-boundary-checks.md)) still handles relative imports, renames, and manifest-only violations. Should the repository add generated Oxlint editor feedback?

## Answer

Pilot generated named-import Oxlint overrides in catalog domain, keeping the boundary law as CI authority. Benjamin chose; the agent recommended the same. The repository keeps one authoritative permission table in the boundary law while piloting generated package-local Oxlint overrides in catalog domain to deliver immediate squiggle diagnostics at the import line, contingent on proving a live editor path.

## Rationale

Inline diagnostics at the import line cut feedback delay compared with waiting for post-edit hooks or CI runs while preserving the boundary law as the single source of truth and merge authority.

- **Rejected — Stay law-only (no generated Oxlint editor overrides):** Avoids config generation and LSP refresh machinery, leaving developers without inline squiggles at the import line.

## How to reverse

Record a new decision retiring the generated catalog-domain Oxlint override and keeping editor boundary feedback law-only.
