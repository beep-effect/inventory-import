---
type: Exploration
title: Architectural boundaries
description: Which workspace import boundaries Oxlint can express and which need the repository's dependency checks.
status: active
stage: research
next: Try one package-local Oxlint override generated from the boundary law and measure editor feedback after a manifest edit.
---

# Architectural boundaries

Can a developer see a forbidden dependency at the import line while the repository keeps one authoritative description of which packages may depend on which? The [first trial](research/01-scoped-imports.md) establishes what native Oxlint configuration catches.

The [comparison with the boundary law](research/02-boundary-checks.md) found that the law handled package renames, new contexts, relative imports and manifest-only violations. Oxlint gave a diagnostic at the import line for named restrictions. The next experiment is to generate one package-local override from the law's context permissions and check that package lint and the language server pick it up after a manifest edit.

Before proposing a goal, identify the check that should own each boundary, the examples that prove it, and how the same result reaches an editor and CI. If native rules miss a required case, compare keeping the existing law with the cost of adding a resolver-aware tool.

## Trail

- 2026-12-03 — Opened the packet and tried a file-scoped import restriction with the repository's pinned Oxlint.
- 2026-12-03 — Compared the law with handwritten and generated Oxlint patterns, exercised the language server, and tried Fallow zones on named and relative imports.
