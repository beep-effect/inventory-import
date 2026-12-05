---
type: Exploration
title: Architectural boundaries
description: Which workspace import boundaries Oxlint can express and which need the repository's dependency checks.
status: active
stage: research
next: Benjamin answers how boundary violations reach the editor (decisions/2026-12-05-editor-feedback-for-boundaries); then write the brief.
---

# Architectural boundaries

Can a developer see a forbidden dependency at the import line while the repository keeps one authoritative description of which packages may depend on which? The [first trial](research/01-scoped-imports.md) establishes what native Oxlint configuration catches.

The [comparison with the boundary law](research/02-boundary-checks.md) found that the law handled package renames, new contexts, relative imports and manifest-only violations. Oxlint gave a diagnostic at the import line for named restrictions.

The [generated-override trial](research/03-generated-override.md) answers the three questions a goal needs. The law owns every boundary in CI. An override generated from the law's `allowed` table caught every forbidden named import in the real catalog domain, at no time that could be measured, and the language server showed it within 175 ms of a regenerated config. It missed the relative path, the manifest-only declaration and everything else that needs resolution or the manifest. A manifest edit reaches the editor only once something generates the override again.

## Open questions

- Should the editor get generated Oxlint overrides beside the law, nothing beside it, or a resolver-aware tool? This is Benjamin's choice; it is [open](decisions/2026-12-05-editor-feedback-for-boundaries.md), and it blocks the brief.
- If overrides are generated: what regenerates them after a manifest edit (the boundary command's write mode, `bun install`, or the dev command), and how they merge into the twelve packages that already have an Oxlint config.
- The law reports a forbidden import that is also undeclared as "does not declare", which invites the author to declare it; once declared, it says "its layer may not use". Whether the law should name the forbidden edge first is a small fix outside this packet's question.

## Trail

- 2026-12-03 — Opened the packet and tried a file-scoped import restriction with the repository's pinned Oxlint.
- 2026-12-03 — Compared the law with handwritten and generated Oxlint patterns, exercised the language server, and tried Fallow zones on named and relative imports.
- 2026-12-05 — Generated one override for the catalog domain from the law's table, measured package lint, CI and the language server after a manifest edit, and opened the editor-feedback decision.
