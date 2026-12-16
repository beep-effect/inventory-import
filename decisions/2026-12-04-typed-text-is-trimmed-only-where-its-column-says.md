---
type: Decision
title: "Text typed in a cell is trimmed only where its column's own rule trims"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Only where the column's own rule trims"
  - "Every text column"
recommended: "Only where the column's own rule trims"
answer: "Only where the column's own rule trims"
---

# Text typed in a cell is trimmed only where its column's own rule trims

**Question.** Is text typed into a cell trimmed of the spaces at its ends before it is saved? Today the item's
name is trimmed by its own rule, and the import trims every cell of a file.

**Answer.** I chose only where the column's own rule trims. The agent recommended the same. Name is trimmed, as its
rule says; any other text column saves what was typed.

**Rationale.** The cell never changes a value beyond what the column's owner declared. Trimming every text column
would be tidy, and would be the table changing a value nobody asked it to change. Name is the only free-text column
that edits on Items.

**Reversal.** A new decision that trims every text column; it is one step where a draft becomes a value.
