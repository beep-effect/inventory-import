---
type: Decision
title: "Each of the thirteen data types drives its filters, its cell, every format that applies and its metrics"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "The 13 types, every format and metric"
  - "Bring the pruned types back too"
  - "As slice 2 has it"
recommended: "The 13 types, every format and metric"
answer: "The 13 types, every format and metric"
---

Question: what does each data type drive in the new table? Benjamin wrote that the table should have "more
specific filters, table cells, rendering options" and "support aggregation & more. Just like how I originally
defined the datatypes." His port defined about thirty property types and 22 value-format rules. The prune kept
thirteen types (Boolean, Byte, Short, Integer, Long, Float, Double, Decimal, String, Date, Timestamp, Array,
Struct) and all the format rules; slice 2's cells used a few of the formats and drew no aggregation.

Answer: the thirteen types, every format and metric. Each kept type gets its own filter operators, its own cell,
every rendering option of the port's value formats that applies to it (for a number: standard, fixed values,
currency, standard and custom unit, duration, scale, ratio, affix; the date and timestamp formats; a boolean's
words), choosable for a column, and its aggregations from the port's metrics policy. The types only Foundry holds
(attachment, cipher text, geo point and shape, marking, media reference, time series, vector) stay pruned until a
record here holds one. "I chose; the agent recommended the same."

Rationale: the port's policy tables already say which operators, formats and metrics a type admits; the table
reads them instead of a few hand-picked cases. Rejected: bringing the pruned types back now (each would be built
against a fixture only, since no record of this app holds one); leaving formats and aggregation to arrive where a
later slice needs them.

Reverse: a pruned type returns in its own decision when a record holds one; a format or metric is one entry of
the kit.
