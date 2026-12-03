---
type: Decision
title: "A box's refusal stays when the person leaves the box, fixed in the form kit"
date: 2026-12-01
state: answered
---

**Decision:** After a refused sign-up, the first press of "I already have an account" does nothing. The cause is in the form kit (`packages/foundation/ui-system/form`), not the sign-in page. A submit's refusal was written to TanStack's `onSubmit` slot, which TanStack clears on every check except a submit's, including when a box is left. Mousedown on the button left the Email box, so "User already exists. Use another email." went away and the button moved up 32 px. The mouseup then landed on the card header, so the press missed. Every form with a refusal on a box lost it the same way, on Tab too. Should the fix go in the kit or only in access-web? The agent recommended the kit.

**Answer:** The kit. A submit's refusal goes where a form opened on a refusal already puts one, the `onServer` slot. It stays when a box is left and clears once the box is corrected, as the kit's own comment already promised ("Keep server field errors on blur"). Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

**Why:**
- It restores what the kit promised rather than adding new behaviour.
- A reason the person needs stays on screen in every form, not only on the sign-in page.

Rejected:
- Patching access-web alone (the switch button keeps focus on mousedown). The first press would switch, but the reason would still vanish on Tab here and in every other form.
- Both. The kit fix alone removes the shift.

**Where:** `packages/foundation/ui-system/form/src/Form.runtime.ts` (the submit atom) and `packages/access/web/src/SignIn.screen.tsx` (the form switch clears `onServer`), on the branch `fix/sign-in-switch-after-refusal` (2026-12-01).
