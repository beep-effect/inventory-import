---
type: Decision
title: "Step 7, part 18 reads the footer's word unknown as none, and writes the same text"
date: 2026-12-02
state: answered
---

**Decision:** Census lines 360, 367 and 375 are the word `unknown` in a pull request's provenance footer. It stands
for a branch or a workspace that is not a name (`Pr.task.ts`), and for an entrypoint or a model that detection did not
find (`Session.task.ts`, merged by `known` in `Provenance.rules.ts`). Should these stay strings, or become Options
while the stored footer keeps its text?

**Answer:** Build the codec that keeps the stored text exactly. Benjamin delegated this decision to the orchestrator
(night of 2026-12-02). The orchestrator chose the codec, and the agent recommended the same.

**What it is:** `KnownPlace` and `KnownSlug` in `Provenance.schema.ts` decode the text `unknown` to none and any
other name to itself, checked as a `NamedPlace` or a `NamedSlug` (a `Place` or a `Slug` other than `unknown`). They
encode none as `unknown`. `knownWord` and `footerWord` are the decode and the encode, written once, and the visible
list prints with `footerWord`. The footer's JSON twin and its visible list are the same bytes as before.

**The cost:** A clone, a branch, an entrypoint or a model whose real name is `unknown` reads as unknown, the same as
today. It is decoded as none, not as that name, and it is written back as `unknown`, so the footer's text does not
change.

**Conditions it met:**

1. `test/PrFooterWords.test.ts` holds three footers written by hand: one with every key, one whose every word reads
   `unknown`, and a Codex session under T3 with the entrypoint `t3-code`. Each one's twin is read and rendered again
   to the same bytes. The same three render byte for byte on the code before this part, which was checked in another
   worktree from main.
2. The cost is written above.
3. `bun run beep pr footer`, the footer `pr open` writes printed without GitHub, gave the same text on this branch
   before and after the change, the stamp's time aside. Part 18's pull request shows it with no paths.
