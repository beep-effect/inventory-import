---
type: History
title: The one-hit provenance and path rows
description: Source files whose comment ledgers held a single hit lost that hit, and the ledger key with it.
---

# The one-hit provenance and path rows

Twenty source files held one repository path in a comment, and nine held one mark of provenance. Each comment now
names the thing (a guide by its title, a function, a command) and keeps the reason. The matching keys left
`comment-paths.json` and `provenance.json`. A count only falls, and a file at zero with a key still listed fails, so
the keys went rather than the numbers.

Files with more than one hit, the test fixtures, and the decision pointers with `governs` stay. No decision file was
added: a citation of a frozen log or a round that has no file of its own was dropped, and the reason stayed.
Step 2 stays open until those rows are gone.
