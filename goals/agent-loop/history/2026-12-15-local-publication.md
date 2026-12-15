---
type: History
title: Local publication for the weekly loop
description: The briefing rebuild now stages enrolled evidence together. The rebuild machine passed the GitHub and service isolation probes.
---

# Local publication for the weekly loop

Following the [missing local record](2026-12-15-operational-readback.md), Benjamin chose to
[keep one local generation](../../../explorations/agent-metrics/decisions/2026-12-15-the-briefing-rebuild-keeps-local-loop-evidence.md).
The [briefing rebuild](../../../packages/tooling/tool/agent-record/src/SharedRebuild.task.ts) stages the
enrolled repositories' Witness partitions and digest-verified redacted segments on the destination filesystem.
After the Worker confirms publication, a rename switches the local tables link. A replay cut resolves the link
once and reads segments from that directory. A missing digest stays missing.

## Readback on dankserver

The installed GitHub CLI rejected `--slurp`. A newer CLI installed on the record jobs' search path also
rejected combining that flag with `--jq`. The opener and outcome readers now project one page at a time.
The opener-claims and briefing-evidence commands each returned a nonempty result on the runtime checkout.
Neither reply was printed. The earlier partition failures had no diagnostic beyond the failure to write.
Transfers now retry transient failures, with the final Worker generation switch excluded from retries.

The [weekly service](../../../packages/tooling/tool/agent-record/systemd/agent-loop.service) passed systemd
verification. A transient unit with the same Bubblewrap mounts and environment started the weekly command's
help, saw enrollment and the loop credential, and had a read-only local record. It could not see the writer
token, the rebuild environment file, the rebuild credential or the host's download directory. The weekly
timer remained active and unchanged.

The updated rebuild started at 13:31 UTC. This startup check establishes neither a completed publication
nor a count of eligible sessions. Step 3 remains open.
