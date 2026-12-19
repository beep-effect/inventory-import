---
type: Decision
title: A new edit says in its event that the projection writes its Activity line
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Mark new edits in the event"
  - "Store a cutover point in D1"
  - "Rely on the markers"
recommended: "Mark new edits in the event"
answer: "Mark new edits in the event"
---

# A new edit says in its event that the projection writes its Activity line

## Question

Move 4's projection slice moves an edit's Activity line ("Edited an item") from the legacy D1 edit into `ItemRows`,
which writes the line, the row and its marker in one D1 batch. Edits made before it already have their lines, under
random ids. A rebuild of the projection from nothing must not write those edits a second line. How does it tell the
two apart?

## Answer

Benjamin chose to mark new edits in the event (the agent recommended the same). `ItemEdited` gains an optional
`audit` part, `EditAudit`, which also carries the operator who acted on the editor's behalf, as `ImportConfirmed`
does. Its presence means the projection owns the edit's Activity line. An event recorded before it decodes without
it, so a rebuild writes its row again and no line. The line's id is derived from the event's place, and its insert
targets the `activity` key `(organizationId, id)` with `ON CONFLICT DO NOTHING`; no D1 migration.

The other options: a cutover point stored in D1, a migration with replay state of its own and no home for the
operator; or relying on the markers, which a rebuild that clears them would defeat.
