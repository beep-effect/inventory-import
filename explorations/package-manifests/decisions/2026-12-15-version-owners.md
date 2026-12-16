---
type: Decision
title: Keep app-only releases and prepare Changesets for publication
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep app-only releases and prepare Changesets for the first published package"
  - "Use Changesets now for independent versions and changelogs on changed owned libraries, keeping the app release separate"
  - "Give all owned libraries a coordinated Changesets version like Effect’s fixed group, keeping app releases separate"
recommended: "Keep app-only releases and prepare Changesets for the first published package"
answer: "Keep app-only releases and prepare Changesets for the first published package"
---

## Question

Which versions should change automatically?

## Answer

Keep app-only releases and prepare Changesets for the first published package.

## Rationale

Benjamin chose the recommendation. This preserves [release cut](../../../docs/releasing.md) and the [compatibility decision](../../versioning/decisions/2026-12-15-release-identity-plus-per-surface-compatibility-identities.md). Neither independent private bumps nor a fixed group describes an independently shipped artifact today. Keep upstream versions with vendor updates.

## How to reverse

Revisit the architecture release ruling before introducing private package releases. Prove that only one writer can change each version.
