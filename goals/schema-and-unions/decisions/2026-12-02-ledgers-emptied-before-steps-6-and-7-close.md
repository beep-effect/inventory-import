---
type: Decision
title: "Steps 6 and 7 close only once the unions ledgers are gone"
date: 2026-12-02
state: answered
---

**Decision:** After the CLI's part 18, every census file had no `open` line and every lane's pull request had
merged. Even so, the `unions` ledgers still listed places the law counts:

- 3 in catalog-contract (lane f);
- 2 in catalog-web (lane k);
- 12 in 11 of the CLI's files (step 7);
- the kit's ledger (lane c) was an empty `{}` that was never deleted.

LANE.md calls a lane done only when its package's ledger lists none of its files. Step 11's close needs no
`ledgers/unions.json` left anywhere. Should steps 6 and 7 be marked done by the census now, or should these places move
first?

**Answer:** Move them first, in two pull requests through the gate: the CLI first, then catalog-contract and
catalog-web. The kit's empty ledger is deleted in one of them. Steps 6 and 7 are marked done in a docs pull request
that waits until the ledgers are gone. Benjamin delegated this decision to the orchestrator (night of 2026-12-02). The
orchestrator chose it, and the agent recommended the same.

**Why:** The census was one reading and the law is another, so a lane's census can be empty while its ledger is not.
A keep with a decision file is allowed only where the ledger can still be deleted. The CLI's six switches over oxc's
node words went to the law instead
([decision](../../../explorations/ideal-architecture/decisions/2026-12-02-a-switch-counts-only-declared-words.md)).
