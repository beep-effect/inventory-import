---
type: Decision
title: "My resolution of the main merge on the ontology branch is restored as a new commit"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Restore mine as a new commit
  - Keep the agent's main-side merge
  - Hold; I'll look first
recommended: Restore mine as a new commit
answer: Restore mine as a new commit
---

I chose; the agent recommended the same.

I merged `origin/main` (bda63a045) into `@experiment/alchemy-ontology` as 186047ea7. That merge never reached GitHub.
An agent session reset the branch and made its own merge, 739e75eec, taking main's side in every conflicted file.
That one was pushed and is the head of pull request #1392. My merge's tree comes back as commit 75dc23b24 on top of
739e75eec, so the branch's history is not rewritten and nothing is force-pushed. 739e75eec stays in the history. Its
resolution is replaced by mine, which differs from it in four files: the sign-in and trial sign-in routes of
access, and two of the app's server-test helpers. Keeping the agent's merge as it was, and
holding until I had looked, were not chosen.
