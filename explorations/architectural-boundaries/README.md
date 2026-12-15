---
type: Exploration
title: Architectural boundaries
description: Which workspace import boundaries Oxlint can express and which need the repository's dependency checks.
status: active
stage: shape
next: Ask Benjamin whether to pilot the generated editor feedback and how it should refresh.
---

# Architectural boundaries

Can a developer see a forbidden dependency at the import line while the repository keeps one authoritative description of which packages may depend on which? The [first trial](research/01-scoped-imports.md) establishes what native Oxlint configuration catches.

The [comparison with the boundary law](research/02-boundary-checks.md) found that the law handled package renames, new contexts, relative imports and manifest-only violations. Oxlint gave a diagnostic at the import line for named restrictions. The [package-local trial](research/03-generated-override-trial.md) derives the override from the law's own permission table. After a manifest rename, regeneration restored package lint and a config-change notification restored the running language server's diagnostic.

The [open questions](research/03-generated-override-trial.md#decision-questions) cover whether to pilot the editor rule, when it refreshes and which cases it owns. The brief and any goal await Benjamin’s dialog.

## Trail

- 2026-12-03 — Opened the packet and tried a file-scoped import restriction with the repository's pinned Oxlint.
- 2026-12-03 — Compared the law with handwritten and generated Oxlint patterns, exercised the language server, and tried Fallow zones on named and relative imports.
- 2026-12-14 — Measured catalog domain package lint and live language-server diagnostics through a dependency rename, then framed the pilot questions.
