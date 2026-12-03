---
type: Decision
title: "The re-pin's two new Alchemy patches are reported upstream"
date: 2026-12-03
state: answered
---

**Decision:** Should the two patches the Alchemy re-pin to 3b8fa1b adds be filed as issues on alchemy-run/alchemy?
07 widens `AtLeast.sig` to `string | undefined`, as a receipt's commit carries it. 08 makes a model's search prove its
decisions taking only the sides some inputs reach, as `Prove` already does.

**Answer:** "File both issues (Recommended)". I chose; the agent recommended the same. Each issue says the cause, the
small reproduction from its patch's test and the fix, and each patch's header links its issue, as 01 and 06 do, so
`bun run beep patches prove` can say when upstream has fixed it and the patch can go.
