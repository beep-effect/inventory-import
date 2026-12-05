---
type: History
title: Local Grafana registration and operator journey
description: How a synthetic import exposed a missing handler log, how the counts compared, and which harnesses ran their own discovery.
---

## Project registration

Checked all eight provider registrations by starting the command from each configuration, initializing MCP, listing tools and querying Prometheus for `vector(1)`. All returned 1. The pinned server advertised 30 tools and discovered the Tempo, Loki and Prometheus datasources. Read back the T3 project override, compared its command and arguments to the checked-in launch, and executed that launch. Prometheus returned 1. See [the project configurations](../../../docs/agents.md).

Claude Code connected with command-scoped project approval. Codex resolved the enabled project registration. Grok listed the 30 tools. Junie logged a connection before interactive sign-in. A temporary Gemini CLI 0.72.0 reported connected. OpenCode's effective config included the server. Cursor identified it and requested approval. Antigravity stopped at workspace trust. The direct client queries establish transport and datasource access for each launch. They do not establish eight model-initiated queries.

## Browser and collector

An isolated T3 browser used the local app's synthetic test organization, signed in through its normal development entry. On the messy CSV it showed 200 rows, 155 Ready, 24 Needs a decision and 21 Cannot import. Accepting two proposed SKU spellings moved the two rows to SKU clash. Confirm showed 155 imported and 45 not imported. Reopening the same sample showed 155 Already there and zero Ready. Searching the Items page for an invented string showed zero of 155 items. Activity linked back to the original result. Take-back removed 155 items. A stale synthetic result link displayed “This import is not here any more.”

- Tempo trace `49a6474e39cee3ba4753188a9ed4721f` included the commit handler, its checked attempt and the write with 155 created and 45 not imported. Its span event recorded the successful Confirm.
- Prometheus returned 155 ready, 24 needing a decision and 21 that could not be imported. An increase over the same window returned zero on these newly created series. The [dashboard and queries](../../../docs/observability-queries.md) distinguish a cumulative snapshot from a count of events during a window.
- Before the handler logging change, Loki returned the HTTP response for that trace and omitted the Confirm outcome. A missing import incremented the refusal meter while the typed refusal line was absent from Loki. A regression exercising the actual API returned 404 and failed because the log batch lacked ImportNotFound. Installing the logging layer on the serving runtime let the handler use its request's exporter. The regression then passed and the live Loki panel showed the typed refusal with its trace ID.
- The local take-back trace contained both the site handler and the model Worker's TakeBackImport operation. The model's service name is inventory-model. The local collector choice leaves hosted stage selection with its existing rules.
- The API duration histogram's last finite bucket was ten seconds. Confirm traces took 13 to 22 seconds, while the approximate p95 stopped at ten. The histogram now has additional finite bounds at 15, 30 and 60 seconds.

The [Grafana dashboard](http://localhost:3000/d/inventory-observability/inventory-observability) was loaded in the running stack. The provider and JSON were also mounted into an isolated fresh Compose stack, where Grafana reported the dashboard as provisioned. The stack discards its telemetry when removed, so the trace IDs above identify this run.

After the runtime logging fix, a fresh clean sample showed 25 imported out of 25 on the result screen. Querying Loki through Grafana MCP found “Confirm wrote the import” with the same 25 created and zero omitted on trace `42d189b3573a30f6ea6769340426b5ae`. Querying the refusal on a separate stale link returned its typed error and trace ID.

After restarting the local app, the startup reported exports from both Workers. Grafana found six series with the new 60-second bucket in a range that also contained 99 series with the older 10-second bucket. The dashboard p95 query selected series from the current bucket layout.

## Source review and regression coverage

The audit followed the site and browser OTLP layers, the model event exporter, the shared logger, tracer and attribute vocabulary, the import handlers and persistence adapters, the authentication and model-provider drivers, local and hosted stack declarations, and the CLI that starts the collector. Reusable checks cover the following failures.

| Finding | Regression or live proof |
| --- | --- |
| Unknown routes could supply unbounded metric labels. Router errors could escape request counting. | The site telemetry suite exercises a router miss and a handler defect and checks the counter and duration under bounded route and status labels. Browser page groups use the registered routes. |
| A failed span or structured browser log could serialize the original exception or nested cause. | Site and model collector tests inspect serialized OTLP. A synthetic diagnostic marker remains available to the developer console and is absent from exported failure details. Browser tests exercise the exporter boundary. |
| Auth responses and rejected driver operations could disagree with the recorded outcome. | Better Auth tests cover success, handled 4xx, a returned 500 and a translated 503. |
| The OpenRouter call counter distinguished fallback, while token and cost counters lacked that label. | The driver test reads both call counters and checks the token and cost increments for the fallback response. |
| Local model work was missing from traces and the startup text reported the wrong destination. | Stack declaration tests cover both Workers, headers with no endpoint, and hosted-stage isolation. The local take-back trace contains the site and model spans. |
| Dashboard queries could undercount first increments and group histograms with different bucket layouts. | Live Prometheus samples and the dashboard were checked across an app restart and an import confirmation. |
