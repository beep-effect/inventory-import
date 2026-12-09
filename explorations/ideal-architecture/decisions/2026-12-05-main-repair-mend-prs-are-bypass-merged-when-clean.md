---
type: Decision
title: "Each main-repair mend pull request is bypass-merged when its owner reports it clean"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Bypass-merge each when clean"
recommended: "Bypass-merge each when clean"
answer: "Bypass-merge each when clean"
---

Question: how do the mend pull requests that repair main land?

Answer: I chose to bypass-merge each when it is clean. The agent recommended the same.

The other labels offered in the dialog were not preserved, so `options` lists only the recommended label, which was
also the answer.

Method, for each mend pull request:

1. Its owner reports it clean, with its head SHA.
2. A temporary bypass for RepositoryRole 5 is added to ruleset 28105025.
3. The pull request is merged pinned to that SHA, so nothing pushed after the report lands.
4. The bypass is removed, and the ruleset is compared with its state before the bypass to verify by diff that it is
   back as it was.

Why: the gate refuses while main is red, and a mend is what turns main green, so the gate cannot land it. Pinning the
merge to the reported SHA and removing the bypass at once keeps the exception to the one commit that was checked.

Rejected: the other options were not preserved; waiting for the gate would never land a mend while main is red.

Reverse: record a new decision; once main is green, mends go through the gate like any other pull request.
