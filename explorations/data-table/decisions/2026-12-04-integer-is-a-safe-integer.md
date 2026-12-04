---
type: Decision
title: "Integer, on a row's decoded side, is a safe integer held as a number"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A safe integer, as a number"
  - "Keep 32-bit; wider is Long"
  - "Refuse wider whole numbers"
recommended: "A safe integer, as a number"
answer: "A safe integer, as a number"
---

Question: what does the data type Integer mean for a row's decoded value? The port's Integer is OSDK's signed
32-bit number. The catalog's quantity (`Count`, up to 999,999,999,999) and money in cents can exceed 2^31, so under
the port's meaning the adapter could not call `quantityOnHand` an Integer.

Answer: a safe integer, held as a JavaScript number: any whole number up to 2^53. Quantities and cents are Integer,
sum as whole numbers and draw in a number cell.

Rationale: the port's 32-bit meaning is a rule of Foundry's wire, which
[the table's core only](2026-12-04-the-tables-core-only.md) no longer holds the experiment to. Rejected: keeping
32-bit and making a wider whole number Long, which puts bigint in every quantity's cell, sum and filter; refusing
a whole number whose bounds exceed 32 bits until a value type names it, which refuses `quantityOnHand`. Byte and
Short stay range-checked and are never inferred: only a value type says them.

Reverse: the Integer guard in the table's one guard table, and the adapter's rule for a whole number.
