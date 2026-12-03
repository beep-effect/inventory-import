---
type: Decision
title: "Sign-out erases what the browser kept for the person, and asks first when something has not reached the server"
date: 2026-12-03
state: answered
---

**Question (goal `redacted-audit`, step 1, ledger rows D1 to D5):** when a person signs out, should the browser erase
what it keeps for them? Sign-out kept 8 kinds of entry for each member and organization, 7 in localStorage and 1 in
IndexedDB: a broken-off upload's whole file and its progress, each unconfirmed import's decisions with undo and redo,
review presses not yet saved by the server, waiting rows, notices, take-back dismissals, and the Items assistant's
conversation. The app shows them only to the same member, but anyone on the same browser profile can read them in the
developer tools. No email, password or token is kept.

**Answer:** erase them at sign-out, and ask first only when something is not yet on the server. I chose; the agent
recommended the same (by dialog, 2026-12-03).

**What the person loses:** the undo and redo history of unconfirmed imports, the assistant's conversation with its
Undo and the columns it hid, and notices and dismissals (a dismissed take-back notice shows again). Each decision is
already on the server when it is made, so an unconfirmed import stays listed with Continue. A file that never reached
the server, or presses not yet sent, make sign-out ask first and name them ("1 file not uploaded, 3 decisions not
saved").

**Rejected:** keeping everything (a second person on the same profile reads the first person's file and prompts);
erasing only the file and the conversation; erasing all without asking (against "Leaving is safe" in
`docs/standards/saved-progress.md`).

**Where:** step 7 of [`redacted-audit`](../goals/redacted-audit/PLAN.md); `docs/standards/saved-progress.md` gains the
rule. The words of the question at sign-out are asked of me when the step builds it.

**Reverse:** sign-out stops erasing, and the standard says the entries stay.
