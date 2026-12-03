---
type: History
title: The mutants of access-domain
description: Step 8's lane for @inventory/access-domain. 45 mutants of who may do what, sign-in, sign-up, members and roles, each held by a story; five survivors, each killed by a new or sharper test; mutants:sample wired for bun run proofs.
from: goals/reference-grade
---

# The mutants of access-domain

## What was done

`packages/access/domain` has no model and no proof, so its mutants run the package's stories alone, as #770 lets a
mutant with no `proof` do. `mutants/mutants.json` names all eight of its test files as `stories` and holds 45
mutants, each kept as `expect: "story"`: 31 remove or loosen a check, 11 give a recorded field or a refusal a wrong
value, 3 make an act do nothing.

| Target | Mutants | What |
| --- | --- | --- |
| `People` | 21 | the admin role of each write, the add's checks and the role it writes, the audit line's fields, the not-found and last-admin refusals, whom a change or removal is written on, two acts made to write nothing |
| `PeopleStore` | 11 | the in-memory store's organization scope (find, list, admin count, already a member), its "missing" and last-admin answers, the line of an unchanged role, a removal that leaves the account linked |
| `LastAdmin` | 5 | each condition of `keepsAnAdmin` |
| `MemberDirectory` | 2 | the organization a session chose; a removed member still found |
| `Session` | 2 | nobody signed in let through; the no-organization sentence |
| `SignUp` | 2 | an invitation list that admits anyone; `open` read beside an email |
| `StagePassword` | 1 | the repository's password let through on a deployed stage |
| `AuditTrail` | 1 | the audit trail's organization |

The package's `package.json` has `mutants` and `mutants:sample`, and a new `turbo.json` declares both tasks with the
package's `src`, tests and mutants as inputs, beside the kernel's and the access contract's sources, and depends on
`//#patches:installed`, `@beep/repo-cli#transit` and the `transit` of the kernel, the access contract, `@beep/schema`
and `@beep/identity`. `bun run beep laws model-inputs` passes. The sample is seven mutants, one of each kind of rule:
`add-admin`, `change-member`, `store-find-org`, `lastadmin-self`, `directory-stillin`, `remove-nothing`,
`signup-invited-contains`.

## Runs

All at a load average of 40 to 95, two at a time, under node 22 through the mise shims.

- First run of 44: exit 1 in 19 s of wall time, 40 held by a story, 4 by neither.
- With three tests added or sharpened, the four alone held; a run of all 44 exited 0 (23 s).
- `change-lastadmin-person` added: alone, held by neither; with a new story, held.
- A run of all 45 exited 0; its stories were recorded as `trialStories`. The confirming run: exit 0, 34 s of wall
  time, every mutant as recorded, each 0.9 to 2.4 s. `--sample`: exit 0, 5 s.

## The survivors

Each was killed, none named:

- `audit-actorid` (the audit line of an add given a random actor id): the adding story now reads `actorId` beside
  the actor's name.
- `lastadmin-notadmin` (`keepsAnAdmin`'s "a member who is not an admin can always change or go" removed): every
  non-admin case of the rule's test had another admin who can sign in. The case test now holds an organization
  whose only admin has no account, where an editor's change and removal are still allowed.
- `store-setrole-missing`, `store-remove-missing` (the in-memory store's "missing" answer removed): the handler reads
  the member first, so only a write that lands after a removal reaches it. A new story removes Marcus and then sends
  a second removal and a change of role straight to the store: both answered "missing", one line recorded.
- `change-lastadmin-person` (the last-admin refusal naming the asker): every refusal in the stories was an admin
  changing their own role. A new story has two admins make each other editors at once, Dana's write landing between
  Marcus's read and his write, and reads that Marcus is told Dana is the only admin.

One change was not made, and the package's `mutants/README.md` says why: the organization a read handler passes to
its port, where the only other value at hand is no organization.

## Not checked

The nightly workflow runs no step for this package's `mutants`: `.github/workflows/*` was outside this lane.
`bun run proofs` was not run whole; `mutants:sample` was run through the package's script and through
`bun run beep mutants`.
