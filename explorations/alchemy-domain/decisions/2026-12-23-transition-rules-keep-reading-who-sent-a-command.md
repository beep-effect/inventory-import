---
type: Decision
title: "Transition rules keep reading who sent a command, through our patch"
date: 2026-12-23
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the patch"
  - "Move the rules, as a goal"
  - "Move them one at a time"
recommended: "Keep the patch"
answer: "Keep the patch"
---

Asked once the Alchemy pin had moved to `06c177d` (#2316). Upstream took the request's context away from transition
rules on purpose ([#4538](https://github.com/alchemy-run/alchemy/pull/4538)). 15 of our 21 `*.transition.ts` files ask
`CurrentActor`, for rules such as "a viewer changes nothing" and "only its own organization takes a call".
`packages/patches/alchemy-domain/13-a-rule-reads-who-sent-it.patch` keeps them working.

**Question:** do we keep the patch, or move the rules to read the sender from the events?

**Answer:** I chose to keep the patch; the agent recommended the same. Neither the app nor the stored data changes, and
the rules stay proven as they are.

**Why:** many events record who acted, but few record the person's role. Moving the rules means storing more about the
sender and giving older events a stated reading where the role is missing. Rejected: doing that now as a goal, and
moving each rule when its file is next changed, which leaves two ways to write such a rule for a while.

**What it costs:** a 133-line patch to carry through each repin. Upstream is unlikely to take it, since the removal was
deliberate. We look at this again if a repin makes the patch hard to re-apply.
