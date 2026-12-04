---
type: Decision
title: "The search box reads a table's text columns, as shown"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Text columns, as shown"
  - "Text columns, as stored"
  - "Every named column"
recommended: "Text columns, as shown"
answer: "Text columns, as shown"
---

# The search box reads a table's text columns, as shown

**Question.** What does the new data table's search box read? The items table names Name, SKU, Category, Unit,
Quantity on hand, Unit cost, Lot tracked, Tags and First received on.

**Answer.** I chose Text columns, as shown. The agent recommended the same. Search reads the named columns that
hold text or a list of text (Name, SKU, Category, Unit and Tags on the items table), each as the person reads it:
a code is searched in its owner's words. On the messy sample "hazmat" finds the 13 tagged rows and "raw-materials"
the 35 raw materials.

**Rationale.** Search finds the words a person sees. As stored, Category would match "RawMaterials" and not the
"raw-materials" on screen, and tags would not be searched. Every named column, numbers, money and days included,
brings hits a person did not mean: "12" matches quantities, costs and names. Numbers and days have their filters.

**Reversal.** A new decision that names the other set; the searched columns are chosen in one function.
