---
type: Decision
title: "Every open pull request but #1354 merges now, and their fixes go in the branch mending main"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "All but #1354 now; #1354 once settings are live"
  - "All of them now, #1354 included"
recommended: "All but #1354 now; #1354 once settings are live"
answer: "All but #1354 now; #1354 once settings are live"
---

Question: are the open pull requests merged now, with their problems dealt with in the branch that mends main?

My words in chat: "I would actually we merge all open PRs and deal with their issues in the same branch that we are
currently fixing main on" and "with bypass."

Answer: I chose all but #1354 now, and #1354 once its settings are live. The agent recommended the same.

Merged under this decision: #1365, #1356 and #1337. #1368 is the one branch that carries their fixes.

Why: merging them together and fixing in one branch ends the queue of red pull requests in one pass. #1354 waits
because it depends on settings that are not live yet; merged before them, it would break main again.

Rejected: "All of them now, #1354 included" merges #1354 before the settings it needs.

Reverse: record a new decision; a merge is not undone, and a fault it brought is mended by a new pull request.
