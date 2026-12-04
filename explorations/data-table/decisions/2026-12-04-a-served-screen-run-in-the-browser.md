---
type: Decision
title: "The experiment ends with a served screen over the catalog's item rows, the query run in the browser"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A served screen, run in the browser"
  - "The same, and the server runs it too"
  - "A design only"
recommended: "A served screen, run in the browser"
answer: "A served screen, run in the browser"
---

Question: what must the scratchpad experiment `scratchpad/experiments/data-table` show before it counts as complete
and can graduate into packages? On 2026-12-04 it holds the OSDK port only: no screen, no test, an empty `index.ts`.

Answer: a served screen, run in the browser. A scratch screen (`bun run beep scratch serve`) shows a table derived
from the catalog's real item rows, with all five features working over rows held in the page: cell values, a faceted
filter with counts, sorting, a totals row and grouping. The query is data from the start, so that a server can run
it later, and no SQL is written in the experiment. Tests cover the derivation and the in-memory query. "I chose; the
agent recommended the same."

Rationale: the design is seen on screen before it is frozen, and the part that is new (deriving by matching, the
primitives, a query as data) is proved without re-doing the Items list's server paging. Rejected: the same with the
server running the query against D1 (it proves the hardest part early and roughly doubles the experiment, since
filter, group and aggregate must be compiled to SQL); a design only (fastest to a brief, with nothing seen on screen
before the design is frozen).

Reverse: a new decision that adds the server to the experiment, or that ends it at the design.
