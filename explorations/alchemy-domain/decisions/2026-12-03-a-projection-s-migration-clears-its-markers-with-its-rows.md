---
type: Decision
title: "A projection's migration clears its markers with its rows"
date: 2026-12-03
state: answered
---

**Decision:** host-20. A projection's marker is keyed by its event's place alone, not by the projection's version. A
rebuild at a new version over kept markers therefore writes nothing: the test of `ItemRows` rebuilt at a new version
shows it. What must a migration of a projection's store do with the markers before the version is raised?

**Answer:** clear them with the rows. The migration that empties a projection's rows deletes that projection's
markers in the same migration, and only then is the version raised. The notes on `ItemRows`, `DraftRows` and
`ImportBatches` say so.

I chose; the agent recommended the same. The other two were to put the version in the marker's key, which needs a
migration of the marker table and a change to all three D1 adapters, or to leave the rule unwritten.

**What it changes:** nothing stored. It is a rule for the next migration of a projection's store.
