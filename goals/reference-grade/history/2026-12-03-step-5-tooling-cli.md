---
type: History
title: "Step 5, the repository CLI's unchecked ledger emptied"
description: How the repository CLI's two unchecked places took their checks back in step 5 of reference-grade.
from: goals/reference-grade
---

# Step 5: tooling/tool/cli, 2026-12-03

Two places, each now a `make` with its checks on, neither of whose schemas holds a check over its types:

- `OwnersRequest` (`src/commands/Laws/DeprecatedApis.check.ts`), the request `deprecated-apis:check` sends `tsgolint`
  to learn each file's project: the literal 2 and arrays of strings. Its encode, which can fail, still dies named with
  the CLI's `Unencodable`.
- `SchemaDoc` (`src/commands/SchemaIdioms/SchemaIndexExtract.task.ts`), a declaration's JSDoc summary and category,
  two options of strings.

No refusal moves. The package's `ledgers/unchecked.json` is gone.

Checked: the CLI's type-check, the deprecated-APIs and schema-index tests (93), and `bun run unchecked:check`.
