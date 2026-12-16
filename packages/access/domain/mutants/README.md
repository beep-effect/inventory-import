# Mutants of who may do what

What the access package's tests are worth, measured by breaking its rules on purpose. The runner, the classes
(`rule`, `proof`, `story`, `neither`, `timeout`, `error`), how a run compares with what each mutant keeps, and how to
add one are the review's: `packages/catalog/domain/mutants/README.md`. This page says only what is here.

Each mutant runs against the eleven test files `mutants.json` names in `stories` (every test file of the package); a
failing test of any of them is a story in what follows. The first 45, in the table, break the rules, ports, in-memory
twins and handlers, which no proof reads: none names a `proof`, only a story can hold it, and each is kept as
`expect: "Story"`. The people model's decisions have proofs: each mutant of a decision, a command's `decide` or an
event's `evolve` names its decision's proof in `proof`, and `expect` says whether a rule or only a story holds it, as
"The add of a person" and "The account's claim" below say for theirs.

`mutants.json` holds 108: 56 remove or loosen a check, 48 give a recorded field or a refusal a wrong value, and 4 make
an act do nothing. The table counts the first 45 only.

| Target | File | What is changed |
| --- | --- | --- |
| `People` (21) | `src/People/People.handler.ts` | the admin role asked of each of the three writes (removed for adding, changing a role and removing; lowered to editor for adding); an add with no account, an add of a member already there with another role answered as done, the role the new membership is written with; the audit line's organization, actor id, actor name and detail; the member not found before a change or a removal; the role a change asks for, the member it is written on, the person and the organization the last-admin refusal names, the store's "missing" answered as done; each removal written on the member named; a change of role and a removal made to write nothing |
| `PeopleStore` (11) | `src/People/PeopleStore.port.ts` | the organization the in-memory store finds a member in, lists people of and counts admins of; the add's "already a member" check and its organization; the "missing" answer of a change of role and of a removal; the last-admin refusal of each; the role asked for when it is the stored one (no line); a removal that leaves the account linked |
| `LastAdmin` (5) | `src/People/LastAdmin.rules.ts` | `keepsAnAdmin`: a member who is not an admin, a change to admin, the member leaving counted as their own admin, any role counted as an admin, an admin with no account counted |
| `MemberDirectory` (2) | `src/Session/MemberDirectory.port.ts` | the organization a session chose, and a removed member found as still in it |
| `Session` (2) | `src/Session/Session.handler.ts` | nobody signed in let through, and the sentence of a person with no organization swapped |
| `SignUp` (2) | `src/Session/values/SignUpRule.value.ts`, `src/Session/values/SignUpSetting.value.ts` | an invitation list that admits anyone, and `open` read as open beside an email |
| `StagePassword` (1) | `src/Session/StagePassword.rules.ts` | the repository's password let through on a stage with its own |
| `AuditTrail` (1) | `src/Activity/AuditTrailStore.port.ts` | the organization the audit trail reads and counts lines of |

How the expectations were recorded, on 2026-12-03, two at a time at a load average of 40 to 90. The first run of all
44 (`--all --jobs 2`, 19 s of wall time) exited 1: 40 held by a story, 4 by neither.

- `audit-actorid` (the audit line of an add names a random member id as its actor): the adding story read the line's
  actor name and time, never its actor id. It now reads `actorId` too (`test/People.test.ts`, "everyone sees the
  list; only an admin adds, and an add is one audit line"): two members may share a name, and the line says who by id.
- `lastadmin-notadmin` (the rule's first line, "a member who is not an admin can always change or go", removed): the
  case test claimed it in its title, but each of its non-admin cases had another admin who can sign in, so the
  rule's last line answered the same. It now holds an organization whose only admin has no account, where an
  editor's change and removal are still allowed (`test/Rules.test.ts`, "a member who is not an admin can always change
  or go; the only admin cannot").
- `store-setrole-missing` and `store-remove-missing` (the in-memory store's "missing" answer to a change of role and
  a removal, removed): the handler reads the member first, so through a handler the store's own check is never
  reached, and no test called the store on a member gone since. A new story does: two admins at the same moment, one
  removes Marcus and the other's removal and change of role land after it; the store answers both "missing" and
  records one line (`test/People.test.ts`, "refuses a second removal and a change of role on the removed member, and
  records the one removal"). The D1 store makes the same check inside its statement, for the same race.

With those three tests, the four were run alone (`--only`), all held by the new or sharper test, and a second run of
all 44 exited 0 with every one held by a story.

One more was added after that run: `change-lastadmin-person`, the person the last-admin refusal names made the asker.
Every story's refusal came from an admin changing their own role, where the two are one person, and run alone it was
held by neither. They differ when two admins make each other editors at the same moment: the later write finds the
other the only admin and must name them. A new story holds it (`test/People.test.ts`, "refuses the later change,
naming the admin who is left, and records only the first"): Marcus asks to make Dana an editor, Dana's change of
Marcus lands between his request's read and its write, and Marcus is told Dana is the only admin.

A run of all 45 then exited 0, and its stories became each mutant's `trialStories`. The run after that (34 s of wall
time; each mutant 0.9 to 2.4 s) exited 0, every mutant as recorded: 45 held by a story, none by neither, none out of
time, no error.

Not made, and why: the organization a read handler passes to the store or the directory (`actor.organizationId` in
`listPeople`, `membersOfActor`, `recentActivity`, `activityCount`). The actor is the only organization a handler has,
so any other value there is no organization at all: the change could only empty the answer, which every story that
reads a list already shows, and it would tell nothing about a rule. The twins' own scoping (`store-find-org`,
`store-list-org`, `store-candidates-org`, `audit-trail-org`, `directory-active-org`) is where a wrong organization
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
adding (`add-admin`), a change of role written on the asker (`change-member`), the store's organization
(`store-find-org`), the last-admin rule (`lastadmin-self`), a removed member still acting (`directory-stillin`), a
removal that writes nothing (`remove-nothing`) and sign-up's invitation list (`signup-invited-contains`). About 5 s
of wall time, each mutant about 1 s.

```sh
bun run beep mutants packages/access/domain --sample     # the seven of the sample, a few seconds
bun run beep mutants packages/access/domain --all --jobs 2
```

From this folder the same is `beep-cli mutants . --sample` (the `mutants:sample` script, which `bun run beep check proofs` runs
through turbo) and `beep-cli mutants . --all` (`mutants`).
