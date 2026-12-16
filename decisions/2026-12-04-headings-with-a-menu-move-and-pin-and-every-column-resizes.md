---
type: Decision
title: "Headings with a menu gain Move and Pin, and every column of the view can be resized"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Menu headings; all resize"
  - "Every heading gets a menu"
  - "Sortable headings only"
recommended: "Menu headings; all resize"
answer: "Menu headings; all resize"
---

# Headings with a menu gain Move and Pin, and every column of the view can be resized

**Question.** The new table lets a person move, pin and resize a column. Which headings gain Move left, Move right
and Pin, and which columns can be resized?

**Answer.** I chose that only headings that already have a menu gain the entries, and every column of the view can
be resized. The agent recommended the same. Tags, Dimensions and Vendors stay plain labels; their columns are moved
by the grip in the View list.

**Rationale.** Plain headings stay plain, as I decided for them, and the resize handle is invisible at rest, so no
heading's look changes. A menu on every heading would turn three labels into buttons. Limiting all three to
sortable columns would leave Active and the list columns unable to move, pin or resize.

**Reversal.** A new decision that gives plain headings a menu; it is two rules (`movesWithItsMenu`, `resizable`).
