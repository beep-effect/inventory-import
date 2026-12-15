---
type: History
title: "The day history on Model calls today, 2026-12-15"
description: "A follow-up to move 7 under his three answers of 2026-12-15: AllowanceDays on the usage member Api for admins, the view bounded to the last 90 closed days, and the past days listed below today's count."
---

# The day history on Model calls today

A follow-up to [move 7](2026-12-15-move-7-usage-on-durable-objects.md), under three answers of 2026-12-15:
[admins read it on Model calls today](../../../decisions/2026-12-15-admins-read-the-day-history-on-model-calls-today.md),
[it keeps 90 days](../../../decisions/2026-12-15-the-day-history-keeps-90-days.md) and
[the page keeps its words](../../../decisions/2026-12-15-model-calls-today-keeps-its-words.md). Nothing was run on the
workstation; hosted CI is the check.

- **Who reads it**: `AllowanceDays` declares `Session` and the rejections `AllowanceNotFound`, the kernel's `Forbidden`
  and `StorageUnavailable`, and joins `UsageMemberApi`. Its `validate` (`AllowanceDaysLive`) shares the organization
  check of `AllowanceToday` (`memberReading`: the key must be the actor's organization and the member record must
  still hold them, else `AllowanceNotFound`), then asks the record's role: below admin is `Forbidden` with
  `MemberRole`, the words of every admin-only call ("This needs the admin role: ask an admin there"). The role is the
  record's at the read, so an admin made an editor sees nothing more at the key's next change.
- **How long**: `AllowanceDaysState.close` keeps the last `daysKept` (90) closed days, by count of closed days; a day
  with no call is never closed, so 90 entries can span more than 90 calendar days. The view's `version` is 1, so each
  key rebuilds in place from its `DayClosed` events, which stay.
- **The page**: `PastDays` below the two counts, on the atom `allowanceDaysOf` (the view's `watch`): a table "Day" and
  "Used", newest first, each day written as its UTC date; a skeleton while loading; "No past days yet" when none has
  closed; `ReadFailed` "The past days could not be read" with the reason and Try again.
- **Tests**: a story of the 90-day bound (91 days closed, the oldest gone); two Api tests (an admin reads, an editor
  and a viewer are refused `Forbidden`; another organization's admin is refused `AllowanceNotFound` and reads only
  their own days); a web test of the section's four states; the member Api's refusals test. Two mutants added
  (`days-validate-admin`, `days-kept`), `view-validate` moved to `memberReading`. The lock and the proof's path counts
  do not change: no rule and no `decide` or `evolve` of the aggregate moved.

Not covered: anything run (tests, proofs, mutants are CI's), the page seen on screen.
