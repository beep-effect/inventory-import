---
type: Decision
title: "The shared form applies all 11 of the loop's save fixes"
date: 2026-12-01
state: answered
---

**Decision:** 11 findings in the shared form package (@inventory/form), for example Form.ts:443. When Save itself fails, the person sees nothing. When the save succeeded but a follow-up callback throws, the form says it failed, which invites a second save. A form-level refusal, or one aimed at a field no longer on screen, shows no words while Save stays blocked. Two open forms of the same kind interrupt each other's save. A draft that fails one field check hides every cross-field rule. Apply the loop's fixes? Held by the package quality loop; shortlist round 2 ([shortlist](../goals/package-quality-loop/shortlist.md), "Form saves").

**Answer:** Apply all 11. One pull request to @inventory/form. Every failed Save shows the app's sayError sentence at the form, a success is never reported as a failure, every problem shows at once, and each open form saves on its own. I chose; the agent recommended the same.

**Why:** A failed Save always says so in the app's words, a success is never called a failure, and two open forms never interrupt each other. Rejected: Only the 7 person-visible (Fix the silent and misattributed failures and the shared submit; leave the validator gating and the cancelled-save marks); Decide one by one (Each of the 11 comes back as its own question).

**Where:** `packages/foundation/ui-system/form/src/Form.ts:443`, `packages/foundation/ui-system/form/src/Form.ts:424`, `packages/foundation/ui-system/form/src/FormHook.component.tsx:292`, `packages/foundation/ui-system/form/src/Form.ts:400`, `packages/foundation/ui-system/form/src/Form.ts:529`, `packages/foundation/ui-system/form/src/Form.ts:529`, `packages/foundation/ui-system/form/src/Form.ts:417`, `packages/foundation/ui-system/form/src/Form.ts:406`, `packages/foundation/ui-system/form/src/Form.ts:348`, `packages/foundation/ui-system/form/src/Form.ts:318`, `packages/foundation/ui-system/form/src/Form.ts:424`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
