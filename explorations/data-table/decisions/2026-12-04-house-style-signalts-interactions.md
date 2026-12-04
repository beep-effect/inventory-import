---
type: Decision
title: "The table wears the house style and takes Signalt's interactions"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "House style, Signalt's interactions"
  - "Signalt's look, through new tokens"
  - "Signalt's styles as they are"
recommended: "House style, Signalt's interactions"
answer: "House style, Signalt's interactions"
---

Question: whose look does the new table wear? The house style (`docs/ui.md`) is quiet chrome, a hairline grid and
the theme's tokens only, and `bun run check` refuses a hex colour or a raw button in a package. The Signalt table
ships its own stylesheet and font and is denser ([report 06](../research/06-the-signalt-table-seen.md)).

Answer: the house style, with Signalt's interactions. What Signalt does is taken: a column menu that sorts, filters,
moves and hides, a Calculate totals row, coverage under a heading, type icons, drag select. It is drawn with the
installed `@inventory/ui` components and the theme's tokens. "I chose; the agent recommended the same."

Rationale: the table graduates without an exception to any check, and the Items page keeps looking like the rest of
the app. Rejected: Signalt's look through new table tokens (the reference's density in both themes, with a theme
that grows and a table section of `docs/ui.md` to keep); Signalt's stylesheet as it is (closest to the reference
with the least design work, but it needs an exception to the tokens-only law and does not follow the app's theme).

Reverse: a new decision that adds table tokens to the theme, or that grants the exception for Signalt's stylesheet.
