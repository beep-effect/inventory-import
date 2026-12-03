---
type: Decision
title: "The frozen log that does not parse has its description quoted and its hash re-pinned"
date: 2026-12-03
state: answered
reversal: "Restore the line and the old hash in `frozen.json`, and name the file as the one exception of the YAML check."
---

Question: `explorations/ideal-architecture/DECISIONS.md` is a frozen log held by its hash in `packages/tooling/tool/cli/src/commands/Decisions/frozen.json`, and its `description:` line has an unquoted colon, so its frontmatter is not YAML. Step 2 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) refuses frontmatter that does not parse. What happens to this one file?

Answer: the line is quoted and the hash re-pinned. The description gains its quotes, nothing else in the log changes, its hash in `frozen.json` is replaced in the same pull request, and that pull request cites this decision. "I chose; the agent recommended the same."

Rationale: [the bundles move to OKF 0.3](2026-12-03-the-bundles-move-to-okf-0-3-with-plain-key-names.md) already says the twelve frontmatter blocks that are not valid YAML are fixed; pull request 799 fixed eleven and left this one because a hash holds it. One quoted line changes no ruling, and the check then carries no exception. Rejected: naming the file as the one exception, which leaves a file every YAML reader fails on and a name inside the check for good.

Bound: this allows the one line. It is not leave to edit a frozen log for any other reason.
