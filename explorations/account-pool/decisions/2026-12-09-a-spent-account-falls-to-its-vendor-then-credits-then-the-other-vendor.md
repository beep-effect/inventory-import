---
type: Decision
title: "A spent account falls to its own vendor, then the Console credits, then the other vendor"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Same vendor, then credits, then other vendor"
  - "Same vendor and credits only, then wait"
  - "Plans only, credits by hand"
recommended: "Same vendor, then credits, then other vendor"
answer: "Same vendor, then credits, then other vendor"
---

Question: when the account a thread runs on is spent, what order does the thread fall through?

Answer: I chose same vendor, then credits, then the other vendor. The agent recommended the same.

A Claude thread tries the other three Claude plans, the one with the most weekly usage left first, then the four
Console credit keys, then the two ChatGPT plans. A ChatGPT thread tries the other ChatGPT plan, then the Claude
plans, then the credits.

Rationale: work never stops while any account has usage. A move between two accounts of a vendor keeps the session
where the instances share a home; a move across vendors, or onto the credits, hands over a summary. Waiting for a
reset inside one vendor keeps a thread's model and can pause work for hours. Keeping the credits for chosen work
leaves $800 a month unspent, as it has been.

Reverse: reorder or shorten the pool list in the manifest and enroll the machines again.
