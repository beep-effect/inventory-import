---
type: Decision
title: "The holder keeps merging every ready pull request"
date: 2026-12-25
state: answered
chose: benjamin
asked: chat
options:
  - "The holder merges every ready pull request continuously"
  - "Each owner merges its own, and the holder merges when asked"
recommended: "The holder merges every ready pull request continuously"
answer: "The holder merges every ready pull request continuously"
---

# The holder keeps merging every ready pull request

**Question.** Does the orchestrator wait for an owner to merge its pull request or ask for the merge, or does it merge
each one as it becomes ready? Benjamin raised this himself in the orchestrator's thread. Nobody offered him options:
an agent wrote the two labels and the recommendation above afterwards, for the record.

**Answer.** The holder merges continuously. Benjamin's words: "We need to make a change to the /orchestrate skill so
that you (orchestrator) in this project is continuously merging PRs".

**What is the agent's reading.** Benjamin's words settle only that the holder merges continuously. The agent filled in
the rest:

- An owner may still merge its own pull request first.
- A pull request is ready when its branch is in this repository and not in a fork, it is not a draft, it has no `hold`
  label, no conflict and no unresolved review thread, every check on its current head has ended with none red, and it
  changes no file that a decision or a goal's plan has frozen.
- A pull request from a fork is never merged as standing work. The holder reads it whole and asks Benjamin.
- A wait is written on the pull request, as a draft or as the `hold` label with a comment that says why and what ends
  it.

The steps are in the [skill](../../../.agents/skills/orchestrate/SKILL.md), "Keep merging".

**Rationale.** A green pull request that waits for its owner falls behind `main` and can come into conflict. The
holder already reads every open pull request, and the merge fence already lets it through, so no code changes.

**Relation.** This adds to
[only the owner or the holder merges a pull request](2026-12-09-only-the-owner-or-the-holder-merges-a-pull-request.md)
and reverses nothing in it. The gate stays the only way to merge. It gives no leave to deploy or release.

**Reverse.** A new decision that supersedes this one. Take "Keep merging" out of the skill, give the table's green row
back to the owner, and remove the sentences that say so in `CLAUDE.md`, `docs/publication.md` and `docs/agents.md`.
