---
type: Decision
title: "A decision file is compared with main where a frozen log is compared with a hash, and superseded_by is a list"
date: 2026-12-03
state: answered
reversal: "Pin each answered decision's hash in a file the check reads, as frozen.json pins the logs, and write superseded_by as one path."
---

Question: step 1 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) freezes a decision once `main` holds
it as answered. The eight frozen logs are compared with a hash (`frozen.json`), by a recorded choice: the answer is
the tree's alone, the same on a branch, on `main` and in a checkout with no history. Why is a decision file compared
with `main` instead, and what shape does the old file's mark take?

Answer: compared with `main`, as Benjamin answered in
[a decision is frozen once answered](2026-12-03-a-decision-is-frozen-once-answered.md) ("the frozen logs are compared
with a hash by a recorded choice, and a decision file is compared with `main`"); this file records why, and the
shapes step 1 gave it. The comparison is the plan law's, lifted into one helper both laws call
(`packages/tooling/tool/cli/src/commands/Docs/AgainstMain.task.ts`): where the branch left `main`, the files changed
since, and the same refusal of a shallow clone or a checkout with no `main`.

- Why `main` and not a hash. The eight logs are a closed set, frozen on one day, and nobody adds to them, so a list of
  eight hashes is written once. Decisions are added every day, by many sessions at once (585 files on 2026-12-03). A
  hash of each would be a file every session writes, which the brief's no-gos refuse and which conflicts as the plans
  did ([plan law against main](../../merge-conflicts/decisions/2026-12-03-plan-law-against-main.md)). And a hash
  cannot let a link's target be repaired, a key be added or the command's mark through: the freeze has to read what
  changed, which needs the text `main` holds.
- A branch of Markdown alone is compared too. The plan law leaves such a branch so a plan's owner can reshape the
  plan; a decision has no owner who reshapes it, and every one of the nine edits made to decisions on `main` after
  they landed was on a branch of Markdown, so that exemption would leave the freeze nothing to hold.
- Held: a decision `main` holds as `answered` or `superseded` (a superseded one was answered first). One `main`
  holds as `open` may be answered and reworded; one removed or moved is refused.
- `superseded_by:` is a list, the same shape as `supersedes:`: each entry the new decision's path without `.md`,
  with `#<part>` when it replaces only that part, quoted, one a line. A person reading the old file on GitHub sees in
  its frontmatter what replaced it and which part; `rg '^superseded_by:'` finds every decision superseded through
  the command; and the check holds each entry equal to an entry of the new file's `supersedes:`, both ways, with
  `state: superseded` exactly where one entry names the whole. Open Knowledge Format 0.3 gives `superseded_by` one
  path on a deprecated concept; a list is ours because a decision may be replaced in parts by several decisions
  (three of the four supersessions on `main` replaced a part), and OKF tells a reader not to reject what it does not
  know, so the files stay valid OKF ([our own schemas are the law](2026-12-03-our-own-schemas-are-the-law-and-the-files-stay-valid-okf.md)).

"I chose; the agent recommended the same", for the comparison with `main`, in the decision this records. The shape
of `superseded_by:`, the branch of Markdown alone and the states held are the agent's, under that answer.

Rationale: rejected, a hash per decision (a file every session writes, and no room for a repaired link or the mark);
the plan law's exemption for a branch of Markdown alone (it exempts every edit the freeze exists to stop);
`superseded_by:` as one path (wrong for a decision replaced in parts by two decisions, and it cannot say which part).

Not settled by this, Benjamin's: three values written on `main` on 2026-12-03, after the goal named its two, are of
the same kind as its second (`state: superseded` set by hand with no `supersedes:` naming the file), and are kept as
named exceptions beside the two (`Decisions/Decisions.data.ts`) until he says whether they stay or are marked by the
command.
