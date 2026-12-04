---
type: History
title: Private session links to first-parent merges
description: What the link reader counts, how its rule assigns confidence and where its evidence ends.
---

Run `bun run beep agents links OWNER/REPO` on the rebuild machine. The command also accepts `--enrollment FILE` and `--data DIRECTORY`. Its first line reports the number of first-parent commits with session Git evidence over all first-parent commits at the fetched main tip. It reports additional commits with only an opener claim separately. Subsequent lines are private Link JSON for local use.

Rule version 1 requires a recorded session from the enrolled repository that started by the merge time. A recorded branch matching a single observed same-repository PR head gets confidence 0.70. Default branches, detached HEAD, fork heads and reused head names supply no branch evidence. A matching opener ID and harness from the versioned footer supply a claim with confidence 0.25 alone. Corroboration retains both evidence kinds. These scores are rule weights. The local Witness generation supplies sessions; a changed generation or failed forge read stops the command. The T3 crosswalk can become evidence when its capture is available.

[Benjamin's decision](../../../explorations/agent-metrics/decisions/2026-12-03-keep-the-current-pull-request-footer.md) keeps the existing public footer. The test captures invented sessions, rebuilds a local Witness partition and exercises the command with a local Git remote and synthetic forge replies.
