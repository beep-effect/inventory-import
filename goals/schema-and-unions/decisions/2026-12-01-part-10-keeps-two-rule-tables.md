---
type: Decision
title: "Step 7, part 10 keeps two of the CLI's rule tables"
date: 2026-12-01
state: answered
---

**Decision:** Part 10 settles ten open lines of the CLI. Eight moved. Should the other two stay as they are: line 167,
the boundaries law's table (`allowed`, `contextMay` in `Boundaries.check.ts`), and line 198, the kinds registry's
rows (`Kind` in `Kinds.schema.ts`)?

**Answer:** Yes, both. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The orchestrator
chose to keep both, as a law's own rule tables. The agent recommended the same.

**Why:**
- **198** is the registry three laws read: block-files, boundaries and pattern-keys. It has about forty rows. Splitting
  `Kind` into a plain kind and a block's kind rewrites every row and every reader. That belongs to the
  module-taxonomy work that owns the registry, not to a union census lane.
- **167** is a table whose row order is the rule. The refusals of what a package may not depend on (tooling, infra,
  ontology, an app) come before what each family may, and `foundation` is allowed before any of them. Its family and
  layer are words read as written from each workspace's `package.json`. A `match` over a typed family would first
  have to decide what an unknown word means. That is a choice about the architecture law, and a census lane may not
  make it.

**The gap the kept table leaves.** Nothing refuses an unknown `beep.family` or `beep.layer` word today. Checked in the
code on 2026-12-01:

- `BeepBlock` (`src/Repo.schema.ts`) decodes `family` and `layer` as any string.
- `kindOf` (`Boundaries.check.ts`) reads a missing family as `"unknown"`.
- The table then lets an unknown word fall through. A workspace of an unknown family may still depend on the
  foundation. A context's host may still read a workspace of an unknown family whose layer says `contract`.
- `create-package` writes only the five families of its `Family` kit, and never reads an existing manifest's `beep`
  block.
- block-files, module-folders, model-inputs and the UI packages' reader each read the words, and ask only for the
  ones they know. None of them refuses the others.

A misspelt family (`"fundation"`) therefore passes every check and is held to the fall-through rows. That is the
reason the later part matters: it would type the boundaries law's words (with lines 165, 166 and 217), refuse a word
it does not know, and rebuild the row order on the typed words. That part is for Benjamin to order.
