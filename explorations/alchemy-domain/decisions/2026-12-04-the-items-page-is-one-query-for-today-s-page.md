---
type: Decision
title: "The Items page is one query for today's page"
date: 2026-12-04
state: answered
chose: orchestrator
asked: dialog
options:
  - "Today's page as one query"
  - "Cursor plus a total query"
recommended: "Today's page as one query"
answer: "Today's page as one query"
---

**Decision:** decision 42 of the frozen log, asked as move 4 opens: what answers the Items page? It sets the shape of
the `ItemsPage` query, and with it catalog-33, catalog-34, web-29, web-31, host-24 and tests-27 to tests-29.

**Answer:** today's page as one query. `ItemsPage` is a query that is not paged by cursor: given the page, the rows
per page, the sort, the filters and the search, it answers the rows, the total and the page count, all read at the
same moment from the rows `ItemRows` writes. The other option was Next and Previous by cursor, with the total from a
second query that could be read at another moment than the rows.

Answered in the dialog the implementation agent put up; the answer was given in that dialog, and is recorded as the
orchestrator's until Benjamin confirms it. The brief recommended the same.

**What it changes for the person:** nothing they would notice. "N of M items", the page numbers and the page count
stay as they are, and always agree with the rows on screen.
