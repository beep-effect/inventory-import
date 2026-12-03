---
type: Decision
title: "the grey line under a page's title stays one line on a desk"
date: 2026-12-03
state: answered
---

Line 4 of `DECISIONS.md`'s "Known wrong or missing", in step 9 of this goal. Asked by dialog through the
orchestrator, the recommended option first.

**Question:** on a phone the grey line under the Result step's heading (who, when, values fixed) now wraps, every
word shown. On a desk, at 1440 px, the same line is cut too ("…20 values fixed for you in 1…"), as the four buttons
leave the title 434 px. Should it wrap at every width?

**Answer:** I chose to keep it one line on a desk; the agent recommended the same. It wraps on a phone, and on a desk
it stays one line with the whole line in its tooltip.

**Why:**
- On a phone, where the line was cut worst, every word is now shown.
- The desk keeps one quiet line under the title, and the tooltip holds the rest; a later change to the page's layout
  can give the title more room.
- Rejected: wrap at every width. Every word would show everywhere, but on a page with a long line the table moves
  down about 20 px.
- Rejected: wrap on the Result step alone. The page that needs it would get it, but that is a change to
  `packages/catalog/web`, which waits for ui-grammar step 12.

**Where:** `PageHeaderLine` in `packages/foundation/ui-system/ui/src/PageHeader.component.tsx`. Row 4 of
[step 9](../PLAN.md#step-9-known-wrong-or-missing).
