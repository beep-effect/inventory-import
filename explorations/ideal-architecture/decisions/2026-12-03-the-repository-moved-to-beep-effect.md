---
type: Decision
title: "The repository moved to beep-effect"
date: 2026-12-03
state: answered
---

On 2026-12-03 the agent asked me by dialog how to carry out [my November 30 decision to move the repository to beep-effect](2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md). The options were "I transfer it now (Recommended)", "You transfer it yourself" and "Wait for a quiet moment". I chose "I transfer it now", as the agent recommended.

The agent transferred `inventory-import` to `beep-effect` and read back the environments, secrets, variables, rulesets and open pull requests. They moved with the repository. The old GitHub URLs redirect.

This change points the GitHub stack and the infrastructure setup command at the new owner and updates their repository references in the tests, README badge, operations guide and clone instructions.

I decide when to enable `mergeQueue` on the ruleset and deploy the GitHub stack. In the same day's dialog I also answered these questions.

**Should Vercel and CodeRabbit stay on this repository?** Both apps are installed on all of beep-effect's repositories. Of "You narrow them yourself (Recommended)", "Keep both on it" and "Keep CodeRabbit, drop Vercel", I chose "Keep both on it", against the recommendation.

**What should we do when CodeRabbit posts "Review limit reached" on the free open-source allowance?** Of "Paid seat on beep-effect (Recommended)", "Free allowance, sessions re-ask" and "Free allowance, goal PRs only", I chose "Paid seat on beep-effect", as recommended. Buying the seat is mine.

**Should CodeRabbit reviews hold up a merge?** Of "Address, don't block (Recommended)", "Wait for its review" and "Advisory only", I chose "Address, don't block", as recommended. The session that owns the pull request fixes each comment or replies with its reason, as it does for Greptile. The merge gate still merges on green CI.
