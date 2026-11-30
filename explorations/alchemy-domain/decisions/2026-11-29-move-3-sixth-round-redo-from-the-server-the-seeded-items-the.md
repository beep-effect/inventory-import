---
type: Decision
title: "Move 3, sixth round: Redo from the server, the seeded items, the order of accepted fixes"
date: 2026-11-29
state: answered
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Q11. Once a person's undo history comes from the server (`MySteps`, catalog-13), what does Redo offer? | The same rule, the steps undone since the person's last new decision, read from the server, newest first, 50 a page; no Redo after a refresh; a new decision no longer empties it | "Same rule, from server" |
| Q13. How do the seeded organization's reference items arrive in the new model? | A seed step sends `CreateItem` through the server Api after the migrations; no reference items at move 3 | "Seed sends CreateItem" |
| Q12. Is accepting the same proposals in another order still a change? | Leave `accepted` and `reverted` unsorted at move 3 and sort only `edits`; sort them, so another order is no change | "Leave unsorted now" |

I chose; the agent recommended the same, all three. Q11: Redo survives a refresh and shows on another device, and a
redo is the undone step sent again as a new `DecideRow` or `DecideGroup`, so it never reaches rows another person put
back since; unblocks catalog-13, web-20 and web-23. Q13: the seed is written for the new model (decision 37), so each
reference item is an `Item` the import's "Already there" sees, and the other organization stays empty; unblocks
catalog-14's and catalog-15's seed, host-16 and tests-25. Q12: two people accepting the same fixes in another order
both record a change and the row is the later one's; `edits` alone is sorted; unblocks web-16's two lists. Rejected:
a Redo lost on refresh; a Redo that reaches older steps on rows changed since; reference rows with no item behind
them; widening "no change" now. Reverse: a new decision by him.
