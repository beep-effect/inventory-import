---
type: History
title: "Items saves through the member API"
description: "The work in step 4 on 2026-12-20 and the checks still open."
---

# Items saves through the member API

The Items reads (#2165), edit rules (#2168) and edit projection (#2176) merged. The next change carries the
[version with each row](../../../explorations/alchemy-domain/decisions/2026-12-20-each-items-page-row-carries-its-version.md)
and [sends EditItem from the editor](../../../explorations/alchemy-domain/decisions/2026-12-18-the-items-page-sends-edititem-itself.md).
Each Save keeps its command id across a lost answer while the page stays open. The member API owns the command
and the HTTP edit route leaves. The tests read both the seeded projection and the older import table, whose
revision counts can differ. See [the seed decision](../../../explorations/alchemy-domain/decisions/2026-12-18-a-seeded-item-starts-at-version-one.md).

Keep move 4 open through the screen checks, including two successive edits, and the fresh messy sample comparison
across Result, Items and storage. The earlier [move 4 notes](2026-12-15-move-4-close.md) describe the
bridge before these changes.
