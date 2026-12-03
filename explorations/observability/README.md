---
type: Exploration
title: Observability
description: Where the repository should use Effect's Cause, Exit, S.Defect, ErrorReporter, Formatter, Logger, LogLevel, observability and devtools modules for telemetry, metrics, logging, error analysis and teardown, and how the practice reaches the standards, the laws and the effect-first-development skill.
status: graduated
stage: graduated
next: the goal `failures-said` builds step 1 (sayCause and its two laws)
---

# Observability

Benjamin asked for the Effect primitives the repository does not use enough to be explored beside the code, for
telemetry, metrics, logging, error analysis and teardown, and for the result to reach the skills so later work uses
them. His words are in [CAPTURE.md](CAPTURE.md).

The research is four reports:

- [research/01-error-primitives.md](research/01-error-primitives.md): Cause, Exit, S.Defect, ErrorReporter and
  Formatter, read from the Effect 4 source.
- [research/02-logging-otel-primitives.md](research/02-logging-otel-primitives.md): Logger, LogLevel, Metric, Tracer,
  `effect/observability` and `effect/devtools`, with the flush and teardown facts for each runtime.
- [research/03-repo-errors-audit.md](research/03-repo-errors-audit.md): how failures are handled here today, ranked.
- [research/04-repo-logging-telemetry-teardown-audit.md](research/04-repo-logging-telemetry-teardown-audit.md):
  logging, tracing, metrics, export and teardown here today, ranked, and where guidance could live.
- [research/05-rich-spans.md](research/05-rich-spans.md): `Effect.fn`'s trailing transforms, `withSpan` and the
  combinators beside them, and the spans here where attributes pay most. Benjamin asked for it during round three.

The brief is [BRIEF.md](BRIEF.md). Each decision is one file in [decisions/](decisions/), named
`<date>-<slug>.md`; both goals came from the brief. What is deferred, and until when, is the brief's "Deferred".

## Trail

- 2026-11-29: four reports written by four agents reading the Effect source and the code, none run in the app.
  Round one answered: the packet's home, where the guidance lives, which rules become laws, and the order of work.
- 2026-11-29: rounds two to six answered (what a person reads for an interrupt, a defect and a file not kept; the
  browser as a sink; refusals, stacks, `NotSentElsewhere`, a failed Confirm in Activity; span privacy, the site
  Worker's export, the outcome attribute, the vocabulary; metrics, `ai.detail`, client abort, upstream; the
  foundation package, the `.metrics.ts` kind, the reference, two goals). Research 05 added. The brief written and
  graduated to the goals `failures-said` and `rich-telemetry`. Twenty-five decisions, each as recommended.
- 2026-11-29: two more rounds, on what was left as Benjamin's: the words of the file-not-kept line and of the two
  failure entries, sampling, the missing chunk and the moved file, a cause on `NotSignedIn`, and the deployed
  browser console. Thirty-one decisions, each as recommended. Only the collector's vendor and retention are open.
- 2026-11-29: where a screen whose code did not load is caught: `lazyScreen`, in a package that already imports the
  client and the UI. Thirty-two decisions, each as recommended.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/observability`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/observability[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
