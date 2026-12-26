---
type: History
title: The agents' path from a changed step to a ruling, audited
description: On 2026-12-26, a week into the month, the site held one accepted real proposal; what stopped agents from proposing, what the CLI and the guidance now do about it, and what is left.
---

# The agents' path from a changed step to a ruling, audited

## What the month showed

As of 2026-12-25, as the thread that ordered this work reported it: one real proposal, accepted; two device grants,
both from 2026-12-19; grants that end after an hour with no refresh. The store was not read again for this audit.

## What stopped an agent

Read from the code and the pages at `8f6a921ba0`:

| Gap | Evidence | Now |
| --- | --- | --- |
| Nothing told an agent to consider a proposal | No page outside this goal, its exploration and the commands page named the CLI | `CLAUDE.md` and `goals/README.md` link [the guide](../../../docs/knowledge-proposals.md) at the moment a step changes |
| No command asked for a grant | The CLI read `KNOWLEDGE_TOKEN` only; the device flow was a paragraph of step 1's history | `--sign-in` on the three calls runs the device flow, prints the link and code, and keeps the grant in memory for that run |
| A missing or expired grant gave no next step | "KNOWLEDGE_TOKEN is not set or cannot be read." and a bare `UnreadableGrant` | Each refusal the routes name is followed by what to do |
| No complete claim to copy | The help's example ended in `...` | `example-proposal` prints one, encoded by the route's own schema |
| Mistakes showed only after a grant was spent | No local check | `check-proposal` names every problem it can see; `propose` runs it before it asks anybody |
| Nothing said where the claim went | `propose` printed an id and a digest | It also names the page where Benjamin rules, and the guide says how to read the outcome |

## What was checked

The CLI's tests, offline, against the real routes in process and a stand-in for the two sign-in routes: approval after
a wait and a `slow_down`, denial, expiry, one scope for each run, neither secret printed, nothing written, and an
unready claim that asks nobody. The package's type-check and lint passed.

## Not checked

- `--sign-in` against the month's site or any running site. Its requests follow the device flow that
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
  change, so the site needs no update for this.
