---
type: Decision
title: "change classification, round three: main, a change to the rules, the other workflows, and the evidence"
date: 2026-11-29
state: answered
superseded_by:
  - "explorations/check-selection/decisions/2026-12-05-the-merge-group-proves-and-main-replays#main always runs everything"
  - "explorations/check-selection/decisions/2026-12-05-the-run-everything-list-narrows-on-all-four-paths#every manifest runs everything"
---

Question: is a push to main classified; how is a pull request kept from loosening its own skip rules (beep-effect
reads its patterns from the base commit; here the dependency graph must come from the head); do the preview deploy
and the fallow audit follow the profile; and what evidence is asked for before a skip is enforced?
Answer: I chose each; the agent recommended the same each time.

- Main always runs everything; only pull requests are classified. A wrong skip on a pull request turns main red
  within one run. Release branches as main. Rejected: classifying pushes too, which leaves only the nightly to catch
  a wrong skip; classifying main for documents only.
- A change to the rules runs everything: the documents table, the classifier's source, the workflows that ask it and
  every workspace manifest are on the always-run list. Rejected: reading the patterns from the base commit, a second
  mechanism beside a graph that comes from the head, and a pull request that fixes a pattern could not use its fix;
  both.
- Both follow the profile: a documents-only pull request gets no preview and no fallow audit, and a code change that
  does not reach the app or the infra package gets no preview; the run says why in one line. Neither is a required
  check. Rejected: a preview on every pull request; leaving `deploy.yml` and `fallow.yml` alone.
- A replay over merged history, then enforce: a command classifies every merged pull request and compares with what
  CI did; a job the profile would have skipped that was red is a miss, and the count must be zero. It is run again
  whenever the table or a job's subjects change. Rejected: a shadow period, which keeps paying the full run; the
  classifier's own tests alone.

Reverse: classify pushes by giving the command `github.event.before` as its base on a push; drop a workflow's
profile step to have it run on every pull request again.
