---
type: Decision
title: "A row's primary key and title property are said in the adapter's derive options"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Required in the derive options"
  - "Annotations on the row schema"
  - "Relax the port: both optional"
recommended: "Required in the derive options"
answer: "Required in the derive options"
---

Question: the port's `ObjectType` requires a primary key and a title property (the field that identifies a row,
and the one that names it), and a row's Effect Schema says neither. Where does the adapter get them?

Answer: from its options, both required: `Metadata.fromSchema(row, kit, { primaryKey: "id", titleProperty: "name"
})`. Each is typed by the row's field names, so a misspelled field, or one left out by name, is a compile error.

Rationale: the adapter cannot guess them, and they are said once for a row's schema, not once for each table.
Rejected: annotations on the row schema, which every row would have to follow and whose absence is found only at
run time; relaxing the port so both are optional, which leaves a row's identity (selection, a React key, the cursor
of a page) without an answer in the later slices.

Reverse: the two options become optional and the adapter reads an annotation when one is absent.
