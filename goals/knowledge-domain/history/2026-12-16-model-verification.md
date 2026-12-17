---
type: History
title: Verifying the Knowledge model
description: The API boundaries, eight transition proofs and the model lock for tests 52 through 54.
---

# Verifying the Knowledge model

Step 6 starts at `38e7080634`. The first hosted run starts with empty API declarations, the Step 5
aggregate without transition predicates and no model lock. Each test must show its missing behavior
before implementation.

On `1c27e8b174`, [test 52](https://github.com/beep-effect/inventory-import/actions/runs/49819055086/job/153497769668)
found an empty server command list. [Test 54](https://github.com/beep-effect/inventory-import/actions/runs/49819055086/job/153497769978)
found no committed Knowledge lock.

[Test 53](https://github.com/beep-effect/inventory-import/actions/runs/49819055086/job/153497769294)
reported four commands and no transition rules on the same revision. The prover also could not interpret
the literal helper or the JSON fingerprint implementation.

The proof treats `matchesRulingDigest` and `validatedProposalDigest` as pure functions. It checks signature
presence and key identity. The digest vectors and the command stories check actual fingerprinting,
including a ruling for a different submission of the same claim. The initial lock records the eight
transition expressions from source. Hosted Verify checks those expressions against the model.

On `f7eef82ba4`, [test 54](https://github.com/beep-effect/inventory-import/actions/runs/49827056260/job/153530728047)
timed out after 50 minutes. Verify runs command induction before searching sequences. To limit branching
in both runs, the solver treats seven more functions as pure. They select the current claim, check
correction dates and refutation targets, match probe targets, detect duplicate and contradictory
rechecks, and compare fresh probes with submitted ones. The command stories exercise those calculations.
The clearance rule still requires a single probe with both a holding answer and a matching target.
The solver checks that relationship for arbitrary consistent results of the helpers. It does not prove
the helpers' implementations. Only the clearance expression changed in the lock. Search depth stays at three.

On `31b059c0cc`, [test 53](https://github.com/beep-effect/inventory-import/actions/runs/49842939396/job/153582901220)
timed out checking reachability of a path the interpreter could not translate. The pinned prover also
marks a proof as bounded when it traverses an unbounded input collection. Such a result cannot pass
`Prove.proved`.

On 2026-12-16 Benjamin approved batching duplicate returns in one `ProposalRejected` event. The first
duplicate keeps the original `proposalId`. The `AlreadyPublished` origin carries the other IDs in
`additionalProposalIds` only when needed. Both replay and the review projection settle the entire batch.
An older event with no extra IDs still settles one proposal.

The two proof suites now share the explicit pure functions in `test/proofInputs.ts`. These include
collection lookups, updates, probe predicates and duplicate selection. The solver assumes those functions
are deterministic and return valid values. It checks the decisions and event transitions for arbitrary
consistent answers. It does not verify the collection algorithms themselves. Stories cover three matching
duplicates alongside nonmatching proposals, review counts, and decoding a single return from before batching.
Both agent rules now require a nonempty set of observations with every answer holding, as submission already
requires. Clearance also requires a match for the current blocker. The other six lock entries are unchanged.

On `c6b81698db`, [test 54](https://github.com/beep-effect/inventory-import/actions/runs/49847520460/job/153604665814)
reached sequence search and failed while displaying a map after a helper threw. A small reproduction
passed the empty collections through the pinned library's `lift` and `concretize` functions. The result
retained the Effect markers, but lookup, insertion and membership all failed because the copied roots
had lost their methods. Rendering the copied map then failed with `value is not iterable`. An absent
Option survived the same conversion. This reproduction exercised conversion only, without a solver run.

On 2026-12-16 Benjamin approved storing the two collections on first submission. Only `Unpublished`
permits absent `pending` and `ruled`. A read treats absence as empty, and existing populated collections
still decode. The first submission writes both. Published and withdrawn states keep their required
collections. The event formats are unchanged by this decision.

[Test 53](https://github.com/beep-effect/inventory-import/actions/runs/49847520460/job/153604666000)
finished on the same revision. The interpreter could not translate `Struct.pick` on three command
classes or a whole-state schema guard on withdrawal. Commands now name the fields copied into events.
The handlers and two affected lock entries use the schema's tag predicates on decoded states.

On `77942e1d98`, [test 53](https://github.com/beep-effect/inventory-import/actions/runs/49857921286/job/153636373153)
hit ten minutes while the solver checked a transition or state schema. The stack did not identify which
condition it was checking. The submission handler and shared agent rule now inspect the decoded
proposer's tag without validating the entire variant again. Test 53 uses the longer catalog proofs'
50-minute budget within the existing hour-long job. The eight locked expressions and the list of
assumed pure functions are unchanged. Hosted confirmation is pending.

On `a46d1f180d`, [Prove](https://github.com/beep-effect/inventory-import/actions/runs/49861993174/job/153650729696)
timed out after 50 minutes during the comparison with real command execution.
[Verify](https://github.com/beep-effect/inventory-import/actions/runs/49861993174/job/153650729866)
also timed out and reported a Z3 heap growth failure. The solver now sees the equality between the
expected and signed digests directly. Only the expected digest calculation remains opaque for this
comparison. Submission forwards the reason and private note through the existing field selector.
Two more pure functions read the unpublished collections, whose absent and populated cases the value
tests cover. Submission no longer reads the previous step identity before replacing it. Both suites
keep all eight locked rules and their time budgets. Hosted confirmation is pending.

On `37254b9`, [Prove](https://github.com/beep-effect/inventory-import/actions/runs/49873930739/job/153692657779)
and [Verify](https://github.com/beep-effect/inventory-import/actions/runs/49873930739/job/153692657875)
both timed out after 50 minutes in the induction query that looks for inputs on which a command records
an event. Neither stack named the command. The prover refines an opaque answer against the inputs to
the function. Each unpublished collection reader now receives only its own field, and the identifier
check receives only the review collections and the ID. The prover tries the person variant before
delegated submissions. A recheck must have a Changed correction before comparing the claim, still
after the repeated-challenge check. The eight locked rules, pure function list and search depth are
unchanged. Hosted confirmation is pending.

On `4769c3b`, [Prove](https://github.com/beep-effect/inventory-import/actions/runs/49886718548/job/153737652612)
timed out in induction. [Verify](https://github.com/beep-effect/inventory-import/actions/runs/49886718548/job/153737652462)
reached sequence search and timed out picking concrete inputs. Both ran for 50 minutes.

A single-core diagnostic capped at 90 seconds reached the prover's 4,096-path limit on SubmitProposal.
The interpreter resolves every pending field for an `in` test, including the dependency reason and
private note on a submission. The three ruling rules now recognize SubmitProposal by its command schema.
The lock records those three equivalent guards. All other commands still require the same person, admin
and signature checks. The trace also showed the withdrawal fold and recorded-time rule becoming opaque.
The pinned interpreter cannot read a map constructor default. Withdrawal now explicitly clears pending
proposals while retaining the last recorded time. Hosted confirmation is pending.

On `93c5a9df08`, [Verify](https://github.com/beep-effect/inventory-import/actions/runs/49909693538/job/153820473739)
timed out comparing symbolic command paths with real execution during induction. The earlier diagnostic
counted 1,095 paths through RejectProposal alone. Testing for the presence of a command field forces the
interpreter to pick a return reason before authorization. The three ruling handlers now supply their
action directly, with each action paired to its command type. The digest still covers the same fields.
Status checks now read the discriminator from the existing state vocabulary, and collection readers take
only the named field. Two lock expressions reflect the status comparisons. The eight obligations, pure
functions and depth of three are unchanged. Hosted confirmation is pending.

On `7e76907206`, [Prove](https://github.com/beep-effect/inventory-import/actions/runs/49920678892/job/153859429189)
reported more than 4,096 paths for each of the four commands. [Verify](https://github.com/beep-effect/inventory-import/actions/runs/49920678892/job/153859429120)
timed out in the same induction pass. A bounded single-core trace compared Node with the Vitest proof
project. On the first successful submission path, Vitest also chose the first support pointer and its
digest. Later paths chose individual probe variants. The same command under Node forwarded both lists
without looking inside them.

Alchemy recognizes a forwarded list by the identity of its schema. It imports the source with Node.
The proof and verification projects now let Node load the domain source too, so both loads share the
same schema objects. The extra list choices disappeared in the trace. The fast project, all eight
locked rules, the solver limits and the search depth are unchanged.
With tracing enabled and the original 4,096-path limit, scenario 53 passed locally in 54 seconds.

[Hosted Prove on 342a97df36](https://github.com/beep-effect/inventory-import/actions/runs/49931162260/job/153895879113)
passed in 95 seconds. A single-core trace of the separate model search recorded 990 failed replays,
zero successful replays and 94 undecided questions in 135 seconds. The pinned sampler supplied values
such as `C` for a step reference, an empty commit and a span with equal endpoints. The real schemas
rejected them. The solver also could not resolve some calls to pure functions over collections.

Benjamin chose in-memory command sequences for scenario 54. Alchemy still checks both APIs, the original
lock, all eight proof obligations and the exact assumptions. Its symbolic sequence budget and random walk
count are zero. The test requires exactly the two diagnostics for that omission. It does not claim a
successful symbolic search. A separate test runs all 64 ordered triples of the four commands on fresh
Knowledge hosts. It checks each prefix against a state table, including refusals, then attempts all four
commands as a viewer. This covers every ordering through depth three for one proposal and one step.
The fixtures narrow input coverage. The existing stories exercise other proposals, stale heads, invalid
signatures, corrections and duplicate settlement.

## Hosted results

[PR #2053](https://github.com/beep-effect/inventory-import/pull/2053) merged into `main` as `b3c25c3ac8`.
All 40 checks passed on `abf0cd37f5`. The hosted [check, test and build gate](https://github.com/beep-effect/inventory-import/actions/runs/49940826312/job/153940398014)
passed for the implementation through scenario 52. [Prove](https://github.com/beep-effect/inventory-import/actions/runs/49940826312/job/153929485350)
proved the eight transition rules for scenario 53 under the stated assumptions.
[Verify](https://github.com/beep-effect/inventory-import/actions/runs/49940826312/job/153929485310)
passed the lock and assumption checks for scenario 54, along with all 64 command triples and 256 viewer
attempts. The final test uses a table of expected outcomes for each state and command.
