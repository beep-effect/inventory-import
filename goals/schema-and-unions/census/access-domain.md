---
type: Reference
title: "Schema and unions, census of packages/access/domain"
description: The 4 places the census of 2026-11-30 found in packages/access/domain, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
about: explorations/ideal-architecture
---

# Census of `packages/access/domain`

Read at `739d05b0`. Paths are from `packages/access/domain/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | U6 | C15 | `src/People/AddPerson.rules.ts:19` | noAccount, alreadyMember | Hand constructors for the two kinds of AddPersonProblem each set `kind: "noAccount" \| "alreadyMember"` and write that kind's `problem`/`todo` sentences from its own data (email; name, existing Option<Person>, organization), because AddPersonProblem (access-c… | AddPersonProblemKind.mapMembers(() => Tuple.make(NoAccount{email}, AlreadyMember{name, role, organization})).pipe(S.toTaggedUnion("kind")) in access-contract, with the sentences as a .match static on… | L |  | kept | `AddPersonProblem` is what the people endpoint sends, its two sentences in it (`problem`, `todo`), and the browser says them as sent. Moving the sentences to a static over a union of data would change that sent shape, which a lane may not do; the cases are already one `AddPersonProblemKind`. |
| 2 | U2 | C19 | `src/People/People.handler.ts:92` | addPerson, changeRole, removePerson | Each handler builds `Said.make({ action, detail })` with a free-text detail whose shape the action literal governs (`${name} as ${role}`, `${name}: ${before} to ${after}`, `${name} (${role})`), so Said (peopleAudit.ts) is a flag beside a string that stands fo… | A PeopleChange union (added{name, role}, roleChanged{name, from, to}, removed{name, role}) via LiteralKit.mapMembers(...).pipe(S.toTaggedUnion("kind")) in peopleAudit.ts, with a .match static that re… | M |  | moved |  |
| 3 | T4 | C17 | `src/People/PeopleStore.port.ts:122` | personOf (PeopleStore.memory) | Hand mappings from the twin's stored rows to DTOs: personOf joins MemoryMembership with its MemoryAccount into Person (account name wins over member name, email Option, role, joinedAt); accountByEmail maps MemoryAccount to Account (line 164); candidates maps… | Statics beside the row schemas in internal/memory.ts (MemoryMembership.toPerson(account), MemoryAccount.toAccount, MemoryMembership.toAdminCandidate), so the twin and the D1 reader share one mapping… | M |  | moved |  |
| 4 | U2 |  | `src/internal/memory.ts:110` | MemoryMembership | A membership row's state is `removed: S.Boolean` beside `userId: S.Option(UserId)`: `retire` sets removed=true and userId=none together, and readers re-derive it (`isCurrentIn` uses `!row.removed`, MemberDirectory's `linkedCurrent` uses `!row.removed && isLin… | LiteralKit(["linked","unlinked","removed"]).mapMembers(() => Tuple.make(Linked{userId}, Unlinked, Removed)).pipe(S.toTaggedUnion("state")) as the row's link field; isCurrentIn/isLinkedTo/retire becom… | M |  | moved |  |
