---
type: Decision
title: "The two packages are @beep/table-schema and @inventory/data-table"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "@beep/table-schema + @inventory/data-table"
  - "@beep/data-table-schema + @inventory/data-table"
  - "@beep/table + @inventory/table"
recommended: "@beep/table-schema + @inventory/data-table"
answer: "@beep/table-schema + @inventory/data-table"
---

Question: the table graduates into a schemas package and a table package
([decision](2026-12-05-the-table-graduates-into-a-schemas-package-and-a-table-package.md)). What are they called?

Answer: `@beep/table-schema`, a foundation library at `packages/foundation/modeling/table-schema`, and
`@inventory/data-table`, a design-system library at `packages/foundation/ui-system/data-table`, each made with
`bun run beep create-package`. "I chose; the agent recommended the same."

Rationale: the schemas package's name says what it holds, and the library keeps the name the table already goes by.
Rejected: `@beep/data-table-schema` (longer), and `@beep/table` with `@inventory/table` (confused with the
`components/table` of `@inventory/ui`).

Reverse: a new decision with other names, before the first step makes the packages.
