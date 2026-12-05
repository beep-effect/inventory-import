---
type: Decision
title: "A table's definition is a schema, with the builder kept on top"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A schema, with the builder kept on top"
  - "Annotations only"
  - "Keep the builder; decide at graduation"
  - "A schema, and stored tables now"
recommended: "A schema, with the builder kept on top"
answer: "A schema, with the builder kept on top"
---

Question: Benjamin asked how far a table's definition can be made serializable, so a table could be saved in a
database or defined by annotations on a view's schema. The Items definition is builder calls: most of what they
take is already a schema value (the columns and their order, labels, `ColumnLayout`, `ValueFormat`,
`FormatParameters`, `TableKeep`), and the rest is inline functions (five cell overrides, one words lookup, two
derived readers). Should the definition become data?

Answer: a schema, with the builder kept on top. One `TableDefinition` schema holds a table's columns in order,
their labels, opening widths and pins, each column's format and the parameters it may use, and where the table's
state is kept. A cell is referred to by a name registered in the kit, as a value type is found by its schema's
identity; a definition that names a cell the kit lacks is refused, naming the column. The builder stays as the typed
way to write a definition. A reader builds a schema's default definition from annotations on a view's row schema,
so a table can be defined where its rows are. Nothing is stored in a database in the experiment. "I chose; the
agent recommended the same."

Rationale: the query and the view are already data with a codec, so the definition is the last part of a table
that is code, and storing one later is a JSON column and nothing new in the table. The builder keeps the compile
time check that a column is one of the row's names, and one row schema can still have a second table (a picker).
Rejected: annotations only (one schema would have one table); keeping the builder and deciding at graduation
(stored definitions and annotation-defined tables wait); a schema with stored tables built now (the saved views the
brief leaves out, which widens the exploration).

Reverse: the definition goes back to builder calls with inline functions; the schema and the annotation reader are
their own files and the query, the view and the kit do not depend on them.
