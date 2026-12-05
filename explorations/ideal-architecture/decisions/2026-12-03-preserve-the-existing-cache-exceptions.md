---
type: Decision
title: "Preserve the existing cache exceptions"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Preserve the existing cache exceptions"
  - "Require every law to replay"
recommended: "Preserve the existing cache exceptions"
answer: "Preserve the existing cache exceptions"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-which-uncached-laws-are-reopened#promises:check among the laws that are never cached"
---

I chose to preserve the existing cache exceptions. The agent recommended the same. When the inputs are unchanged,
each cacheable law must replay and each explicitly uncached law must run. Changing a tracked input must cause the
cacheable law that reads it to run again.

This settles the acceptance check for [root-scripts](../../../goals/root-scripts/SPEC.md). When the laws
[moved to the tooling package](2026-12-03-the-laws-turbo-tasks-move-to-the-tooling-package.md), they kept their
cache settings. Some laws read state outside the files Turbo hashes. For example, the tracked-ignored check reads
the Git index, which can change even when every working file has the same contents.
