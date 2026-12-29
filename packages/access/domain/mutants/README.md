# Mutants of who may do what

What the access package's tests are worth, measured by breaking its rules on purpose. The runner, the classes
(`rule`, `proof`, `story`, `neither`, `timeout`, `error`), how a run compares with what each mutant keeps, and how to
add one are the review's: `packages/catalog/domain/mutants/README.md`. This page says only what is here.

Each mutant runs against the twelve test files `mutants.json` names in `stories`; a
failing test of any of them is a story in what follows. The first 30, in the table, break the rules, ports, in-memory
twins and handlers, which no proof reads: none names a `proof`, only a story can hold it, and each is kept as
`expect: "Story"`. The people model's decisions have proofs: each mutant of a decision, a command's `decide` or an
event's `evolve` names its decision's proof in `proof`, and `expect` says whether a rule or only a story holds it, as
"The add of a person" and "The account's claim" below say for theirs.

`mutants.json` holds 93: 44 remove or loosen a check, 47 give a recorded field or a refusal a wrong value, and 2 make
an act do nothing. The table counts the first 30 only.

| Target | File | What is changed |
| --- | --- | --- |
| `People` (20) | `src/People/People.handler.ts`, `src/People/MemberAct.rules.ts`, `src/internal/activityLine.ts` | the admin role asked of an add (removed, and lowered to editor) and of a change or a removal; an add with no account, an add of a member already there with another role sent as if it were the same, the role the add is sent with; the audit line's organization, actor id, actor name and detail; the member not found before a change or a removal; the role a change asks for, the member it is sent for, the organization the last-admin refusal names, a member gone from the caught-up list answered as still there; the member a removal is sent for; a change of role and a removal that send nothing to the model; an organization nobody has set up answered as a missing person (sent, and before the send), and answered as set up |
| `PeopleStore` (2) | `src/People/PeopleStore.port.ts` | the organization the in-memory store finds a member in and lists people of |
| `MemberDirectory` (2) | `src/Session/MemberDirectory.port.ts` | the organization a session chose, and a removed member found as still in it |
| `Session` (2) | `src/Session/Session.handler.ts` | nobody signed in let through, and the sentence of a person with no organization swapped |
| `SignUp` (2) | `src/Session/values/SignUpRule.value.ts`, `src/Session/values/SignUpSetting.value.ts` | an invitation list that admits anyone, and `open` read as open beside an email |
| `StagePassword` (1) | `src/Session/StagePassword.rules.ts` | the repository's password let through on a stage with its own |
| `AuditTrail` (1) | `src/Activity/AuditTrailStore.port.ts` | the organization the audit trail reads and counts lines of |

The site once wrote members itself, beside the access model, and 19 mutants broke that writer alone: its last-admin rule, its
in-memory adds, changes and removals, and the refusals it answered. They went with it. The last-admin rule is the
model's, and `changerole-lastadmin` and `removemember-lastadmin` break it there. Those of the handler that still have a
counterpart were pointed at the command it sends. A first run found five that no story held any more, because the
stories read the lines of the deleted writer:

- `audit-organization`, `audit-actorid`, `audit-actorname` and `audit-detail`: only teams and defined roles write a line
  with `activityLine` now, and no story read one. `test/Groups.test.ts`, "records a new team as one audit line that
  names the admin, their organization and the team", does.
- `person-notfound`: the model refuses a missing member too, so the handler's own check showed nowhere an operator had
  set up the organization. Where nobody has, the check is what says an unknown id is not a member. The story of that
  organization in `test/People.test.ts` asks for one.

A run of the 26 mutants that changed, or whose stories did, then exited 0 with every one held (40 s of wall time, eight at
a time), and its stories were recorded with `bun run beep mutants record`.

Not made, and why: the organization a read handler passes to the store or the directory (`actor.organizationId` in
`listPeople`, `membersOfActor`, `recentActivity`, `activityCount`). The actor is the only organization a handler has,
so any other value there is no organization at all: the change could only empty the answer, which every story that
reads a list already shows, and it would tell nothing about a rule. The twins' own scoping (`store-find-org`,
`store-list-org`, `audit-trail-org`, `directory-active-org`) is where a wrong organization
could come from, and each has its mutant.

## The add of a person

Seventeen mutants of the add (`adding-*` but for the three of the claim below, and `evolve-joincounted`), each with `test/AddingMember.prove.test.ts` as its
proof: the calls of `openSession` and of `openSender` in `openAdding` dropped; each branch of the member check in
`AddMember.decide` dropped (a member who is in, another account under the id, the same role, a member removed) and the
member and the role the refusal names; each field of `MemberJoined` and `JoinCounted` the add records; and the count
`JoinCounted` adds. A branch whose add records nothing (another account under the id, the same role) is held by a
story, not a rule: `Prove` checks a decision's rules only on a step that records. Their `expect`, `trialRules` and
`trialStories` are predictions read from the code, not a run's: no mutant has been run on them yet, and the first run
that differs rewrites them. Three anchors of the membership checks moved with the split of `openRecords`:
`membership-unfounded`, `membership-sender` and `membership-held-record` now anchor on `const openSender`, and the add
reaches them too. Three story names followed their stories: the two operator stories and the story of another
organization now name the add too.

## The accounts the organization's events name

Three mutants of the ids `MemberRows` writes the people's rows from: the account `JoinCounted` names
(`adding-counted-account`), and the founder and the account `OrganizationFounded` names (`founded-founder`,
`founded-account`). Each is held by a rule, `TheCountedJoinNamesTheAccountClaimed` or `TheFoundingNamesItsFounder`,
and by the story that asserts the event. Their `expect`, `trialRules` and `trialStories` are predictions read from the
code, not a run's.

## The account's claim

Ten mutants of the claim an account holds in an organization (`MemberAccount`), each with the proof of the decision
it breaks: the add's refusal of an account held under another member id dropped, and the member that refusal names
swapped for the one asked; the member the add's claim is recorded for; the member `AccountClaimed` holds in its
`evolve`; the founding's refusal of a claimed account dropped, and the member its claim is recorded for; the removal's
check that the account named is the member's dropped; the removal's release turned round, so a claim the member holds
stays held, and its release made for any claim held, so a claim another member holds is released too; and
`AccountReleased` made to change nothing. As with the add, their `expect`, `trialRules` and
`trialStories` are predictions read from the code, not a run's: the first run that differs rewrites them.

The release made for any claim held (`removemember-release-any`) changes no state, because `AccountReleased`'s
`evolve` frees a claim only for the member it names; it is held by a story alone, which gives bo's claim held under
another member id and finds the removal records nothing on it. Two story names followed
their stories: the first add and the first founding now say the account is claimed.

## The sample

Seven mutants, named with their reason in `sample` in `mutants.json`, one of each kind of rule: the admin role on
adding (`add-admin`), a change of role sent for the asker (`change-member`), the store's organization
(`store-find-org`), a change where nobody has set up the organization (`act-unfounded`), a removed member still acting
(`directory-stillin`), a change or a removal that sends nothing (`act-nothing`) and sign-up's invitation list
(`signup-invited-contains`). About 5 s of wall time, each mutant about 1 s.

```sh
bun run beep mutants packages/access/domain --sample     # the seven of the sample, a few seconds
bun run beep mutants packages/access/domain --all --jobs 2
```

From this folder the same is `beep-cli mutants . --sample` (the `mutants:sample` script, which `bun run beep check proofs` runs
through turbo) and `beep-cli mutants . --all` (`mutants`).
