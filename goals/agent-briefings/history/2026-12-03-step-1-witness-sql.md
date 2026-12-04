---
type: History
title: Agent briefings step 1, local Witness SQL
description: Synthetic proof of the enrolled repository's read-only MCP tool and credential boundary.
---

[Enrolled machine only](../decisions/2026-12-03-enrolled-machine-only.md) and
[Launch local host](../decisions/2026-12-03-launch-local-host.md) govern this step.

`bun run beep agents mcp --repository <owner/name>` checks local enrollment and launches the host over stdio.
The host reads the Worker origin from enrollment unless `--worker` supplies it. It reads the private credential
from `AGENT_RECORD_READ`. The Worker's administrator issues it at `POST /witness/readers` for the digest of
an active writer grant. The reader's digest can be revoked at `DELETE /witness/readers/<digest>`. Revoking the
writer grant also blocks its readers.

The shared rebuild publishes repository-scoped Witness Parquet alongside the ordinary partitions in the same
generation. The host copies the authorized partitions into a private temporary directory, opens DuckDB in
read-only mode with external access disabled and rechecks authorization before each query. After a generation
changes, restart the host to open the new snapshot. The tool returns up to 200 rows and says if it truncated
the result. Run-level unread notices without a known repository stay in the shared rebuild's coverage.

The Miniflare test uploads invented capture evidence, rebuilds it, and starts the public CLI with an MCP client.
The client lists one read-only tool and receives the invented session row. INSERT, DELETE, COPY TO and ATTACH
each return a reason and the output file is absent. The Worker refuses the writer credential on the read
routes, refuses the reader credential on evidence writes and rebuild reads, excludes a repository outside the
grant, and refuses the reader after writer revocation. DuckDB tests also check child-row scoping and refusal of
reads from local files outside the snapshot.

Verification used synthetic data only. No live deployment, enrollment or capture data was involved.
