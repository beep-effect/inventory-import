---
type: Decision
title: "change classification, round four: where the profile is asked, when it cannot be decided, and the local commands"
date: 2026-11-29
state: answered
superseded_by:
  - "explorations/check-selection/decisions/2026-12-05-a-run-starts-with-one-cheap-job#each job asks for itself, after its install"
---

Question: where in a run is the profile computed (the classifier is a `beep` command and needs an install, about
20 s; the two required gates fail unless each part's result is `success`); what happens when it cannot be decided;
and what changes locally (`check changed` holds 4 always-run files, `check affects` 9, so a change to only
`.bun-version` or a patch plans too little)?
Answer: I chose each; the agent recommended the same each time.

- In each job, as `two-reviewers` does: the job installs, asks the profile for itself and skips its own steps when
  the change cannot reach it. It still ends `success`, so the two gates stay as they are and never learn to accept
  `skipped`, and a code change starts no later. A documents-only run costs each runner about 20 s. Rejected: one
  classify job first, 20 s on every code change and a gate that must tell one `skipped` from another; that job
  rewritten to need no install, a second implementation outside the CLI's tests.
- Unreadable runs everything; a crash is red. A diff, base commit or manifest the classifier cannot read gives the
  profile "everything", with the reason in the log. The command failing fails the job. A skip only ever follows a
  successful answer that says so. Rejected: a crash also running everything, which hides a broken classifier; any
  doubt failing the job, which blocks a branch's first push.
- One shared table, the same commands: `check changed`, `check affects` and the profile read one always-run list and
  one documents table. `bun run check:changed` before a commit and `bun run check` before a push stay as they are.
  Rejected: a push check that asks the profile; leaving the local commands and their gap alone.

Reverse: give `check changed` its own list back; move the profile to a first job by adding one and an `if:` on the
others, with the gates taught which results count.
