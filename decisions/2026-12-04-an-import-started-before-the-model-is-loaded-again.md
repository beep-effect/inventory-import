---
type: Decision
title: "An import started before the model is loaded again"
date: 2026-12-04
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#3
options:
  - "Say: stage it again"
  - "Stage it into the model"
  - "Wait until none are left"
recommended: "Say: stage it again"
answer: "Say: stage it again"
superseded_by:
  - "decisions/2026-12-25-imports-the-model-has-no-record-of-are-retired"
---

# An import started before the model is loaded again

**Question.** Retiring the old save (`PUT /:id/decisions`, web-19) removes the fallback Review. Only an import opened
before uploads were staged through the catalog's model still uses that Review: every new upload is staged through
the model. What does such an import show once the fallback Review is gone?

**Answer.** A plain notice in place of the review: the import was started before an update and can no longer be
reviewed, so the file is loaded again. An editor gets Remove beside the notice. Nothing old is converted, so the
decisions saved on it are made again on the new upload. This follows the 2026-11-29 decision that dropped old
browser entries in the same way.

I chose; the agent recommended the same. The other options were to stage the old draft into the model when it is
opened (its saved decisions would still not carry over), or to keep the fallback until a count on staging and
production shows no such import is left.

**What it changes for the person:** someone who opens an import from before the update sees the notice, not a review.
They load the file again and redo their decisions. Imports started since then are unchanged.
