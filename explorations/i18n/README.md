---
type: Exploration
title: Internationalization
description: How every word a person or a developer reads here (screens, failures, the ontology's labels, schema and OpenAPI annotations) comes to be said in their language, and which libraries and services do it.
status: graduated
stage: graduated
next: See the completed locale-foundations goal for implementation and acceptance evidence.
---

# Internationalization

Benjamin's request is in [CAPTURE.md](CAPTURE.md). The plan is [BRIEF.md](BRIEF.md). Decisions are one file each in
`decisions/`.

| Report | What it holds |
| --- | --- |
| [01](research/01-where-the-words-are.md) | A census of every surface here that says something to a person |
| [02](research/02-effect-and-localized-words.md) | Effect 4.2.0: Schema issue hooks, annotations, OpenAPI, where a locale travels |
| [03](research/03-general-translation.md) | General Translation, from its documentation and source |
| [04](research/04-libraries.md) | The libraries, compared |
| [05](research/05-translation-services.md) | The services and pipelines that produce a translation |
| [06](research/06-multilingual-ontology.md) | How FOLIO and the standards carry a label per language |
| [07](research/07-locale-beyond-words.md) | Numbers, dates, money, plurals, direction, and whose language it is |
| [08](research/08-adhd-run.md) | An ADHD run: thirty ideas under five frames, three deepened |
| [09](research/09-synthesis.md) | Three whole designs and the decisions to ask |
| [10](research/10-checked-claims.md) | Report 09's claims checked; where they differ, 10 stands |
| [11](research/11-effect-schema-md-note.md) | A draft note for Effect on three stale passages of `SCHEMA.md`, Benjamin's to send |

## Open questions

None. The brief is signed (`decisions/2026-12-03-the-i18n-brief-matches.md`) and the packet graduated to the goal
[`locale-foundations`](../../goals/locale-foundations/SPEC.md); its [closing note](../../goals/locale-foundations/history/2026-12-03-close.md) records the acceptance evidence. Deferred questions, each with its reason, are the brief's last section.

## Trail

- 2026-12-03: captured; seven research reports, an ADHD run on five frames, a synthesis and a check of its claims
  written by a workflow of nineteen agents on claude-opus-5-5.
- 2026-12-03: twenty-three decisions answered in six rounds: Spanish first, translations in git, words as Effect
  Schema data in MessageFormat 2, codes on the wire and in D1, required locale services, our own fill command with
  General Translation compared once, the ontology's labels in a sidecar per language, and a first goal of the
  foundations and one screen in about eight pull requests. The brief written.
- 2026-12-03: Benjamin signed the brief; graduated to the goal `locale-foundations`, seeded and not started. A note
  for Effect on its stale `SCHEMA.md` drafted for him to send.
- 2026-12-03: Completed the eight-step locale foundations goal with the Spanish and en-XA Review screen, download receipts and the reader locale standard.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/i18n`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/i18n[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
