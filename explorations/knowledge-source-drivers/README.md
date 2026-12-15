---
type: Exploration
title: Knowledge source drivers
description: Effect-native access to existing workplace prose for future knowledge ingestion.
status: active
stage: shape
next: Does the brief match the first Google Drive and Docs driver?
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

## Next question

Does the brief match? Live authorization, the next provider and storage policy stay deferred until
there is an approved workspace, a second consumer or an ingestion goal respectively.

## Trail

- 2026-12-15 — Benjamin requested drivers for existing workplace material. Checked the port plan,
  Distilled and provider documentation. Five dialog answers shaped the first proof.
