---
type: Capture
title: "Observability: Benjamin's words"
description: Append-only, verbatim.
from: explorations/observability
---

# Capture

## 2026-11-29

> I noticed that throughout the repository we don't make use of certain effect primitives that I think we ought to
> be. I'd like it if you launched some agents to explore these primitives & the codebase looking for opportunities to
> use them as it relates to, telemetry, metrics, logging, error analysis & proper handling of teardowns
>
> The modules & schemas I'm talking about are: effect/Cause, effect/Exit, effect/Schema's S.Defect schema,
> ErrorReporter, Formatter, LogLevel, Logger, effect/observability/*, effect/devtools
>
> Somehow I want the results of this work to also contribute to additional skills or the improvement of the
> /effect-first-development skill so that such practices & modules are used in the future to enhance the
> observability & logging & error handling of our application.
