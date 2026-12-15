---
type: Exploration
title: Knowledge source drivers
description: Effect-native access to existing workplace prose for future knowledge ingestion.
status: graduated
stage: graduated
next: The google-workspace-driver goal is ready for a separate implementation run.
---

# Knowledge source drivers

How can a future knowledge importer read a procedure, identify a correction and stop serving it
when access ends? Start with a synthetic Google Doc. The [source inventory](research/01-source-inventory.md)
covers all nine candidates and the [brief](BRIEF.md) bounds the first build.

## Decisions

- [Existing AI content first](decisions/2026-12-15-existing-content.md)
- [Ingestion reads first](decisions/2026-12-15-read-scope.md)
- [Google Drive and Docs first](decisions/2026-12-15-first-source.md)
- [Wrap compatible Distilled SDKs](decisions/2026-12-15-sdk-boundary.md)
- [One delegated user and an allowlisted folder](decisions/2026-12-15-google-scope.md)
- [Approval of the brief](decisions/2026-12-15-google-workspace-brief-matches.md)

## First goal

The [Google Workspace driver](../../goals/google-workspace-driver/SPEC.md) is scoped and unstarted.
Live authorization, the next provider and storage policy stay deferred until
there is an approved workspace, a second consumer or an ingestion goal respectively.

## Trail

- 2026-12-15 — Benjamin requested drivers for existing workplace material. Checked the port plan,
  Distilled and provider documentation. Five dialog answers shaped the first proof.
- 2026-12-15 — Benjamin approved the brief. Graduated to the Google Workspace driver goal and stopped at planning.
