---
type: Decision
title: "Hosted full-tier checks can close Schema and Unions"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept hosted full-tier evidence (Recommended)"
  - "Require a standalone check:full pass"
recommended: "Accept hosted full-tier evidence (Recommended)"
answer: "Accept hosted full-tier evidence (Recommended)"
decides: goals/schema-and-unions#11
---

The independent `bun run check:full` run stopped before it produced a result. Benjamin directed the final pull
request to hosted CI while workstation compute is constrained. The question was whether the hosted results could
satisfy the full-check requirement once the jobs pass on the final candidate.

On December 4, Benjamin chose **Accept hosted full-tier evidence (Recommended)** in the dialog. Record the
passing hosted jobs and their candidate in the [closure evidence](../history/2026-12-03-step-11-close.md) before
marking the full-check requirement complete. After the hosted workflow passed on `a79ca0c68`,
Benjamin confirmed through the dialog that this run satisfies the requirement. The integrated Preview
and final merge gates still apply.
