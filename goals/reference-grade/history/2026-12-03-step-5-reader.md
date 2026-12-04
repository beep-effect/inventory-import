---
type: History
title: "Check the reader's cells and notes"
description: "Remove nine unchecked constructor sites from the catalog-web reader."
---

# Check the reader's cells and notes

The CSV parser supplies strings and integer record numbers. The workbook parser supplies typed cells and integer row
numbers. Both adapters use those values to construct `Cell` and `Note` with checks on. The note about a file with
the wrong extension uses a fixed kind and level, a string message and an empty row list. These nine sites add no
earlier refusal.

The upload builds its worker request with checks on. The browser supplies a `File`, and the optional sheet name is a
string selected from the workbook. The 51 upload tests passed after this change.

The reader checks row and column counts and the length of stored and displayed cell text before constructing staged
cells. A cell over 32,767 characters produces the file refusal Benjamin chose. The worker test checks that a cell at
the limit reaches staging and one character over produces only the refusal. The existing size checks still cover the
encoded head and row chunks.

The same branch checks constructors in the review draft and its save transitions. The draft fixtures now use row
IDs that satisfy `RowKey`, so checked decision records keep the entries the scenarios exercise. The combined reader,
draft and review render run passed 230 tests across 13 files.
