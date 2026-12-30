# Mutants of the access contract

What the contract's tests are worth, measured by breaking its rules on purpose. The runner, the classes (`rule`,
`proof`, `story`, `neither`, `timeout`, `error`), how a run compares with what each mutant keeps, and how to add one
are the review's: `packages/catalog/domain/mutants/README.md`. This page says only what is here.

No proof reads a contract, so no mutant names one: each runs the three test files `mutants.json` names in `stories`
alone (`test/AccessContract.test.ts`, `test/AccessGroups.test.ts`, `test/AccessOpenApi.test.ts`), each is kept as
`expect: "Story"`, and only a test can hold it.

`mutants.json` holds 27 mutants:

| Target | File | What is changed |
| --- | --- | --- |
| `IdentityApi` (1) | `src/Access.contract.ts` | the members list asks for no sign-in |
| `PeopleApi` (3) | `src/Access.contract.ts` | the People group asks for no sign-in; adding a person loses its 403; a change of role loses its 409 `LastAdmin` |
| `ActivityApi` (1) | `src/Access.contract.ts` | the audit trail asks for no sign-in |
| `PersonNotFound` (1), `LastAdmin` (1), `OrganizationNotSetUp` (1) | `src/People/People.rejection.ts` | the 404 and each 409 made 400 |
| `ListBehind` (1) | `src/People/values/ListBehind.value.ts` | the 202 of a recorded act whose list is behind made 200 |
| `AddPerson` (2), `ChangeRole` (1) | `src/People/People.payload.ts` | each payload's role read as any text; the missing email's own words dropped |
| `AddPersonProblem` (1) | `src/People/values/AddPersonProblem.value.ts` | "already a member" dropped from the reasons |
| `EmailToFind` (4) | `src/People/values/EmailToFind.value.ts` | refuses mixed-case input, skips trimming, accepts internal whitespace, or accepts a second `@` |
| `AccountEmail` (1) | `src/values/AccountEmail.value.ts` | lowers the maximum length from 254 characters to 253 |
| `AuditTrail` (1) | `src/Activity/AuditTrail.read.ts` | 500 lines made 501 |
| `TestAccountsOffer` (3), `TestAccount` (1) | `src/Session/values/` | the password's 1 to 128 characters made 0 and 129; 50 accounts made 51; 20 memberships made 21 |
| `SignInFeatures` (2) | `src/Session/values/SignInFeatures.value.ts` | a response with no `signUp` read as open, not closed; `invited` dropped from the offers |
| `SessionState` (2) | `src/Session/SessionState.read.ts` | the ready session loses its email; a ready session gives no actor |

What is not mutated: the refusals' log severity (an operator reads it, not the person or a client), the descriptions
of the published document (`test/AccessOpenApi.test.ts` holds those field by field), the two header names (the browser
and the server import the one constant; the tests that write a name out, and the build's check for `x-acting-as`, are
the app's and the host's, which a mutant here does not run), and the roles and the sentence's
bounds, which are the kernel's (`Role`, `Sentence`).

How the expectations were recorded, on 2026-12-03, two at a time. The first run of the 25 exited 1: 17 held by a
test, 8 by `neither`, none out of time, no error (35 s of wall time at a load near 90). The eight, and what killed
each:

- `members-identity`, `people-identity`, `activity-identity`: no test read which requests ask for a signed-in member.
  A person who is not signed in must never read an organization's people or its audit trail. Killed by "ask for a
  signed-in member on every request but the session", in the new `test/AccessGroups.test.ts`, which reads the
  `Identity` middleware on every endpoint of the three groups.
- `add-forbidden`, `setrole-lastadmin`, `notfound-status`, `lastadmin-status`: no test read the statuses the People
  requests answer with. The People page tells "that person is gone" (404) from "the last admin cannot go" (409) by
  them, and a refusal the contract does not list reaches the browser as a fault. Killed by "keep the statuses their
  refusals answer with", in the same file, which reads each endpoint's refusals' `httpApiStatus` as
  `SharedSchemas.test.ts` of the catalog contract does.
- `problem-already-member`: no test decoded a reason other than by its arbitrary. Killed by "why a person could not
  be added" in `test/AccessContract.test.ts`, which decodes each of the two reasons the admin's form shows.

The run after that exited 0, every one held by a test (15 s of wall time at a load near 63), and its results became
`trialStories`. `notsetup-status` came later, with the refusal it breaks, and the same test holds it.

```sh
bun run beep mutants packages/access/contract --sample     # the five of the sample, about 3 s
bun run beep mutants packages/access/contract --all --jobs 2
```

From this folder the same is `beep-cli mutants . --sample` (the `mutants:sample` script) and `beep-cli mutants . --all`
(`mutants`). The sample is in `bun run beep check proofs` (`check proofs` runs every package's `mutants:sample` through turbo),
and all of them are in `bun run beep check proofs --nightly`. The nightly workflow (`.github/workflows/proofs-nightly.yml`) runs
them too, in its job of the packages with no proof (`story-mutants`).
