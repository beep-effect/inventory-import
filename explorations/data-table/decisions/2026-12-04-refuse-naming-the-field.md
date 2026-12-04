---
type: Decision
title: "The adapter refuses a field it cannot type, naming it; nothing is shown as a guess"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse, naming the field"
  - "Fall back to text"
  - "No inference: declare every field"
recommended: "Refuse, naming the field"
answer: "Refuse, naming the field"
---

Question: what does the adapter do with a field of a row schema it cannot give a data type? It reads the Effect
Schema of a row and must say, for each field, a `DataType` (string, integer, decimal, timestamp, boolean, array,
struct) or a named value type found by the schema's identity (a SKU, money, an outcome). Some schemas do not say
enough: a plain string that holds a date, a number that is cents, a declaration it has never seen.

Answer: refuse, naming the field. Deriving returns either the full metadata or the list of the fields it could not
type, each with its reason. A test over every block that has a table fails until each such field is given a value
type or left out by name. "I chose; the agent recommended the same."

Rationale: nothing is ever shown as a guess, so a cents column cannot quietly appear as a plain number with a sum
under it. It costs a step when a field of a new kind is added to a row: the adapter is taught before the table
derives again. Rejected: falling back to text (tables always derive, but dates sort as text and cents read as a bare
number, and nobody is told); no inference, with every field declared by hand (nothing inferred wrongly, but it is
the hand-written column list again, one layer down).

Reverse: a new decision that makes an untyped field a string column; the refusal becomes a warning.
