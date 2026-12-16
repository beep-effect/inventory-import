---
type: Decision
title: "a web .state.ts has one shape: State, Message, Intent, initial and update, read whole"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/stateFilesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. A screen's state machine has three
shapes in `packages/catalog/web`: the draft's types in `Draft.state.ts` (`Draft`, `DraftEvent`, `DraftEffect`,
`emptyDraft`), its transition `step` alone in `Draft.rules.ts` and ten more transition files under `internal/`; the
upload's `UploadState` in `Upload.state.ts` with its transitions written inside `Upload.atoms.ts`; the item editor's
`EditorState` in `ItemEditor.state.ts`. The four `.state.ts` files of the domain all export `State`. Asked by dialog,
the recommended option first. He chose the recommended option.

- Question: should a web `.state.ts` have one shape?
- Answer: "One shape, fixed names (Recommended)": `<Stem>.state.ts` exports `State`, `Message`, `Intent`, `initial`
  and `update`, and is read whole (`import * as Draft`, then `Draft.State`, `Draft.update`), as the domain's event
  files are. The domain reads its own state files under the name `<Stem>State` (`ImportState`, `GroupState`), so
  the web's are read the same way: `import * as DraftState`, then `DraftState.State`, `DraftState.update`. The words are those of beep-effect's machine, kept under the ending decision 34a chose.
- Rationale: one machine is learned once, and the fixed names are what makes the namespace read right here (the
  compound decision of the same day keeps flat names where every name is its own). Rejected: "Only the name State is
  fixed" (the three shapes of transition remain); "Leave the three shapes".
- Cost said before he chose: the draft already has the shape under other names, so it is a rename; the upload and
  the item editor need their transitions pulled out of the atoms into `update`, a change to tested code, done one
  machine at a time.
- Found by the dry run of the same day: the five names are the least a machine's file exports, since a state's own
  cases and guards are exported beside them as the domain's are; and `packages/catalog/web` has a fourth
  `.state.ts`, `Conversation.state.ts`, which reads and writes the browser's storage and is no machine, so it
  becomes a value and a `.browser.ts`.
- Stays inside: decision 34a (`machine` became `state`) and decision 7 (`.state.ts` means one thing in every layer).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: export each machine's own names again.
