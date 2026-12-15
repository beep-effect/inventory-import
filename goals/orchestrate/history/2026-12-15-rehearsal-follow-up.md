---
type: History
title: Orchestrator rehearsal follow-up
description: How the CLI handles delegated role changes and missing GitHub reads after rehearsal findings 6 and 7.
---

# Rehearsal follow-up

See the [original rehearsal](2026-12-13-the-rehearsal.md#findings).

Finding 6 exposed two possible identities. A successful T3 parent walk gives the owning thread. A missing CLI,
a failed lookup or a timeout leaves the caller's thread id in the provenance footer. The rehearsal did not record
which lookup path ran on December 13. The role now checks the calling T3 id before provenance and refuses
delegated callers and handover targets. The footer still follows its existing ownership rules.

For finding 7 the sweep retains other results after a GitHub read fails. It names unavailable sources, heads and
runs. A missing head or failed review query leaves the affected rows incomplete. Unread red jobs still count as
introduced pending verification. The call budget stays the same.

The CLI tests simulate a failed jobs read followed by a successful comparison, a missing head, delivery to the
holder with all shared GitHub reads down, and refused delegated claims and handovers. These tests use local
fixtures. They leave the live role and timer alone.
