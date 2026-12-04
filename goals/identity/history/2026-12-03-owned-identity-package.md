---
type: History
title: The identity composer moves to its permanent package
description: The final sweep removes the provisional workspace and graduates its scratch experiment.
date: 2026-12-03
---

The source of `@beep/identity` is now `src/Identity.ts`. Its only compiler
assertion copies the static members of a schema after Effect rebuilds it.
The assertion ledger records one occurrence at the permanent path and names
the [approval](../../../explorations/identity/decisions/2026-12-03-carry-the-composer-approval-to-its-final-path.md).

The previous identity package's vocabulary shapes live in `@beep/vocabulary/Vocab`.
The defect helper lives in `@beep/utils/Defect`. Schema and utils each have a
local package composer. Vendor sync applies the declared patches to the
upstream source and preserves the locally maintained files.

Catalog-web was the last manifest to use the staging name. Its dependency,
the Bun lock, TypeScript project references and Turbo tasks now use the final
workspace. The provisional package and its ledger have been removed.
The scratch graduation command removed the experiment's 63 files and recorded
the destination in `scratchpad/LOG.md`.

The [migration support receipt](2026-12-03-identity-migration-support.md)
records why the law's implementation and tests still mention old calls. The
[manual kernel proof](2026-12-03-manual-law-proof.md) gives the diagnostics
for all eight rules.
