---
type: History
title: check-selection step 0, the before week's method
description: What each count of the "before" week is and which command reads it, and why the week itself waits for ci-plan's census quota guard.
---

# Step 0: the method of the "before" week

Two commands read the same window of `ci.yml` runs. `bun run beep ci census` gives each event's runs, each job's
wait and work, and the time to each required name. `bun run beep ci census-pulls` adds the three counts the census
lacks ([SPEC](../SPEC.md), acceptance 1).

- **Runs read.** Every completed run of the window, every event, each once at its latest attempt, with its jobs. The
  earlier attempts are counted apart and not read.
- **Billed job-minutes.** A job's length rounded up to a whole minute, when it started, ended and was not skipped; a
  cancelled job that started counts.
- **For each merged pull request.** For each event and in all: runs started, runs cancelled, billed job-minutes and
  those inside cancelled runs, each divided by the pull requests merged in the window. This is a ratio over the
  window, every run whether its pull request merged or not, not each pull request's own runs.
- **Time to both gates.** Over first attempts of `pull_request` runs, from the run being made to the later end of the
  two required names, at p50 and p90 by nearest rank, over the runs both answered and over those both passed. A cancelled run answers nothing: its required names
  still run, and conclude failure within seconds.
- **Class of change.** A run counts in the class of its pull request, the one of its branch whose life holds the run:
  code when any changed path is not a document, documents when every path is one and the list is whole, unread
  otherwise. Pull requests and their files are read through GraphQL, not REST.

The week itself is read once ci-plan's census quota guard (its step 1b) has merged: a seven-day read is several
thousand calls to GitHub's REST API, which the guard and its disk cache keep within the hourly quota.

The plan's "Before and after" section and its "Blocker" sentence are rewritten in a branch that changes only
Markdown, as the plan law asks; this branch changes code.
