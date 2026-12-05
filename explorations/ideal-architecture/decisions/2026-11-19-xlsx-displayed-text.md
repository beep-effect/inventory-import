---
type: Decision
title: "Which Excel number formats have displayed text"
date: 2026-11-19
state: answered
chose: benjamin
asked: dialog
options:
  - "Dates and times, zero-padding and one plain number pattern"
  - "Dates and zero-padding only"
  - "Every format Excel has"
recommended: "Dates and times, zero-padding and one plain number pattern"
answer: "Dates and times, zero-padding and one plain number pattern"
governs:
  - packages/foundation/modeling/xlsx/src/internal/numberFormat.ts
---

The workbook reader renders dates and times, zero-padding, and a number pattern with optional thousands separators,
fixed decimals, a percent sign, and literal prefixes or suffixes. For other formats the reader preserves the cell
value and records a note naming the unsupported format.

Benjamin chose this scope in the workbook exploration. It preserves the displayed values in the workbook fixtures,
including currency amounts and zero-padded identifiers. [Recorded answer](../DECISIONS.md#2026-11-19--xlsx-displayed-text-x3) · [Workbook brief](../BRIEF-xlsx.md#x3-for-which-number-formats-is-the-displayed-text-worked-out)
