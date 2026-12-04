---
type: Decision
title: "Launching a goal authorizes the merge of its pull requests"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Launch authorizes gate-merge"
  - "Ask once per goal"
  - "You merge every PR"
recommended: "Launch authorizes gate-merge"
answer: "Launch authorizes gate-merge"
---

Question: a goal is done only when its pull requests are merged, and no agent merges unless I ask in that message.
When I launch `/goal` on a packet, what merge authority does the run have?

Answer: I chose that the launch is the ask. The agent recommended the same. Launching `/goal` on a goal packet
authorizes the run to merge that goal's pull requests when they are green, through
`bun run beep pr merge <n> --wait --head <sha>` and no other way. A step the plan names as mine stays mine, its
merge included. The launch authorizes no deploy, no secret, no push to `main` and no merge of anything that is not
the goal's.

Rationale: without it a goal run ends at "pull request open" and can never reach done on its own, which is how runs
came to be marked complete early. I had been giving this authorization goal by goal already.

Reverse: record a new decision that supersedes this one; the rule in `CLAUDE.md`, "How we work", goes back to a
merge only when asked.
