---
type: History
title: The agents' path from a changed step to a ruling, audited
description: On 2026-12-26, a week into the month, the site held one accepted real proposal; what stopped agents from proposing, what the CLI and the guidance now do about it, and what is left.
---

# The agents' path from a changed step to a ruling, audited

## What the month showed

The December 26 audit found one real proposal, accepted December 21. The logs showed two device code requests
and two token requests on December 19. Grants last one hour without refresh. At `8f6a921ba0`, commits since
2026-12-19 00:14:37 UTC referenced 48 distinct goal steps in Advances trailers. The 14 active plans had 44 open
rows out of 103. These counts do not establish how many waits changed or warranted a proposal.

The hourly recheck recorded 143 summaries through December 25 at 23:30 CST, all with zero challenges. There
were 25 missing hourly slots from December 22 at 14:30 through December 23 at 16:30 CST. The summaries alone
cannot establish continuous coverage.

## Gaps an agent encountered or could encounter

Read from the code and the pages at `8f6a921ba0`:

| Gap | Evidence | Now |
| --- | --- | --- |
| Nothing told an agent to consider a proposal | No page outside this goal, its exploration and the commands page named the CLI | `CLAUDE.md` and `goals/README.md` link [the guide](../../../docs/knowledge-proposals.md) at the moment a step changes |
| No command asked for a grant | The CLI read `KNOWLEDGE_TOKEN` only; the device flow was a paragraph of step 1's history | `--sign-in` on the three calls runs the device flow, prints the link and code, and keeps the grant in memory for that run |
| A missing or expired grant gave no next step | "KNOWLEDGE_TOKEN is not set or cannot be read." and a bare `UnreadableGrant` | Each refusal the routes name is followed by what to do |
| No complete claim to copy | The help's example ended in `...` | `example-proposal` prints one, encoded by the route's own schema |
| Mistakes showed only after a grant was spent | No local check | `check-proposal` names every problem it can see; `propose` runs it before it asks anybody |
| Nothing said where the claim went | `propose` printed an id and a digest | It also names the page where Benjamin rules, and the guide says how to read the outcome |

## Who can clear a wait

The recheck treated a finished goal as evidence that a particular step was done. An agent could also propose a
first clearance with any passing probe. The [six reason codes](../../../explorations/federated-knowledge/decisions/2026-12-09-the-pilot-starts-with-six-reason-codes.md)
reserve waits on a step and waits on Benjamin for his own proposal. The domain now requires the in-person
administrator for those clearances. The CLI checks the proposed reason before asking for a grant. Only the site
can compare it with the published blocker.

## What was checked

Offline CLI tests used the real proposal and read routes in process with stand-ins for device authorization and
token exchange. They covered approval after a wait and a `slow_down`, denial, expiry, one scope per run, keeping
the grant and device secret out of output and files, and stopping an invalid claim before asking for approval.
The live site's public discovery document advertised both endpoints, the device grant and both Knowledge scopes.

Domain tests covered first submissions, changes, refutations, rechecks and acceptance of older pending proposals.
For a backdated clearance the domain checks the blocker in force at the proposed start as well as the current
blocker and the revision being refuted. The command proofs and model verification passed with the clearance
predicate listed as a pure input. The story tests exercise the predicate itself. Five projection tests passed on
a disposable D1 database.

## Not checked

- `--sign-in` against the month's site. Its requests follow the device flow that
  `apps/inventory/cli/src/commands/Auth/AuthTrialDevice.command.ts` ran on staging. The first real run needs Benjamin.
- Whether agents propose more. Step 2 reads that on 2027-01-18.

## Left open

- **No read answers a step's `head`.** An agent counts the step's `Accepted` entries in `list-my-proposals`. That count
  leaves out a clearance the hourly recheck proposed and Benjamin accepted, and it breaks once agents stop sharing one
  client and member. The guide sends the agent to Benjamin then. Adding the revision to the work-item answer would end
  this, and changes the contract.
- **Each run costs one approval**, so a proposal and a later look at its outcome cost two. A grant kept between runs
  would have to be stored somewhere, which this change does not do.
- **The month's checkout keeps its own version.** The CLI runs from the agent's checkout and calls routes that did not
  change. The running recheck and submission rules remain the old ones until the site is updated. The audit left
  the month checkout, service and store alone.
