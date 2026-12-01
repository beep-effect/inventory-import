---
type: Reference
title: "Schema and unions, census of packages/foundation/primitive/observability"
description: The 5 places the census of 2026-11-30 found in packages/foundation/primitive/observability, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
from: explorations/ideal-architecture
---

# Census of `packages/foundation/primitive/observability`

Read at `739d05b0`. Paths are from `packages/foundation/primitive/observability/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | U7 | C23 | `src/Logging.ts:41` | LogFormat / loggers | LogFormat is a bare S.Literals(['pretty','json','logfmt','structured']) rather than a LiteralKit, unlike every other word set in the package (Keys.vocab.ts uses LiteralKit); the per-format selection loggers[settings.format] (line 112, 245) is an exhaustive Re… | const LogFormat = LiteralKit(["pretty","json","logfmt","structured"]).pipe($I.annoteSchema(...)); optionally select via LogFormat.$match | S |  | open |  |
| 2 | T5 | C16 | `src/Logging.ts:157` | shortName | Derives an error's short name by hand (Str.split(name,'/') then A.last, so '@beep/inventory/kernel/AccessError/Forbidden' reads 'Forbidden'), duplicating the same rule inside Span.rules.ts errorType; used for the refusal line and the refusals metric label at… | Reuse the one ErrorType schema/derivation from Span.rules.ts (decodeTo with SchemaGetter.transform(lastSegment)) instead of a second private copy | S |  | open |  |
| 3 | T3 |  | `src/Logging.ts:167` | isTraceId | A hand regex predicate /^[0-9a-f]{32}$/ via Str.match decides whether span.traceId is acceptable as the 'reference' annotated on a defect's log line (referenceOf, line 170). | export const TraceId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe($I.annoteSchema("TraceId", ...)); referenceOf filters with S.is(TraceId) | S |  | open |  |
| 4 | T3 | C22 | `src/Span.rules.ts:152` | errorType | A typeof wall over unknown (P.hasProperty(error,'name') && P.isString(error.name) && Str.isNonEmpty) then Str.split on '/' keeping A.last, falling back to 'unknown', to derive the error.type word. | An ErrorType schema: S.Struct({ name: S.NonEmptyString }).pipe(S.decodeTo(S.String, { decode: SchemaGetter.transform(lastSegment), encode: SchemaGetter.passthrough() })), read via S.decodeUnknownOpti… | S |  | open |  |
| 5 | U2 |  | `src/Span.rules.ts:163` | outcomeOf / outcome | A nested ternary over Cause.hasInterruptsOnly / Cause.hasDies plus Exit.match in outcome picks 'interrupted' \| 'defect' \| 'refused' \| 'ok' and decides by hand whether 'error.type' is present ('defect', a failure name, or absent): the outcome word governs w… | An OutcomeAttrs union built from the existing Outcome LiteralKit: Outcome.mapMembers(...) to Ok, Refused{error.type}, Defect, Interrupted, .pipe(S.toTaggedUnion("app.outcome")), with static fromCause… | S |  | open |  |
