---
type: History
title: Catalog item review and table command validation
description: Source revisions, tests and function measurements for the server and screen's catalog review rules and the table assistant.
---

# Catalog readers

The catalog domain's item builder measured 23 cyclomatic and 7 cognitive. The two review passes that prepare and classify rows measured 15/11 and 20/23. The assistant's command checker measured 22/24. These functions serve the review screen, the server's import decision and the table controls. Three smaller over-limit functions in the same review file handle rival problems and how stored values are compared. [Workspace report](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)

The batch starts at `5a3658dcf`. Revision `2e75c51d0` separates item text and field validation, stored-item decisions, rival facts, and the construction of each reviewed row. Table command validation checks the search box, the column, its operators and its operands. A failure still rejects the entire command. The tests exercise those entry points through the catalog domain, including stored and changed items, rival decisions, accepted proposals, empty filters and invalid filter values.

The paired hosted run uses the entire catalog domain fast suite with Vitest V8 coverage of the two files. Fallow uses each revision's own coverage map for the CRAP comparison. [Package tests and Fallow reports](https://github.com/beep-effect/inventory-import/actions/runs/47506777078)
