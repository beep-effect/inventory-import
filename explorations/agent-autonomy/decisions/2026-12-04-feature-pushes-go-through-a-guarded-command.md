---
type: Decision
title: "Feature-branch pushes go through a guarded command"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Guarded push command"
  - "Keep raw git push"
  - "Leave prompts as they are"
recommended: "Guarded push command"
answer: "Guarded push command"
decides: goals/standing-authority#2
---

The audit of eleven harnesses changed nothing: most match a command by its prefix, so none could be shown to allow
`git push` of a feature branch while still refusing `main`, `release/*`, a tag and a force push. It also found that
Codex's rule `git push origin` already allows `main`, tags and a `+refspec`.

I chose; the agent recommended the same. One repository command refuses `main`, `release/*`, tags and force, then
pushes. Each harness allowlists that one command, and Codex's `git push origin` rule is removed. Raw `git push`
keeps the prompts it has. This is the second way to push that `CLAUDE.md` reserves to me, given here.
