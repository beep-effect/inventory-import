---
type: Decision
title: "A column the table's definition pins scrolls too where a screen cannot hold it"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Scrolls too, with the note"
  - "Drawn narrower there"
  - "Cap its resize"
recommended: "Scrolls too, with the note"
answer: "Scrolls too, with the note"
---

# A column the table's definition pins scrolls too where a screen cannot hold it

**Question.** A column the table's own definition pins (none on Items; String on the Every type table) can be
resized by a person up to 800 px. On a frame narrower than that it covers everything, and the other columns cannot
be scrolled clear. I decided that a person's pins scroll with the rest where a screen cannot hold them. What does
a definition's pinned column do?

**Answer.** I chose that it scrolls too, with the note. The agent recommended the same. The pins a person made are
let go first, then the definition's; each is named in the note, and each holds again on a wider screen.

**Rationale.** It is one rule for every pin, and no value is ever covered. Drawing the column narrower on that
screen keeps it held but may cut its values; capping its resize does not help a link opened on a narrower screen
than it was made on.

**Reversal.** A new decision that keeps a defined pin held; it is one rule (`heldInRoom`).
