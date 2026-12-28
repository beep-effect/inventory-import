---
type: History
title: "The night's walks ran twice when one met a policy late"
description: "Why the walks took 306 s one night, what the library does with a policy it cannot read, and the walks before and after"
---

# The night's walks ran twice when one met a policy late

**The job went over.** On the night of 28 December "More walks over the whole model" (the walks) took 306 s, 279 of them
in the test, [run 52366632197](https://github.com/beep-effect/inventory-import/actions/runs/52366632197). The three
nights before took 163, 237 and 141 s. Only the seed differs from night to night.

**The search started again.** The library cannot read three of the model's policies. When a sequence meets one, the
library leaves that policy out and runs the whole search again (`ModelSearch.ts`, the loop around `pass`). The proofs are
kept, the walks are not. With the seed 20815 a walk first met one after about 2,950 of the 5,000. So nearly 3,000 walks
were thrown away.

**The walks now leave the three out before they start.** The library takes a list of where each handler was written, and
leaves out a policy that is not on it. The test makes that list from the model's own handlers, without the names in
`skippedCatalogPolicies`. A new policy is therefore still followed, and still fails the night when it cannot be read.

Seconds for the whole test on one workstation, by seed:

| Seed | Night of | Before | After |
| --- | --- | --- | --- |
| 20812 | 25 December | 203 | 218 |
| 20813 | 26 December | 236 | 214 |
| 20814 | 27 December | 211 | 215 |
| 20815 | 28 December | 352 | 225 |

On each seed both versions took the same 5,000 walks, wrote the same stories and gave the same result for every rule. The
time no longer hangs on when a walk meets a policy. About 100 of the seconds are proofs before the first walk.

**What did not work.** The library also starts over when a rule reads an instance's past after two sequences were taken
for one. `merge: false` prevents that, and changed nothing: 343 s on the seed 20815.
