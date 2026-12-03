---
type: History
title: Goal packets and questions over the document graph
description: How decisions join packets, which graph answers fail the documents check, and the product decision citation count.
---

# Goal packets and questions

`bun run beep docs packet goals/forms` lists the files under the goal, the decisions pointing at it or one of its
steps, and frozen logs cited by the SPEC or PLAN. The command resolves a frozen log against the decisions law's
inventory and prints its path once, including when a citation names an anchor. A decision in the goal's own folder
belongs to it by placement. For an external decision, the optional `decides` field accepts a goal, its numbered
step, or an exploration. [Benjamin chose one scalar target](../../../explorations/knowledge-format/decisions/2026-12-03-decides-names-one-target.md).

The documents check refuses a missing or disallowed decision target, and an active goal's SPEC or PLAN citing a
superseded decision. A replacement can leave its retired predecessor in the history of the packet.
`docs graph` prints the questions' actual answers, including the growing list of root product decisions with
goal citations. The expected answers for each question live on fixtures.

The corpus reader found 89 root product decisions. Of these, 22 had a resolved body link to a file or folder of a
goal. Eighteen cited the quality shortlist, two the redacted-audit plan, one the reference-grade plan and one the
forms SPEC. The other 67 had no such link. The old kit folder ruling directly settles forms step 7. Another forms
decision names a step in prose without linking it. [Benjamin chose to keep all 22 as written](../../../explorations/knowledge-format/decisions/2026-12-03-the-22-linked-product-decisions-stay-as-written.md).

## Verification

After integrating main at `5873c0e0f`, three fresh processes ran the whole documents check in 6.60, 4.54 and
6.89 seconds while other checks were running. The public graph command read 1,351 documents. Both invariant answers were empty, the inventory question returned
22 rows, and no decision carried `decides`. The public forms packet contained 13 paths, matching its 13 tracked files.
A fixture added an external deciding file, a numbered step, a whole registered frozen log with two different anchors,
an unrelated Note named DECISIONS.md and a body citation from a product decision. The packet contained each
member once. An unreadable goal file or potential decision failed the command before any partial list was printed.
