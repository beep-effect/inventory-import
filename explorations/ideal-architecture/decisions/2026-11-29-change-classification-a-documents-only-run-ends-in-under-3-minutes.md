---
type: Decision
title: "change classification: a documents-only run ends in under 3 minutes"
date: 2026-11-29
state: answered
---

Question: a pull request that changes documents only now ends in 2 min 12 s (#204) to 2 min 15 s (#198) on `rest`,
where the same pull request took about 11 minutes before, and the goal's SPEC asks for under 2 minutes. The root laws
are 109 s of it, about 50 commands run one after another, the longest about 9 s; checkout, setup and the install are
about 17 s. What should the target be?
Answer: I chose; the agent recommended the same.

- Under 3 minutes, and the goal closes on it. The miss is 15 s on a run that was 11 minutes. Making the root laws
  faster helps every pull request, not only a documents-only one, so it is a step of
  [ci-speed](../../../goals/ci-speed/PLAN.md), not of this goal.
- Rejected: keeping 2 minutes with one more step here that runs the root laws side by side; keeping 2 minutes by
  skipping the laws a document cannot fail, which reopens round one's answer that a documents-only change runs every
  root law; closing with the line left unmet.

Reverse: put "under 2 minutes" back in the SPEC's acceptance and reopen the goal with a step for the root laws.
