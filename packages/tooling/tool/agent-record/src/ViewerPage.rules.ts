/**
 * Render a single recorded trace as a session header and a chronological list of turns and calls.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { SpanKey } from "@beep/observability/Keys"

import type { ViewerSpan, ViewerTrace } from "./Viewer.schema.ts"

const escape = flow(
  Str.replace(/&/g, "&amp;"),
  Str.replace(/</g, "&lt;"),
  Str.replace(/>/g, "&gt;"),
  Str.replace(/"/g, "&quot;"),
  Str.replace(/'/g, "&#39;")
)

const labels: Partial<R.ReadonlyRecord<SpanKey, string>> = {
  "agent.session.id": "Session ID",
  "agent.session.harness": "Harness",
  "agent.turn.index": "Turn index",
  "agent.turn.role": "Role",
  "agent.tool.result": "Result",
  "gen_ai.tool.name": "Tool",
  "gen_ai.response.model": "Model",
  "gen_ai.usage.input_tokens": "Input tokens",
  "gen_ai.usage.output_tokens": "Output tokens"
}

const spanRow = (span: ViewerSpan) => {
  const formatted = DateTime.formatIso(span.startTimeUnixNano)
  const fields = A.join(
    A.map(
      span.attributes,
      ({ key, value }) =>
        `<div><dt>${escape(R.get<string, string>(labels, key).pipe(O.getOrElse(() => key)))}</dt><dd>${escape(value.stringValue ?? value.intValue ?? "unknown")}</dd></div>`
    ),
    ""
  )
  return `<div class="span"><strong>${escape(span.name)}</strong><time datetime="${formatted}">${formatted}</time><dl>${fields}</dl></div>`
}

/**
 * Render the spans received over OTLP, with calls nested under their recorded turn.
 *
 * @category formatting
 */
export const viewerPage = (trace: ViewerTrace): string => {
  const spans = A.flatMap(trace.resourceSpans, (resource) => A.flatMap(resource.scopeSpans, (scope) => scope.spans))
  const root = A.findFirst(spans, (span) => span.parentSpanId === undefined)
  const children = A.groupBy(spans, (span) => span.parentSpanId ?? "")
  const timeline = O.match(root, {
    onNone: () => "<p>No session span was received.</p>",
    onSome: (session) => {
      const turns = A.map(children[session.spanId] ?? [], (span) => {
        const calls = A.map(children[span.spanId] ?? [], (call) => `<li>${spanRow(call)}</li>`)
        return `<li>${spanRow(span)}${A.isReadonlyArrayNonEmpty(calls) ? `<ul>${A.join(calls, "")}</ul>` : ""}</li>`
      })
      return `${spanRow(session)}<ol class="timeline">${A.join(turns, "")}</ol>`
    }
  })
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agent session</title>
<style>
:root { color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif; }
body { max-width: 62rem; margin: 3rem auto; padding: 0 1.25rem; }
h1 { margin-bottom: .4rem; }
p { margin-top: 0; }
ol, ul { list-style: none; padding-left: 0; }
ul { border-inline-start: 2px solid GrayText; padding-inline-start: 1rem; margin-inline-start: .4rem; }
.span { border-bottom: 1px solid GrayText; padding: .7rem 0; overflow-wrap: anywhere; }
time, dt { font: .85rem/1.5 ui-monospace, monospace; }
time { display: inline-block; margin-inline-start: .75rem; }
dl { display: flex; flex-wrap: wrap; gap: .3rem 1rem; margin: .4rem 0 0; }
dd { margin: 0; }
</style>
<main><h1>Agent session</h1><p>Recorded timestamps are shown in UTC. Call durations are unknown.</p>
${timeline}</main></html>`
}
