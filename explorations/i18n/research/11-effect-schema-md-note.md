---
type: Research
title: "A note for Effect: three passages of SCHEMA.md that the 4.2.0 source no longer matches"
description: "A draft issue for Effect-TS/effect, for Benjamin to post, naming three passages of packages/effect/SCHEMA.md on issue messages that differ from the source at 07c9262e7, each with its file and line."
from: explorations/i18n
---

# A note for Effect, as a draft

Benjamin sends this himself (`decisions/2026-12-03-effect-note-drafted-for-benjamin.md`). The findings are report
02's, checked again in [report 10](10-checked-claims.md), claims 1 to 3, against `~/YeeBois/references/effect/effect`
at `07c9262e7` (`packages/effect` 4.2.0). Not verified: whether `main` has moved since, so re-read the three lines
before posting. Paths below are relative to `packages/effect/`.

## The text

**Title:** SCHEMA.md: three statements on customizing issue messages no longer match the source

In `SCHEMA.md`, the section "Customizing messages" differs from `src/SchemaIssue.ts` and `src/Schema.ts` in three
places. Found while designing localized messages on 4.2.0.

1. **Precedence.** `SCHEMA.md:6655` says "If a schema has a `message` annotation, it will take precedence over any
   formatter hook." In the source, `findMessage` is called only from `defaultLeafHook` and `defaultCheckHook`
   (`src/SchemaIssue.ts:1185`, `:1252`, `:1461-1478`), and the walker calls whichever hook it was given
   (`:1332-1375`). So a custom `leafHook` or `checkHook` passed to `makeFormatterStandardSchemaV1` overrides
   `message`, `messageMissingKey` and `messageUnexpectedKey`, unless the hook reads the annotation itself.
2. **Function-valued messages.** `SCHEMA.md:6772` says inline messages "can either be plain strings or functions
   that return strings". The three annotations are typed `string | undefined` (`src/Schema.ts:18834`, `:18857`,
   `:18861`, `:19023`), and `findMessage` uses the value only when `typeof message === "string"`; a function is
   ignored and the default sentence is shown.
3. **`meta._tag`.** The hooks example at `SCHEMA.md:6741-6747` switches on `issue.filter.annotations?.meta._tag`
   (`"isMinLength"`, `meta.minLength`). Built-in checks no longer carry `meta`; they carry
   `representation: { id: "effect/schema/isMinLength", payload }` (`src/Schema.ts:8494-8497`,
   `RepresentationAnnotation` in `src/SchemaRepresentation.ts`), and there is no `meta` in `Schema.ts` or
   `SchemaAST.ts`.

Which side is intended in 1 and 2, the document or the code? For a localized formatter the documented behaviour of 2
(a function evaluated at format time) would be useful, and for 1 either is workable once stated. Happy to send a pull
request for the document once that is settled.
