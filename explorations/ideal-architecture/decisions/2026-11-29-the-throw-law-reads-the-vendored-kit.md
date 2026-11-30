---
type: Decision
title: "the throw law reads the vendored kit, all but `Defect.ts`"
date: 2026-11-29
state: answered
---

On 2026-11-29 I left the four packages vendored from beep-effect (`@beep/types`, `@beep/identity`, `@beep/schema`,
`@beep/utils`) out of the `throw` law, because beep-effect owned their throws. beep-effect #3691 (merged as
`c10795d`) removed every one of them but the kit's own defect helper, `packages/foundation/modeling/identity/src/
Defect.ts`, which the kit calls when a builder is misused while a module is being defined, a misuse no type can
refuse. After the sync, one question. I chose; the agent recommended the same.

- How does the law treat the kit now? Options: "Leave out Defect.ts only (Recommended)"; "Keep the four folders out";
  "Patch Defect.ts here". Answer: `throwLeftOut` names that one file by its whole path, as it names test-throw's
  helper, and reads every other vendored file, so a throw that a later sync brings in is refused.

Reverse: put the four folders back in `throwLeftOut`, read from `VendorSubset.data.ts` as before.
