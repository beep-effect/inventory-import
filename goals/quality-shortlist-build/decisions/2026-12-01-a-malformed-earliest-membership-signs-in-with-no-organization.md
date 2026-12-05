---
type: Decision
title: "A malformed earliest membership signs in with no organization"
date: 2026-12-01
state: answered
governs:
  - packages/access/host/src/AuthOptions.config.ts#StoredMembershipUnreadable
---

Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the recommended
option.

**Decision:** A new session opens in the person's earliest organization, read from their earliest `member` row
(`databaseHooks.session.create.before` in `packages/access/host/src/internal/authOptions.ts`). When that row's
organization does not decode as an id the app reads, should sign-in go ahead with no active organization, or fail?

**Answer:** Go ahead with no active organization. The person signs in and lands on the organization picker, or on the
screen for someone in no organization. The row is logged as a named defect (`StoredMembershipUnreadable`) with the
row's id and the column, never the person's email or the stored value.

**Why:**
- One bad stored row never locks a person out of the app.
- The fault still reaches whoever reads the logs, named by row and column, so it can be mended.
- Rejected: fail sign-in. The person would see the sign-in failure sentence and could not get in until the row was
  fixed, for a fault that is the database's, not theirs.

**Where:** `earliestOrganization` in `packages/access/host/src/internal/authOptions.ts`. The held finding is access-host
`authOptions.ts:227` (answer 24, part 31 of the plan).
