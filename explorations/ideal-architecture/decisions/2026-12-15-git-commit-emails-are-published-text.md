---
type: Decision
title: "git's commit emails are published text, an SF-2 exception"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#7
chose: benjamin
asked: dialog
options:
  - "Add the exception"
  - "Redact both fields"
recommended: "Add the exception"
answer: "Add the exception"
---

# git's commit emails are published text, an SF-2 exception

I chose; the agent recommended the same.

## Question

Wave D, git: `CommitLogEntry.authorEmail` and `NotesCommit.email` in `src/GitModels.schema.ts` hold a commit's author
and committer email, which git writes into every commit. The SF-2 law (`schema-types:check`) redacts every schema field
named `email`. Redacting them would change both fields to `Redacted` and reach the parsers, the fast-import ident, a
service guard and many tests. Add an exception, as github's `BotIdentity` email has, or redact both fields?

## Answer

Add the exception. The SF-2 list gains two places for `packages/drivers/git/src/GitModels.schema.ts`, with the reason
that git's commit author and committer emails are published commit metadata, not a credential. Both fields stay plain
strings, as upstream has them.
