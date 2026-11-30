---
type: Standard
title: Settings, logs and traces
description: Settings and secrets come through Effect Config on the server, a missing setting turns its feature off, and logs, failures and spans are useful without leaking anything.
tags: [effect, cloudflare, security]
status: draft
---

## Settings

- **Every setting and secret is read through `effect/Config`** on the server, from a `ConfigProvider` built from the
  Worker's `env` (`ConfigProvider.fromUnknown(env)`); secrets as `Config.Redacted`, so a log never prints them.
  Bindings such as the database stay on `env`. Check: no `env.SOME_SETTING` read outside the one place that builds
  the provider.
- **The browser reads only public `VITE_*` flags.** Anything the browser reads is public: never a secret, never a
  value that must be checked on the server. Check: no key or secret name under `import.meta.env` in `src/web`.
- **A feature whose setting is missing is off, and says so**: the AI features without a key, the breached-password
  check outside production, telemetry and the developer tools unless configured. The one command in the README still
  runs everything else. Check: with an empty `.dev.vars`, the app starts and the status screen names what is off.

## Logs

- **Logs go through `Effect.log*` and `effect/Logger`**, never `console`. JSON in production, readable in
  development. Check: `rg "console\." src/server` finds nothing.
- **The level and format are settings**: `LOG_LEVEL` and `LOG_FORMAT`, read through `Config.LogLevel` and
  `Config.Literals`, with a comment beside them that lists the valid values (`All`, `Fatal`, `Error`, `Warn`,
  `Info`, `Debug`, `Trace`, `None`; `pretty`, `json`, `logfmt`, `structured`), in `logSettings` of `@beep/observability/Logging` and
  `.dev.vars.example`. Check: `LOG_LEVEL=Debug` shows debug lines and
  `LOG_LEVEL=Warn` hides info lines (the second is a test in `apps/inventory/test/server/Observability.test.ts`).
- **Both Workers install one logging layer**: `Logging.layer` of `@beep/observability/Logging`, the site's through
  `src/server/Observability.layer.ts` and the model's as `ModelLogging`. It reads the two settings, installs the
  console logger of the format and the failure reporter. Check: `apps/model/test/Logging.test.ts` holds that the
  model's Worker honours `LOG_LEVEL` and `LOG_FORMAT` and reports a defect as one Error line.
- **Every line logged inside a span carries its trace id and span id**: the fields `trace_id` and `span_id` in
  `json` and `structured`, two more pairs in `logfmt`, a last part of the message in `pretty`. A line outside a span
  carries neither. Check: a test for each Worker and one for each format
  (`packages/foundation/primitive/observability/test/Logging.test.ts`).
- **A log line stays an event on its span.** `Logger.layer` replaces the whole set of loggers, so a server layer
  lists `Logger.tracerLogger` or passes `mergeWithExisting: true`. Check: `bun run loggers:check`.
- **A log names who acted and what failed, never what is secret**: no key, cookie, token or row content beyond ids.
  Check: a server test reads the app's logs through `TestConsole` (the shared harness, `TestFetch`, hands the app the
  test's `Console`) and holds that a refused request's log names who acted and what failed, and holds no secret
  ([server logs reach TestConsole](../../explorations/effect-test-services/decisions/2026-11-29-server-logs-reach-testconsole.md)):
  `apps/inventory/test/server/RefusalLines.test.ts`, for a viewer's write (the actor's id, the refused method, path
  and error, and none of the request's cookie, token or body), and `apps/inventory/test/server/Security.test.ts`, for a
  write another site asked for, which is refused before identity is read, so who acted is the site the browser named.

## Failures

- **Failures are reported through `effect/ErrorReporter`** with `Cause.pretty`, so a defect is seen once with its
  cause. Check: a request that dies shows one report with its cause in the log (a test in
  `apps/inventory/test/server/Observability.test.ts`), and a sentence on screen.
- **Errors accumulate where they can** (`Effect.partition`, `Effect.validate`): a loop over rows or fields collects
  every failure before it answers ([errors](errors.md)). Check: a test with two bad inputs gets both back.
- **Teardown is honest**: resources are scoped and their finalizers run where the runtime runs them. A Worker isolate
  can be dropped without a hook, and the code says so where that matters. Check: the comment sits beside the layer.

## Traces

- **A span attribute's key comes from the one registry**, `SpanKey` of `@beep/observability/Keys`: OpenTelemetry's
  name where one exists (`db.*`, `gen_ai.*`, `http.*`, `error.type`), and `import.`, `upload.`, `items.`, `auth.`
  and `app.` otherwise. A key holds an id, a count, a size or a word from a fixed set, never row content, search
  text, a name or a secret. Row counts use the five outcome words (`import.rows.ready`, `.needs_a_decision`,
  `.cannot_import`, `.left_out`, `.already_there`). Check: `SpanAttributes` makes another key a type error (a
  `@ts-expect-error` in `test/Keys.test.ts` of the package holds it).
- **A metric label comes from the subset** `MetricLabel`: bounded words only, never an id. Check: the same test
  holds that every label is a span key and none ends `.id`.
- **Attributes are written through three helpers**, in the trailing-transform position of `Effect.fn`
  (`@beep/observability/Span`): `Span.before` for what is known before the work, `Span.after` for what only the
  answer knows, `Span.outcome` for `app.outcome` (`ok`, `refused`, `defect`, `interrupted`) and `error.type` (a
  typed failure's name, never its message). `Span.outcome` goes after `Effect.orDie`, so it says what the caller
  gets. Check: `test/Span.test.ts` of the package reads each ending from a recorded span.

- **A span on every service call and on every sign-in call** (`Effect.fn("Service.method")`). Browser telemetry goes
  through our own origin, never straight to a third party. Check: one request shows its service spans in the log.
- **The telemetry stack is an optional module** (`bun run telemetry`: Grafana's LGTM image, which needs Docker), never
  part of `bun run dev`. With `OTEL_EXPORTER_OTLP_ENDPOINT` set it receives the browser's and the server's traces,
  metrics and logs, the Worker's built per request and sent after the answer; unset, nothing is built or sent. Check:
  `bun run dev` starts with Docker stopped, and a request is no slower with the endpoint unset.
- **Effect DevTools in development, in the browser and in the Worker.** `VITE_EFFECT_DEVTOOLS=true bun run dev` sends
  the browser's spans to the Effect DevTools extension on port 34437; `EFFECT_DEVTOOLS_URL=ws://localhost:34437` in
  `.dev.vars` sends the Worker's, through one client per request finished after the answer, which works inside the
  Worker (a client built once for the isolate goes silent after the first request; both measured, and the code says
  so beside the layer). Off by default, and never in a production build. Check: a production build holds no
  DevTools address.
