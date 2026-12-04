---
type: Decision
title: "A long list in the new table is one scrolling list, with no numbered pages"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "One scrolling list"
  - "Numbered pages, as today"
  - "Pages when flat, scrolling when grouped"
recommended: "One scrolling list"
answer: "One scrolling list"
---

# A long list in the new table is one scrolling list, with no numbered pages

**Question.** How does a person move through a long list in the new data table? Its totals and nested groups cover
every filtered row, not a page. The Items page has numbered pages today (10 to 50 rows, "page 3 of 41") held in the
URL; with those, a group would be cut at each page break and a subtotal would not match the rows on screen. The
Signalt table and OSDK's are one scrolling list that loads rows as the person scrolls.

**Answer.** I chose One scrolling list. The agent recommended the same. The table is a single virtualised list that
loads more rows as the person scrolls, and the count of matching rows is always shown ("1,204 items"). The page
number leaves the URL; search, filters, sort, grouping and columns stay in it.

**Rationale.** Groups, subtotals and the totals row then describe the same rows the person can scroll to. Numbered
pages are familiar and a link can open one, but a grouped table would show a page's groups only or totals that
disagree with the rows in view. Pages when flat and scrolling when grouped changes nothing for today's use, and
costs two behaviours to build, test and explain. A link that opened "page 3" opens the top of the list once a list
moves to the new table; the goal that moves it says so. It leans the alchemy-domain packet's open question 42 (the
shape of a page) toward a cursor, which stays that packet's to answer.

**Reversal.** A new decision that restores numbered pages on a flat list; grouping is then switched off while
paging, or said to cover the page.
