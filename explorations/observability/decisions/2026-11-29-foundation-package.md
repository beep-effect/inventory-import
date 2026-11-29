---
type: Decision
title: "The observability substrate is a foundation package"
date: 2026-11-29
state: answered
reversal: "Move its files into the kernel and let the drivers import it."
---

Question: where the span key registry, the span helpers, the metric label set and one logging and reporting layer
for both Workers live, when the drivers import no kernel package and the model Worker has no log level, JSON logger
or ErrorReporter.

Answer: `packages/foundation/observability`, substrate that drivers, contexts and both Workers may import. It holds
the helpers, the one registry (OpenTelemetry's keys and the app's own) and the layer the site and model Workers both
install. "I chose; the agent recommended the same."

Rationale: the drivers stay free of the kernel and the registry stays one value. Rejected: the kernel with drivers
importing it, and helpers in foundation with keys declared per context (it undoes the one registry, and the metric
label subset would have no single place).
