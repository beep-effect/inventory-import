---
type: Decision
title: "Text sorts in the person's language: case and accents ignored, digits as numbers"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "The person's language"
  - "Ignore case only, as Items today"
  - "Exactly as stored"
recommended: "The person's language"
answer: "The person's language"
---

# Text sorts in the person's language: case and accents ignored, digits as numbers

**Question.** How does the new data table order text when a person sorts a text column? The Items page compares
ignoring ASCII case only (SQLite's NOCASE): "Árbol" sorts after "zinc", and "Item 10" before "Item 2". The app's
first other language is Spanish.

**Answer.** I chose The person's language. The agent recommended the same. Text is compared by the collation of the
person's language, ignoring case and accents, with digits read as numbers: "Árbol" beside "arbol", "Item 2" before
"Item 10", ñ after n in Spanish. It holds for the lists held in the browser: the experiment, then People, Result
and Match. How the Items page's SQL reaches the same order is asked in its own goal; until then Items keeps NOCASE.

**Rationale.** An alphabetical list reads as a person of that language expects. Ignoring case only would make every
table order text as the SQL does today, with accented words after z and numbers inside text compared character by
character. The order exactly as stored puts capitals before lowercase. Two rows whose text compares equal keep the
order they had, so a sort is stable.

**Reversal.** A new decision that names the other comparison; it is one function of the interpreter.
