---
type: Guide
title: Diagnose an import in local Grafana
description: Follow an import through traces, logs and metrics in the local telemetry stack.
tags: [tooling, operations, observability]
status: draft
generated: { by: codex/gpt-6.2-sol, at: 2026-12-05T05:12:23Z }
---

# Diagnose an import in local Grafana

Run `bun run beep app telemetry up` from the checkout. Open its printed Grafana HTTPS URL and select the
**Inventory observability** dashboard. The root `bun run dev` stack reloads its Worker bindings when the collector
changes. The browser sends telemetry through the app. Give the browser and collector a few seconds to flush.
[Local development in a worktree](local-development.md)

The dashboard uses `inventory` for the site Worker, `inventory-web` for the browser,
and `inventory-model` when the local model Worker exports telemetry. Use synthetic imports and keep trace
references, tenant identifiers and log bodies from real imports out of shared evidence. Recreating or removing
the local stack discards its stored data.

## Find the operation in Tempo

In Explore, select **Tempo** (UID `tempo`), choose **TraceQL**, and set the time range to when you exercised the app.
Run the query below and open a trace ID. A browser-rooted trace can contain several Worker HTTP requests, such as
the begin, piece and finish calls from one upload.

```traceql
{(resource.service.name = "inventory" && span:name =~ "imports[.](beginUpload|putChunk|finishUpload|suggest|decide|confirmChecked|commit|takeBack|reopen|remove)|items[.](page|edit)") || (resource.service.name = "inventory-model" && span:name =~ "Import[.](ConfirmImport|TakeBackImport)|Deciding(Group)?[.]decide")} with (most_recent=true)
```

Once you know the synthetic import ID, replace the example value below. If a trace contains an import ID on a child
span, Tempo returns that trace even when the root span has no import ID.

```traceql
{resource.service.name =~ "inventory|inventory-model" && span.import.id = "REPLACE_WITH_IMPORT_ID"}
```

Look for `import.rows` and the five `import.rows.*` outcome counts on Confirm. Compare them with the five review groups at the time
Confirm was pressed. The model Worker writes the counts once the last item is stored: compare those on the `ImportBatchStore.written` span, or on its log line "Confirm wrote the import", with the Result screen. A take-back's are on `ImportBatchStore.walked` and "Took back the import". Check `import.result` alongside `app.outcome` when a command answered without writing. Expand child spans
to see where time went, including storage batch spans and any AI calls that ran.

Search for refused or defective operations and for HTTP error responses. A business operation can refuse while
HTTP still answers successfully. A failure reference shown with a server error is the trace ID and can be opened
directly with Tempo's **Trace ID** query.

```traceql
{resource.service.name =~ "inventory|inventory-model" && (span.app.outcome = "Refused" || span.app.outcome = "Defect" || span.http.response.status_code >= 400)} with (most_recent=true)
```

## Read the matching lines in Loki

Choose **Loki** (UID `loki`) in Explore. Run the query below and expand a line to inspect `error_kind`,
`error_type` or `reference` when present. A typed refusal may be logged at Info or Warn. The query includes it
by its kind or outcome. Follow the **Trace** link to Tempo.

```logql
{service_name=~"inventory|inventory-web|inventory-model"} | error_kind=~"failure|defect" or app_outcome=~"Refused|Defect" or detected_level=~"error|fatal"
```

To see every recorded line for a trace, including success lines from Confirm or take-back, replace the example
value with the trace ID. `trace_id` is structured metadata, so put that filter after the stream selector.

```logql
{service_name=~"inventory|inventory-web|inventory-model"} | trace_id="REPLACE_WITH_TRACE_ID"
```

## Check counts and latency in Prometheus

Choose **Prometheus** (UID `prometheus`), switch to **Code** and select an **Instant** query. The dashboard
uses the selected time range where these examples use `30m`.

```promql
sum by (import_row_outcome) (last_over_time(import_rows_total{service_name="inventory"}[30m]))
```

```promql
sum by (error_type) (last_over_time(app_refusals_total{service_name="inventory"}[30m]))
```

```promql
sum by (http_request_method, http_route, http_response_status_class) (
  last_over_time(http_requests_total{service_name="inventory",http_route=~"/api/v1/.+"}[30m])
)
```

```promql
sum(last_over_time(upload_piece_duration_ms_count{service_name="inventory"}[30m]))
```

```promql
histogram_quantile(0.95,
  sum by (le) (last_over_time(upload_piece_duration_ms_bucket{service_name="inventory"}[30m]))
)
```

```promql
histogram_quantile(0.95,
  sum by (le, http_request_method, http_route) (
    last_over_time(http_duration_ms_bucket{service_name="inventory",http_route=~"/api/v1/.+"}[30m])
      and ignoring (le)
    last_over_time(http_duration_ms_bucket{service_name="inventory",http_route=~"/api/v1/.+",le="60000"}[30m])
  )
)
```

The Worker flushes cumulative samples after requests. `last_over_time` takes the last available sample in the
range for each series, including idle instances whose latest sample is older than Prometheus's instant lookback.
Each current site Worker owns one set of counters for its service instance ID. Older builds could export the same totals
under several IDs after a restart. When diagnosing an upgrade, set the time picker after the last export from the old
build. The sum reflects each included instance's time since startup. It can include work from before the time picker
start. Prometheus stores observations at millisecond resolution. If two requests export different totals for the same
series in one millisecond, the later total can take another export to appear. Use the Confirm trace and its outcome
log to verify a specific import. Histogram quantiles use the same cumulative samples and estimate the percentile from bucket boundaries.
The HTTP query keeps series that have the current 60-second bucket so it can sum compatible histograms across
Worker restarts. An estimate at the highest finite boundary can represent a slower operation. That boundary is
60 seconds for HTTP and 5 seconds for upload pieces. Open the relevant trace for its measured duration.

The two HTTP panels cover API v1. To include auth, model and unrecognized routes, drop the `http_route` matcher
from the request count query. Grouping by route still uses the site’s bounded names.

For one Confirm, query the counters before and after the press while no other Confirm runs on the same Worker.
Keep the instance label in both results.

```promql
last_over_time(import_rows_total{service_name="inventory"}[30m])
```

Subtract the earlier value from the later one for the same `service_instance_id` and `import_row_outcome`. Compare the difference by outcome with the five review groups at Confirm. A row whose item was edited after the
press still counts as `ready`, though Result calls it Changed after Confirm. For example, 24 rows needing a decision and
21 rows that cannot import contribute 45 to Not imported on Result. A new
series starts at zero before its first event. An absent result means Prometheus has no sample in the query range.
Use a longer range to find an older sample. In sparse local runs, `increase()` can miss the first increment and
extrapolate later ones, so it can give zero or a fractional value for events that happened.

For upload size, run `last_over_time(upload_piece_chars_bucket{service_name="inventory"}[30m])`. The unit is
characters of serialized JSON per piece. Use the upload trace for the piece count and size of a specific import.

For model Worker commands, keep the runtime ID while comparing cumulative counts. Choose a window after the
patched exporter started. Older model samples can share a series across independent runtimes.

```promql
last_over_time(domain_commands_total{service_name="inventory-model",domain_command="CreateItem",domain_outcome="accepted",service_instance_id!=""}[30m])
```

When tracing browser delivery, use
`last_over_time(web_page_loads_total{service_name="inventory-web"}[30m])` in Prometheus and
`{service_name="inventory-web"} |= "Browser telemetry started"` in Loki. If the app used a model provider, inspect
`gen_ai_calls_total`, `gen_ai_tokens_total` and `gen_ai_cost_micro_usd_total` for the Worker service in
Prometheus. Use Tempo for which provider call belonged to one import.
