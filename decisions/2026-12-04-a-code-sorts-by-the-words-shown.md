---
type: Decision
title: "A column of codes sorts by the words shown"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "The words shown"
  - "The stored code"
  - "The owner's listed order"
recommended: "The words shown"
answer: "The words shown"
---

# A column of codes sorts by the words shown

**Question.** When a column of the new data table holds a fixed set of codes shown in its owner's words (Category:
stored `RawMaterials`, shown "raw-materials"), what does sorting it order by? In English today the two orders
agree; in Spanish, or with any wording that differs from the code, they would not.

**Answer.** I chose The words shown. The agent recommended the same. A column of codes sorts by the words a person
reads, compared as other text is ([text sorts in the person's
language](2026-12-04-text-sorts-in-the-persons-language.md)); a code with no words sorts by its stored value.

**Rationale.** A sorted column then always looks sorted to the person, in any language. By the stored code, as the
Items page's SQL sorts today, a column in another language would be in an order the person cannot see a reason
for; the SQL can reach the words' order later with a `CASE` over the fixed set, asked in its own goal. The owner's
listed order means something for stages (draft, active, retired) and nothing for categories, and each owner would
have to keep its list in a deliberate order.

**Reversal.** A new decision that names the other order; it is one function of the interpreter.
