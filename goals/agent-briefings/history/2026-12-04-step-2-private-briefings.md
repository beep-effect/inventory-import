---
type: History
title: Private package and skill briefings
description: The hourly briefing builder publishes with the Witness generation and the local host reads it over MCP.
---

The [rebuild machine timer](../../../packages/tooling/tool/agent-record/systemd/agent-briefings.timer) runs at minute
20 past the hour, after the hourly outcome sweep. Its
[service](../../../packages/tooling/tool/agent-record/systemd/agent-briefings.service) uses the same private enrollment
and rebuild credential as the sweep. The command builds a briefing for each package and skill in the pinned tree of
each enrolled repository.

The builder keeps references to a revert that names a first-parent commit and changes the subject's files, a decision
against the recommendation with an explicit `governs` entry, or a filed quality hold with a stated file location.
It dates the hold from the Git commit that recorded its ledger row. Private review-round receipts have no writer
yet. The briefing includes the commit considered, build time, event count, and counts of repository-attributable
unread transcript sources and capture receipts, and of first-parent commits without witnessed session links.
Run-level diagnostics that cannot be assigned to a repository stay in the rebuild report.

The rebuild writes briefing objects to the private R2 generation before it advances the Witness pointer. The
`get_briefing` tool takes a package or skill name and uses the same enrolled-machine credential as `witness_sql`.
The ingest Worker checks active enrollment and the current generation on every briefing read. An ordinary shared
rebuild retains the last briefing publication and its original coverage stamp. An erase rebuild clears that
publication. Briefings become available again after the next successful scheduled build.

The synthetic tests exercised Git outcome selection and the CLI-to-MCP path through a Miniflare R2 bucket. A generated
marker was present in the captured session, absent from the stored briefing, and absent from the Git tree. The test
read back only the stated outcome and refused a cross-repository read and a publish attempt using the read credential.
The service and timer passed unit verification. The timer has not been activated and the Worker has not been deployed.
