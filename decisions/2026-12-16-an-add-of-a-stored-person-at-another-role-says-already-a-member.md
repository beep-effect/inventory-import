---
type: Decision
title: "An add of a stored person at another role says they are already a member"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - apps/inventory/cli/src/commands/Seeds/SeedPeople.task.ts
  - packages/access/domain/src/People/People.handler.ts
  - packages/access/domain/src/People/AddPerson.rules.ts
options:
  - "Say already a member"
  - "The add's role wins"
  - "Adopt at the stored role"
recommended: "Say already a member"
answer: "Say already a member"
---

**Decision:** in an organization whose people are the model's facts, an admin adds an account that already has a
stored member row there, not yet adopted by the model, with a different role. It touches the 4 seeded people who are
not founders on each of preview and staging, and later production's existing people; for example, Marcus is stored in
Prairie as an editor and the add asks for viewer. What does the add do?

**Answer:** I chose that it says they are already a member; the agent recommended the same.

- The add answers "Marcus is already in Prairie as an editor" and sends nothing to the model.
- The stored row is untouched. It is adopted by an add at its stored role.
- A change of role stays its own act.

**Why:**
- An add never changes a role: the admin reads what is stored before anything is recorded.
- Rejected, the add's role wins: one step fewer, but an add would change an existing person from editor to viewer
  without saying so.
- Rejected, adopting at the stored role: nothing stored changes, but the admin asked for viewer and gets editor, which
  needs new words on the screen.
