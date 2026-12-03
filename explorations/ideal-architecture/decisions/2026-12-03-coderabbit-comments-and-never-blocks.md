---
type: Decision
title: "CodeRabbit comments and never blocks a merge"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options: ["Comment-only config", "Orchestrator dismisses", "Let it block"]
recommended: "Comment-only config"
answer: "Comment-only config"
---

On [PR #915](https://github.com/beep-effect/inventory-import/pull/915), CodeRabbit requested changes for one Minor finding. GitHub then blocked the merge under the pull request rule on `main`.

I chose “Comment-only config”, as the agent recommended. CodeRabbit posts findings as comments. The session that owns the pull request fixes each finding or replies with its reason, as I decided in [“Address, don't block”](2026-12-03-the-repository-moved-to-beep-effect.md). The repository config keeps CodeRabbit from requesting changes or approving the pull request.
