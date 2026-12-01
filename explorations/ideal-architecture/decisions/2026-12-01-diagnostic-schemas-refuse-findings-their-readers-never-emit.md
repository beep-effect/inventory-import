---
type: Decision
title: "The file readers' diagnostic schemas refuse findings their readers never emit"
date: 2026-12-01
state: answered
---

**Decision:** 4 findings where an exported diagnostic schema accepts findings its reader never emits, for example csv CsvDiagnostic.schema.ts:126: MixedTerminators with two identical endings. Others are RaggedRecord with zero width and TooManyBytes under its own cap (:104), DuplicateHeader with an empty name (:189), and vocabulary SeveralMarks with keys in any order (Pointer.ts:488). Nothing stores these, and generated tests can pass on impossible findings. Tighten them? Held by the package quality loop; shortlist round 5 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "Diagnostics").

**Answer:** Tighten all 4. The schemas refuse what the readers never produce, so nothing valid is refused and generated tests stop passing on impossible findings. I chose; the agent recommended the same.

**Why:** Nothing valid is refused, and generated tests stop passing on impossible findings. Rejected: Leave as is (The codecs keep admitting impossible findings).

**Where:** `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:126`, `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:104`, `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:189`, `packages/foundation/modeling/vocabulary/src/Pointer.ts:488`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
