---
type: Decision
title: Count the real Alchemy re-pins instead of a second rehearsal
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options: ["Count the real re-pins", "Rerun the rehearsal"]
recommended: "Count the real re-pins"
answer: "Count the real re-pins"
decides: goals/repository-acceptance#6
---

I chose to count the real re-pins. The agent recommended the same.

The pin rehearsal ran at pin `449ba5c` with 7 patches. Main has since moved twice, to `3b8fa1b` and then to
`0346630`, and now carries 10 patches. At `3e50fcd05`, `patches:prove` reports all 10 as needed. Those two real
moves and that check are stronger evidence than a rehearsal. A rerun would also go stale once alchemy-off-the-pin
removes the pin.

The closing step does not repeat the rehearsal. For reproducibility, it waits only on the fresh-clone quick start.
