---
type: Decision
title: "The library's EffectUI client is not used"
date: 2026-12-03
state: answered
---

**Decision:** move 3's Q15 (research 09, section 3). The library ships a client for `@effect/ui`, which is not
installed here. The screens are React on atoms, and the kit's model atoms (`packages/client/src/Model.atoms.ts`) are
written by hand.

**Answer:** not used. `EffectUI` is listed with Foldkit under "Blocks with no use here", and the goal's last acceptance
line leaves it out as it leaves Foldkit out. The screens stay React on atoms; nothing a person sees changes. I chose;
the agent recommended the same.

**Why:** the kit's pieces for the model (web-09 to web-12) are already built by hand on atoms, so taking it up would
be rework for no change a person feels.

**Where:** `goals/alchemy-domain-uptake/SPEC.md` (acceptance), `packages/client/src/Model.atoms.ts`.
