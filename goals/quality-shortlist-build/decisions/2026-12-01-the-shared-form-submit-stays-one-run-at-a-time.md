---
type: Decision
title: "The shared form submit stays one run at a time"
date: 2026-12-01
state: answered
governs:
  - packages/foundation/ui-system/form/src/Form.runtime.ts
---

**Decision:** Finding 10 of `@inventory/form` (row 34, answer 5 of `goals/package-quality-loop`) says each definition
owns one `submit` atom. In a shared registry, a second form of that definition saving while the first's submit is
pending interrupts the first, so the first can lose its `onDone` or its refusal. Does part 34 fix this by making the
shared atom concurrent (`Atom.fn(..., { concurrent: true })`), or does the fix wait for each form's own atom in row 37?

**Answer:** It waits for row 37. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The
orchestrator chose first to make the shared atom concurrent in part 34, with no access-web change. Then it reversed
that choice for what the agent found while checking it, and chose to carry finding 10 whole to row 37. The agent
recommended the same. The other ten findings of answer 5 ship in part 34.

**Why:** The concurrent atom was built and its test passed: two forms of one definition saved at once, the first
refused and the second accepted, each ended with its own result and neither was interrupted. Two checks then changed
the choice.

1. No screen today can show the problem. No screen draws two forms of one definition at once. The dimensions and
   vendors cell popovers (`CellForms.tsx`, `DimensionsForm` and `VendorsForm`) are one popover per cell, one open at a
   time. The item editor is one panel. Sign in and sign up are two definitions. Add person is one dialog. Every
   catalog-web submit (`dimensionsForm`, `vendorsForm`, `itemEditForm`) is a synchronous `Effect.succeed` that ends in
   the same tick as the press, so no catalog save can be overlapped by another.
2. Concurrent mode breaks `Atom.Reset`. A concurrent `Atom.fn` forks each run detached and interrupts the forks only
   when the atom unmounts. A write of `Atom.Reset` sets the result back to its start but lets the run go on.
   Access-web uses Reset to let go of an attempt:
   - Closing the Add person dialog lets go of an add on its way (`People.screen.tsx`, line 93). Under concurrent mode
     the add would finish after the dialog closed, and its "<name> added as <role>" toast would appear.
   - Switching between sign in and sign up lets go of the attempt (`SignIn.screen.tsx`, lines 129 and 130). Under
     concurrent mode a sign-in would go on after the switch and sign the person in if it succeeded. Meanwhile its
     `waiting` would read false, so a sign-up could start at the same time.

That is a real harm to fix a problem no screen can show today. Row 37 moves the form's screens to each form's own
submit and press atoms (`submitOf(form)`), each with its own waiting flag, so Reset lets go of that form's attempt
only. The two-form test goes there with it.
