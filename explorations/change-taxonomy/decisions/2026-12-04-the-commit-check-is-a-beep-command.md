---
type: Decision
title: "What checks a commit message: a beep command, commitlint, or both"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A beep command, commitlint's parser inside"
  - "commitlint with its own config"
  - "commitlint in the hook, a beep command in CI"
recommended: "A beep command, commitlint's parser inside"
answer: "A beep command, commitlint's parser inside"
---

# What checks a commit message

## Question

Benjamin's first thought was commitlint. The rules this packet points at are mostly not header rules: scopes drawn
from the workspace graph, trailers required by the change's derived profile, `Advances:` resolved against a goal's
`PLAN.md`. Which tool owns the check, in the `commit-msg` hook and in CI over a pull request's range?

## Answer

Benjamin chose "A beep command, commitlint's parser inside"; the agent recommended the same (dialog, 2026-12-04).

## Options

- **A beep command, commitlint's parser inside.** `bun run beep commits check` decodes the message with
  `@commitlint/parse` into an Effect Schema and applies the rules in Effect, reading the workspace graph and the docs
  index the CLI already has. One command for the hook, the pre-push and CI.
- **commitlint with its own config.** `commitlint.config.ts` with the conventional preset and a `scope-enum` fed by a
  beep command. The standard tool; the profile-dependent rules need plugins.
- **commitlint in the hook, a beep command in CI.** Fast header lint locally, the deep checks hosted.

Recommended: the first, because the hard rules need the repository's own graph and two engines would print two
kinds of message for one mistake ([research 03](../research/03-commit-taxonomy-ideation.md#where-commitlint-fits)).

## Reversing it

A new answered decision that supersedes this one, before any goal builds on it.
