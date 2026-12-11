---
type: Decision
title: "in a UI package internal/ is no exemption: every file carries a kind, and private means not exported"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. The "file naming" decision of
2026-11-18 asks a role suffix of every file "outside `internal/` and `index.ts`" and says `internal/` is never
exported. Counted on 2026-11-29: `internal/` holds 80 of the 301 files of the UI packages (33 of 60 in
`packages/catalog/web`, 35 of 45 in `packages/review`), against 14 of 371 in the domain and contract packages; almost
none has a kind ending; nine keys of `packages/catalog/web/package.json` open a file under `internal/`. Asked by
dialog, the recommended option first. He chose the recommended option.

- Question: what is `internal/` in a UI package (a slice's web package, the client, the review region, the kit, the
  form package, the app's web folder)?
- Answer: "No exemption, no folder (Recommended)": every file carries a kind wherever it sits, and private means
  only "not in the package's `exports`". The `internal/` folders dissolve into the module folders
  (`internal/notices.ts` becomes `Notices/values/Notice.value.ts` and `Notices/Notices.rules.ts`).
- Rationale: more than a quarter of the UI code sits where no naming rule reads it, and that is where most of the
  inconsistency is. Rejected: "Keep the folder, apply the law inside" (a module's files stay split between its
  folder and `internal/`); "Keep the exemption" (only the nine exported files would move).
- Changes: the "file naming" decision of 2026-11-18, for the UI packages only. The domain, contract, host and
  foundation packages keep `internal/` as that decision left it. Module-taxonomy decision 29's clause "as
  `internal/` is not [asked]" no longer covers a UI package.
- Settled the same day: [identity.ts is the one file internal/ holds](2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md),
  and a kit file named for its module takes an ending
  ([the UI layers' batch of kinds](../../module-taxonomy/decisions/2026-11-29-the-ui-layers-batch-of-kinds.md)).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md). About 80 files get an ending and a home, in steps that each leave the application working.
- Reverse: restore the exemption in `laws block-files` and move the files back.
