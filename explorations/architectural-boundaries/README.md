---
type: Exploration
title: Architectural boundaries
description: Which workspace import boundaries Oxlint can express and which need the repository's dependency checks.
status: active
stage: shape
next: Benjamin says whether the brief matches (decisions/2026-12-05-the-architectural-boundaries-brief-matches); then the packet graduates to goals/architectural-boundaries.
---

# Architectural boundaries

Can a developer see a forbidden dependency at the import line while the repository keeps one authoritative description of which packages may depend on which? The [first trial](research/01-scoped-imports.md) establishes what native Oxlint configuration catches.

The [comparison with the boundary law](research/02-boundary-checks.md) found that the law handled package renames, new contexts, relative imports and manifest-only violations. Oxlint gave a diagnostic at the import line for named restrictions.

The [generated-override trial](research/03-generated-override.md) answers the three questions a goal needs. The law owns every boundary in CI. An override generated from the law's `allowed` table caught every forbidden named import in the real catalog domain, at no time that could be measured, and the language server showed it within 175 ms of a regenerated config. It missed the relative path, the manifest-only declaration and everything else that needs resolution or the manifest. A manifest edit reaches the editor only once something generates the override again.

Benjamin [chose](decisions/2026-12-05-editor-feedback-for-boundaries.md) to keep the law in CI and give the editor generated Oxlint overrides. A second trial found that a generated file extended after the atoms profile replaces that profile's restriction, so the write mode must write the union of both. The [brief](BRIEF.md) is written and the goal [architectural-boundaries](../../goals/architectural-boundaries/SPEC.md) is seeded; list the packet's goals with `bun run beep docs links explorations/architectural-boundaries`.

## Open questions

- Does the [brief](BRIEF.md) match? Benjamin's to say ([open](decisions/2026-12-05-the-architectural-boundaries-brief-matches.md)). The packet graduates when he says it does.
- What writes the overrides again after a manifest edit: the commit hook and `bun install`, `bun install` only, or a person when the law refuses ([open](decisions/2026-12-05-what-regenerates-the-boundary-overrides.md)). Deferred to the goal's step 4; it blocks nothing before it.
- The law reports a forbidden import that is also undeclared as "does not declare", which invites the author to declare it. Left outside the goal, as the brief's Map says.

## Trail

- 2026-12-03 — Opened the packet and tried a file-scoped import restriction with the repository's pinned Oxlint.
- 2026-12-03 — Compared the law with handwritten and generated Oxlint patterns, exercised the language server, and tried Fallow zones on named and relative imports.
- 2026-12-05 — Generated one override for the catalog domain from the law's table, measured package lint, CI and the language server after a manifest edit, and opened the editor-feedback decision.
- 2026-12-05 — Benjamin chose generated overrides beside the law. Tried merging a generated file into the catalog web's config, wrote the brief, seeded the goal and opened the brief and trigger decisions.
