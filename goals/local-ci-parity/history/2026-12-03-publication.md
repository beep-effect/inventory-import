---
type: History
title: Publication checks evidence
description: Observations from real Git pushes and controlled draft and workflow checks.
---

# Publication checks evidence

A temporary bare remote refused a real non-HEAD push. The topic documentation run passed 290 of 290 tasks and the fixture base passed 297 of 297. Their prospective tree, `999605fd14350a94ef5918550ccc0c1e700a1431`, registered the taxonomy package without its required `docs:model`. The documentation ledger rejected it and the destination ref remained absent. The regression follows the integration failures around #988, #989, #994 and #995, and the repair in #996.

The pinned hook also exercised a raw SHA, multiple refs and concurrent linked checkout updates against temporary remotes. A stale workflow fingerprint was refused. A controlled shared-failure fixture produced draft-only evidence. Changing the untouched-base diagnostic made the same operation fail closed.

An earlier full run sent the tested commit to the temporary remote and exposed test ordering shared between the two app slow shards. The corrected selection enumerated 26 and 25 files with no overlap and all 51 discovered files covered. Both corrected slow tasks subsequently passed in the GitHub pre-push run on head `f6ed9c7bef23f8866a6960212d23ad1497fbd4c1` and base `5512406e4b48e1ab07890e3e65dc310e7f6986dc`. That push was interrupted during data-grid setup.

The [publication guide](../../../docs/publication.md) names the evidence the host must supply. A newer head or base needs its own receipt.
