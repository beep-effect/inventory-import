---
type: Decision
title: "a UI shape: a values file for each exported shape, carrying its helpers and the lists only it uses"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
---

Raised by the dry run of the same day ([research 07](../research/07-the-review-region-and-the-kit-placed.md)), which
counted what "one schema a file under `values/`" costs in `packages/review`: `ReviewRegion.schema.ts` (1,597 lines,
published as `./ReviewTypes`) becomes 31 value files and the package goes from 45 files to about 133, 71 of them
value files; 37 import lines in other packages, naming about 100 names, become several lines each. The domain made
the same choice and has 152 value files. Asked by dialog, the recommended option first. He chose the recommended
option.

- Question: how far does "one schema a file under `values/`" go on the UI side?
- Answer: "A file for each exported shape (Recommended)": a shape another file imports gets its own
  `values/<Name>.value.ts`, carrying its helpers and the literal lists only it uses. A schema that is one rule's
  private mechanism stays in that rule's file. In the review region that folds 13 of the 20 literal lists into
  their shape's file.
- Rationale: the domain's rule, with fewer files than a strict count: a shape is found by its name, and no file
  grows into a 1,597-line bag again. Rejected: "Strictly one schema a file" (about 133 files in the review region,
  each literal list a file); "Keep schema files by subject" (two kinds for a shape on the UI side, and nothing stops
  a schema file from growing again).
- Follows: the UI layers stop holding `schema` once their files are values; in a flat package (the client, the kit,
  the form package) the folder is `src/values/`, as the contract's is.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: let a UI layer hold `schema` again and merge a subject's values into one file.
