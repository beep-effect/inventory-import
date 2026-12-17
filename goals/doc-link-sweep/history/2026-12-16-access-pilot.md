---
type: History
title: Access documentation pilot
description: Coverage, review disagreements and corrections for the first full reading of the access domain.
---

# Access documentation pilot

[Step 1](https://github.com/beep-effect/inventory-import/pull/1984) merged with its hosted CLI
checks passing. The [fixture cases](2026-12-16-review-receipts.md) cover interrupted reads and
invalidation. The pilot uses the [full inventory command](../../../docs/agents.md) on the workstation.
[Subscription selection](https://github.com/beep-effect/inventory-import/pull/2006) let the review
resume after 419 paired verdicts without using API credits.

## Before edits

At `e835f39417`, 132 batches covered 687 items in 130 files with no exclusions. The resumed
pass took 73 minutes 40 seconds. It made 214 calls and reused 50 readings with matching evidence.
Both readers requested edits on 331 items, left 285 standalone, kept 18 and exempted 10.
They differed on 43 items, 41 between Edit and Standalone and two between Edit and Keep.
The report left 374 open and escalated none.

The local copy of the report at `.data/docs/baseline-e835/report.json` preserves both verdicts
and reasons per item. Its SHA-256 is `8a66eba31678910278d3363e584915c10942f78c5dd4435d50c7bb1864a129b4`.

## Corrections awaiting verification

The first edit adds 92 missing directions for 46 schema and encoded input pairs. It preserves
existing pairs. Other links lead from decisions to their checks, events to state changes, delivery
tests to their mailbox and proofs to the decisions under test. The edit incorporates the queries
and in-memory stores added by the time main reached `4f77eb8876`. The earlier report does not
cover those additions. Both readers must check new and changed evidence before closure.

## First verification checkpoint

[PR #2024](https://github.com/beep-effect/inventory-import/pull/2024) passed all four required
checks on `c57a3053b6`, including the aggregate build after the documentation laws passed.
The reread stopped with exit 130 after saving 21 readings. Of 69 paired items, 35 were Keep,
26 Standalone, six Edit and two split. Eight more items had one reading. This checkpoint
cannot certify package coverage.

Two items had three consecutive unresolved pairs. Benjamin chose to link the AccessMemoryRef
re-export to AccessMemoryState and explain how SeedAccount derives MemoryAccount's lookup key.
The existing link to MemoryAccount.Encoded stays in place. These edits and the six other
open items in this checkpoint need fresh readings.

## Escalations on 008b409aef

Both readers accepted the AccessMemoryRef and MemoryAccount corrections. For the rest of this pilot,
Benjamin authorized accepting a unanimous request after three unresolved rounds when the target is
verified and the link explains a distinct relationship. Record each case and refer splits or ambiguous
requests to Benjamin. Each correction still needs two fresh readings.

| Block | Decision and evidence |
| --- | --- |
| newestTrail | Both readers requested trailPage. It caps the merged result at 500 lines, while ownLinesToRead sets the input size. Link the limit back to the merge as well. |
| Actor | Link the agent field to AgentRun and the operator field to OperatorPresence, the two schemas used by the constructor. |
| AdminSession | Link StorageUnavailable, the third error in the operator middleware's union. |
| Operator | Link UserId and clarify that Operator.Encoded describes the account identifier before decoding. |
| Session | Link StorageUnavailable to distinguish a failed lookup from a missing session. |
| Member | Link MemberState.State, the three cases used by the aggregate. |
| HeldRole | The readers split. Benjamin chose to link roleHeld in Details for the derivation and retain HeldRole.Encoded for representation. |
| MemberJoined.evolve | Link the Absent guard and the In state the event constructs. |
| MemberRemoved.evolve | Link the In guard and the Removed state that retains the identifiers. |
| Organization.state header | Both readers requested the rule behind the minimum administrator count. Link AnOrganizationKeepsAnAdmin where the header states the requirement. |
| Founded | Both readers requested the same invariant for a different reason. The schema accepts zero, but AnOrganizationKeepsAnAdmin requires at least one admin after founding. Keep Founded.Encoded first. |
| OrganizationEvent | Both readers requested links from the payload descriptions to the four event schemas. Verified the cases against the union and their fields. Preserve OrganizationEvent.Encoded for the combined representation. |
| JoinCounted.evolve | The readers split. Benjamin chose an inline link to OrganizationState.Founded for the guard and kept the Event reference for the join payload. |
| LeaveCounted.evolve | The readers split. Benjamin chose the same state link for the removal guard and retained the Event reference for the departure payload. |
| RoleChangeCounted.evolve | The readers split. Benjamin chose to link OrganizationState.Founded for the same guard as joining and leaving, preserving Event for the payload. |
| GroupStore header | Both readers requested the imported Team and DefinedRole types. The header distinguishes grouping members from assigning permissions. |
| addTeamMember | Both readers requested separate purposes for GroupNotFound and TeamMemberRefused. The lookup checks organization membership and the store checks for a sign-in account. |
| AdminCandidate | Both readers requested the keepsAnAdmin rule that uses the candidate fields. Keep AdminCandidate.Encoded for their representation. |
| MemberRowStoreMemory | Both readers requested the service and state links. The layer provides MemberRowStore over MemberRowsMemory and writeOnce explains replay. |
| MemberRowStoreShape.write | Both readers requested adoptable. Link that shared check where the write contract describes how removal or a different account prevents row adoption. |
| renameTeam | The readers split. Benjamin chose “for the replacement name” because RenameTeam carries only the name. The handler receives the team ID separately. |
| MemberRowsLive | Both readers requested a link to MemberRowStore. The layer connects the MemberRows projection to that service. Keep writeOf for the conversion from input to write. |
| MembershipRefusal | Both readers requested a link to openAdding. Both opening functions return MembershipRefusal in their error channel. Keep the openMembership reference for the order of checks. |
| roleHeld | Both readers requested the In case. The getter reads the role in that state and returns "none" otherwise. |
| MemberEvent | Both readers requested links to the role change and removal cases. Verified all three event schemas against the union and preserved MemberEvent.Encoded. |
| Founding | Both readers requested links to the three records read by the decision. The organization, first admin and account claim use distinct keys. |
| AddingMember | The readers split. Benjamin chose links to Organization, Member and MemberAccount. Distinguish the member and sender keys, explain when both read the same state, and keep AddMember.decide for the checks and events. |
| Access.model header | Both readers requested MemberRows. The link identifies the projection that writes the rows the two queries read. |
| AccessHandlers | Both readers requested MemberRows, People and AuditTrail. The layer combines their three live implementations. Keep AccessModelPorts for the stores they require. |
| isAdminIn | Both readers requested In. The predicate checks that state before testing for the admin role. |

## Merge and pending reread

[PR #2024](https://github.com/beep-effect/inventory-import/pull/2024) merged as `79abad4a64`.
All 36 hosted checks passed on `cbb0253b49`, including the documentation laws. The Access
domain tree is identical at both commits.

The previous reread on `0a2ee2abae` stopped after 6 minutes 14 seconds because reader two
did not return one verdict per item for `AccessAdmin.api.ts`. The five saved readings from
that revision remain available for reuse where the evidence matches. The pilot remains open
until both readers cover the final inventory and all findings are resolved.

## Follow-up edits awaiting both readers

The last saved pair for each batch identified 28 potential edits in 15 modules whose source
still matched the reading. Those readings are leads for the next pass. A destination may
have changed even when the source stayed the same.

The edits connect the memory stores to their readers, the membership commands to their inputs,
and the organization checks to the state they inspect. The removal handler now explains that
either a missing team or a missing person can produce `GroupNotFound`.

The people query links to the returned `Person` record. Keep `ConsistencyTimeout` in code
format here. The port imports it from the model library. The similarly named
[client schema](../../../packages/client/src/ConsistencyTimeout.schema.ts) recognizes the
error across package boundaries and is a separate declaration.

## Interrupted verification on the merged source

On `cbb0253b49`, the full-inventory command started at 17:07:54 UTC and stopped after
3 minutes 7 seconds. The workstation's memory manager ended the process at 12,276 MiB
resident memory. The command exited with status 137, saved no new readings and left a
pending report. The last saved response for `AccessAdmin.api.ts` still needs a second reader.

## Receipt recovery checkpoint

The baseline audit compared all 687 block hashes with the original Git blobs at
`e835f39417` using the recorded UTF-16 ranges. It also checked 168 distinct source and
destination files and matched both verdicts on each item to the original ballots.

The review worktree's `.data/docs/access-checkpoint-cbb0253.tar.gz` contains the baseline,
138 batch histories, the pending report and the interrupted run log. Each archived file
matched the saved bytes on readback. The archive's SHA-256 is
`a81b79d49371742a2e7476e28c656d9534c41ffae130490b454c47c021268f21`.

Across revisions, 289 input fingerprints have two readings and three have only one.
A later reading superseded the partial batch for `AccessState.memory.ts`. The latest saved
batches for `MemberRowStore.memory.ts` (23 items) and `AccessAdmin.api.ts` (two items)
each have one reader. Resume the full inventory so that changed sources and destinations
receive fresh pairs. Historical counts cannot establish coverage of the final revision.

## Access verification

[The companion law](../../doc-link-law/SPEC.md) has met its acceptance criteria.
[PR #2064](https://github.com/beep-effect/inventory-import/pull/2064) follows up on the merged pilot.
Before starting step 3, reconcile the final inventory with both readers' verdicts on every item,
including decisions to leave documentation unchanged.

## Reread on 4e00415b54

Both readers requested the same target after three unresolved rounds for each of these blocks.

| Block | Verified purpose |
| --- | --- |
| emptyTable | Link AccessMemoryState because its four tables use this constructor and decoding default. |
| AccessMemoryRef | Link AccessMemoryState because the service shares one reference to that state across the in-memory implementations. |
| MemberRowsMemory | Link MemberRowsState for the rows, lines and marks a test reads through the service reference. |

The readers split on the operator restriction in `Founding` after the three aggregate links were added.
Benjamin chose to link `TheFounderIsNotTheOperator` inline because it compares the operator's user ID
with the proposed first admin's. The three record links and the reference to `FoundOrganization.decide`
remain in place.

The subscription reached its weekly limit after 29 minutes 55 seconds. The run saved 80 readings
on this revision and left the report incomplete. The next reader resumed from those receipts on
the same commit.

Both readers asked for links from `AuditTrailStore` to its query interface and activity entries,
from the organization overview to its admin invariant, and from the projection to the event
position and the store that writes it once. On three earlier-round splits, the edits point from
the account overview to the claim rule and both events, from the groups overview to the team
and role types, and from `joinedRow` to the adoption check. All targets resolved in a focused
TypeScript check. These edits still need independent readings.

The next run saved 18 more readings in 12 minutes 5 seconds. Reader 1 returned an invalid set of
verdicts for a batch in `PeopleStore.port.ts`. The loop rejected it and resumed from 98 saved
readings on the same revision. The rejected response contributes no verdicts.

After three unresolved rounds on `SetRoleWrite`, both readers requested a link to `lineFor`.
Its Details now separate the candidate `RoleLine` for each prior role from the selection made
when the write lands. The link to `SetRoleWrite.Encoded` still describes the representation.
Other paired findings covered the founding write, command routing, removal and lookup errors,
the query handler, the founding reads and the in-memory list.

The retry on the same revision stopped after 5 minutes 19 seconds. Both readers had covered
the first 24 items in `PeopleStore.port.ts`, but reader 1 again returned an invalid ballot
for the next batch. The saved count stayed at 98. The report remains incomplete.

## Review of d691d255a6

[PR #2064](https://github.com/beep-effect/inventory-import/pull/2064) merged as `08494daa26`.
All four required checks passed on `d691d255a6`, including the build rollup. The documentation
laws also passed after the lead for `MemoryMembership` was restored. The merge added
`MemberAct.rules.ts` and changed `People.handler.ts` relative to the reviewed head, so the
branch receipts alone cannot certify the merged inventory.

After three unresolved rounds both readers asked to link the result of decoding `SeedAccount`
to `MemoryAccount`, which checks the lookup key. The existing `SeedAccount.Encoded` link
still describes the input. An earlier-round split on `ChangingRole` led to links to the
organization and member records, preserving the explanation of a self-change.

After three rounds the readers split on `MemoryMembership.toAdminCandidate`. Benjamin chose
to link `AdminCandidate` inline so the description identifies the record the last-admin rule
checks for role and sign-in eligibility. The method already imports that record.

The reread of `d691d255a6` saved 43 individual readings in 19 minutes 4 seconds before
interruption. One reader wanted the private `lineOf` comment to explain why replay produces
the same ID. The other found the implementation sufficient. The comment now links to
`lineIdOf`, which derives the ID from the event stream and sequence. The resumed review
still needs to cover the final tree.

The next 12 minutes 23 seconds brought the count to 62 readings on that revision.
Reader 1 returned an invalid ballot for the next batch of `PeopleStore.port.ts`.
The CLI rejected it, so it contributes no review round. The valid pairs disagreed
on the two membership rejections and the headers of `PeopleList.memory.ts` and
`PeopleStore.port.ts`. The edits identify the session, the absent and removed states,
the projection's in-memory store and the service that writes the audit line.

## Review of ccb33e7934

[PR #2077](https://github.com/beep-effect/inventory-import/pull/2077) passed 26 hosted checks
and merged as `796d008c4c`. It told each reader which IDs to return for split files.
[PR #2074](https://github.com/beep-effect/inventory-import/pull/2074) incorporated that change,
passed 29 hosted checks and merged as `4502208453`. The Access domain files matched the
checked head. Both readers returned all 24 verdicts for the first part of `PeopleStore.port.ts`
and all three for the second. They disagreed on the link from removal to the last-admin rule.

The first run saved 51 individual readings in 25 minutes 57 seconds before exit 143.
The two readers agreed after three unresolved rounds that `AddedUnderAnotherId` should
link to `MemberIdTaken`. The first refusal supplies the ID to retry. The second explains
why that retry fails if the member was removed. The existing `AlreadyMember` reference
covers the separate case of a different role. Both readers also asked to link the
`openAdding` permission check from `AddMember.decide` after three rounds.

One reader also requested inline links to the three refusals in `AddMember.decide`.
Benjamin chose all three alongside `openAdding`. The links distinguish a role mismatch
(`AlreadyMember`), an unavailable ID (`MemberIdTaken`) and an account held under another
ID (`AddedUnderAnotherId`). The two existing references still cover `Decided` and `Refusal`.

The resumed run on `ccb33e7934` took 37 minutes 48 seconds and made 137 reader calls.
Both readers covered all 765 items in 148 batches across 145 files, with no excluded files.
Of the 62 open items, only the two AddMember blocks above reached escalation.
[PR #2079](https://github.com/beep-effect/inventory-import/pull/2079) addresses the 62 items,
including the test fixtures and proof reports. The result on the earlier revision records
coverage, not acceptance of these edits. The edited blocks still need both readers.

On `718215ec22`, the readers split after three rounds on `ChangeRole.decide`. One found
`Decided` sufficient. Benjamin chose inline links to both events. The member records
`RoleChanged.Event` to set the role. The organization records `RoleChangeCounted.Event`
to adjust its admin count. The references to `Decided` and `Refusal` remain.

The first pass on `718215ec22` saved 163 readings before exit 143. The resume took
6 minutes 12 seconds and made five more calls. The report covered 765 distinct items
in 148 batches across 145 files. Both ballots matched the item IDs in every batch.
Of 21 open findings, only `ChangeRole.decide` reached three rounds. The last pair
split on `notProved`. Its new link points to `decisionFailures` because a report can
have problems even when every individual rule is proved. The edits await rereading.

On `7fa7cd3b4d`, all four required checks passed after a timeout retry. The readers
saved 56 readings before an incomplete ballot stopped the run and another 68 before
the restart. The final resume took 8 minutes 27 seconds and made 14 calls. Both
ballots matched every item ID in all 148 batches covering 765 distinct items.
Ten findings remained open. None reached three rounds.

Both readers wanted the member state that accepts a role change and the model whose
queries the API test lists. On the other eight blocks the readers split. The edits
identify the proved relation and searched invariants, the link state that ends a
membership, the claim state a release can leave unchanged, the founding check for
routing writes, the audit and person records, the founding view and the three
handlers exercised by the model test. These edits still need both readers.

All 28 hosted checks passed on `16d1bb30d4`. The reread took 27 minutes 33 seconds
and made 82 calls. Both ballots matched the item IDs in all 148 batches covering
765 distinct items. The previous ten findings cleared. Seven other blocks remained
open, none at three rounds. Both readers wanted the account link state on `userOf`.
On the six splits, the edits link the layer's output, the in-memory ports, the
shared reference and the admins of both test organizations. The membership re-export
describes the three states directly because re-exporting `MembershipLink` does not
bind it locally and an import used only in prose failed CI on PR #2064.

[PR #2079](https://github.com/beep-effect/inventory-import/pull/2079) merged
as `489eef26e1` after the required checks passed on `34cd3a714b`. The subsequent
[preview cleanup](https://github.com/beep-effect/inventory-import/actions/runs/49977782327/job/154051324043)
failed. The full reread took 26 minutes 49 seconds and made 68 calls. Both
ballots covered the same 765 distinct items in 148 batches. The previous
seven findings cleared. Eight other blocks remained open, none escalated.

Both readers wanted the account link state on `isLinkedTo`. The seven splits
concerned stored removal before founding, proved rule kinds, the list after
an add, the three tagged write outcomes, the people named in the story
header, the unfounded organization and Priya's missing account. The follow-up
links these on top of `c46ee6a8fd`, which also changed the removal handler
and added a port. The next full inventory must include those changes.

[PR #2105](https://github.com/beep-effect/inventory-import/pull/2105) merged as
`8d446f49d0` with all four required checks passing. CodeRabbit reported a usage
cap and gave no review. The local documentation-link law passed all 236 tasks
on `48157df8be`. Its access-domain tree matches the merge. The full reread took
23 minutes 11 seconds and made 58 calls. Both ballots covered all 777 distinct
items across 149 batches. All eight previous findings cleared.

Seventeen other blocks remained open, none escalated. Both readers requested
links in five blocks for held directory changes, two stored handlers and eight
fixture descriptions. On the two splits the follow-up links the account state
in the membership row and the four refusals in the add stories. These edits
still need independent verification.

On [PR #2115](https://github.com/beep-effect/inventory-import/pull/2115),
all four required checks passed on `8aa86cd540`. The local documentation-link
law passed all 236 tasks. The reread took 21 minutes 39 seconds and made
54 calls. Both readers covered the same 777 items in 149 batches. All 17
previous findings cleared. One new split remained, with no escalation.

One reader found the link to the encoded seed sufficient. The other wanted
the details to explain where the tables and normalized keys come from.
The follow-up links the table definitions in `AccessMemoryState` and the
email key derivation in `SeedAccount`, keeping the encoded link. Both
symbols were already in scope. This edit still needs independent review.

## Closed inventory on 2026-12-17

The seed correction landed on the branch of [PR #2115](https://github.com/beep-effect/inventory-import/pull/2115)
at `0717899161a9005718ffa392f895a525e1d51bb9`. The local documentation-link law
passed all 236 tasks. A browser test timed out waiting for the second account
menu. The [retry](https://github.com/beep-effect/inventory-import/actions/runs/49998631927/job/154136218109)
and [aggregate check](https://github.com/beep-effect/inventory-import/actions/runs/49998631927/job/154139962316)
passed without edits. All four required checks passed.

After a subscription limit interrupted the first attempt, the full inventory
resumed on the same commit. It took 9 minutes 27 seconds and made 18 reader
calls. Both readers accepted the seed correction. All 777 items in 149 batches
had paired verdicts, with zero exclusions, open findings or escalations.
An independent check matched all block hashes and both verdicts per item
against the receipts and checked 190 source and target files against Git.
The local archive of receipts, report and run log has SHA-256
`462535240cbc0b01275dcdbd1d55ae0fa1981293541a80433a6d26db6f261436`.

PR #2115 merged as [`6ecfd2505a`](https://github.com/beep-effect/inventory-import/commit/6ecfd2505a41edf8e6aca6f1edd170d55305edeb).
The verified result covers the pilot commit. The merged tree also includes
changes to AccessServer.api, Operator.context, DemoFounding.handler,
DemoInvitations.port and DemoGrant.value. Refresh the access inventory
on the integrated revision during the package sweep.
