---
type: Plan
title: "rich-telemetry, plan"
description: The seven steps of the rich-telemetry goal, a pull request each, and their status.
from: explorations/observability
---

# Plan

[SPEC](SPEC.md) holds the objective; the [brief](../../explorations/observability/BRIEF.md) holds the sketch. Status
is `todo`, `doing` or `done`, and nothing else is written in that cell.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | `packages/foundation/observability`: the key registry, the metric label subset, `Span.before`, `Span.after`, `Span.outcome`, and the logging and reporter layer both Workers install (trace and span ids on every line, `tracerLogger` kept) | the goal `failures-said` | done |
| 2 | The fifteen spans of research 05 carry ids, counts by the five outcome words, sizes and `app.outcome`; outlier and duplicated names fixed; search and filter parameters redacted; a law holds keys to the registry | 1 | done |
| 3 | Confirm, take-back, sign-in and model calls each log their outcome once, by ids; `ai.detail` in development only | 1 | done |
| 4 | The `.metrics.ts` kind; instruments for model use, row outcomes, uploads and refusals | 1 | done |
| 5 | The site Worker exports under the model Worker's rule, with the authorization header, flushed under `waitUntil` with a timeout; one rate setting per stage, shared with Cloudflare's sampling | 1; turning it on is Benjamin's (a collector URL) | done |
| 6 | The per-request scope guarded on every exit, with a law for scopes opened by hand; reads stop when the client leaves and writes finish; one browser runtime under hot reload | a measurement of what a Worker is told when a connection drops | done |
| 7 | `config-and-logs.md` promoted from draft; the reference's telemetry half; the list of general fixes for create-beep-app and beep-effect | 1 to 6 | done |

## Acceptance

- [x] A Confirm of the sample file, seen in DevTools or the test tracer, has a span with the organization id, the
      import id, the five row counts adding up to the rows in the file, and `app.outcome`.
- [x] A search for a word leaves that word in no span attribute and no log line (a test reads the exported spans).
- [x] Every log line of a request carries its trace id and span id, in both Workers (a test for each).
- [x] The model Worker honours `LOG_LEVEL` and `LOG_FORMAT` and reports a defect through the shared layer.
- [x] `bun run check` fails on an attribute key outside the registry, on a metric label outside its subset, and on
      a metric declared outside a `.metrics.ts` file.
- [x] A model answer records tokens, cost and whether it was a fallback; a Confirm records its row outcomes (tests
      that read each count before and after, not over a fresh registry: see the choices below).
- [ ] With a collector URL set in a test stage, the site Worker's spans, logs and metrics arrive, and a request
      whose flush exceeds the timeout still answers. Not verified against a real collector until Benjamin names one.
- [x] A request that fails or is interrupted closes its telemetry scope (a test); a search whose client leaves ends
      its span as interrupted, and a Confirm whose client leaves still writes and records its result.
      Checked in tests, where the request's `signal` is aborted by hand; not seen on a deployed Worker.
- [x] `config-and-logs.md` is no longer a draft, the reference's telemetry half exists, and the brief's upstream
      list is written ([UPSTREAM.md](UPSTREAM.md)).

## Decisions

All in [the packet's decisions](../../explorations/observability/decisions/), one file each.

## Choices made along the way

- **Step 1: the package is `packages/foundation/primitive/observability`**, not `packages/foundation/observability`
  as the decision names it: `bun run beep create-package` makes a foundation package under one of four kinds, and
  `primitive` is the one that fits. Its name is `@beep/observability`.
- **Step 1: the layer's file is `Logging.ts`, with no ending.** A library may not hold a `.layer.ts` or a
  `.config.ts` (`Kinds.schema.ts`), and a library's file with no ending is held, named for its module.
- **Step 1: the pretty format writes the ids as a last part of the message**, since Effect's pretty logger takes no
  extra field; the other three formats write `trace_id` and `span_id` as fields.
- **Step 1: the law is `loggers:check`** (research 05's `logger-merge`): outside the browser, a `Logger.layer` lists
  `Logger.tracerLogger` or merges. It found one place, the per-request exporter's loggers, now fixed. The browser's
  two are left out: it plugs its exporters in later, by design.
- **Step 1: the metric label subset is held by a test, not by type**: `LiteralKit` takes a literal tuple, which a
  `satisfies ReadonlyArray<SpanKey>` widens.
- **Step 2: the confirm's five counts are on the handler's span, `imports.confirmChecked`**, which holds the
  review; the store's span, `Imports.commit`, counts what it stores for each row (`.created`, `.updated`,
  `.already_there`, `.not_imported`), since a plan no longer tells a row left out from one nobody settled. The
  registry gained `import.rows.not_imported` for it. Both add up to `import.rows`.
- **Step 2: two more helpers, `Span.note` and `Span.under`**, for an attribute known part-way through a body and for
  who acts on every span beneath; with them no code outside the package calls Effect's annotators, which is what
  `span-keys:check` holds. The package's own folder is the law's scope, not an exception to it.
- **Step 2: `db.query.summary` is not written.** It needs a name on each of the 90 `D1.statement`s, a design change
  to the driver that is a pull request of its own; the key stays in the registry for it. `D1.batch` and `D1.run`
  say their statements and rows.
- **Step 2: the names fixed** are the ten of ours with no dot or two (`Identity.provide`, `SameOrigin.check`,
  `Actor.requireRole`, `Spreadsheet.read`, `.readCsv` and `.readXlsx`,
  `Rematch.columnsAtOf`, `ImportReader.mayRead`, `ImportReview.read`, `Usage.verdictOn`, `lighthouse.run`) and the
  three shared by two different things (the browser's `People.add` and `People.setRole`, now `AddPerson.send` and
  `PeopleScreen.setRole`; the ontology command's `ontology.reason`, now `ontology.runReason`). A name shared by the
  implementations of one service method (a live layer and its in-memory, test or off layer) stays. `makeDrainableWorker` is in a file
  vendored from beep-effect, so its name is fixed there (step 7's upstream list). The CLI's
  `journey.*` names and the xlsx library's sub-steps (`Xlsx.fromBytes.decode`) are left as they are.
- **Step 2: the model call's log keys (`ai.model`, `ai.detail`) are untouched**: logs are step 3. The idiom hook's
  one hand-written attribute, which nothing read, is removed.
- **Step 2: `agent.maxRole` is now `agent.max_role`**, on the span and the log line alike, and `auth.signedIn` is
  `auth.signed_in`: the registry's keys are snake case.
- **Step 2: a search's log lines are read as the events on its spans**, at the default level (Info); the one line
  the search plan writes is at Debug and says a count. No test reads the console of a search.
- **Step 3: the line is written by `Span.line`**, a fourth helper of the package, so a log line's keys are the
  registry's by type as a span's are. The lines written before this step keep `Effect.annotateLogs`.
- **Step 3: the Confirm's and the take-back's lines are the store's** (`Imports.commit`, `Imports.takeBack`), where
  the answer that wrote nothing is known; who acted is on every line of a request already.
- **Step 3: sign-in is said for a write only.** `BetterAuth.handle` logs every request that is not a GET (a
  sign-in, a sign-up, a sign-out), by the endpoint's template and the status; the session a page reads logs nothing.
- **Step 3: "development" is "not a production build"**: `providerText` is `!production` in `Model.layer.ts`, the
  flag `App.layer.ts` already holds. A preview is a production build, so it logs no provider text either.
- **Step 3: the failed attempt's Warn line stays**, one per attempt, now with `gen_ai.request.model` and
  `error.type` in place of `ai.model`; the one Info line is the call's end.
- **Step 4: the kind is held by a domain, a host, a driver, an app and a library**, the five layers that record a
  number today. A contract, a web package and the kernel hold none.
- **Step 4: a label outside the subset is a type error, and the law holds the door**: `metrics:check` refuses
  `Metric.withAttributes` outside `Meter.rules.ts`, so `Meter.put`'s `MetricLabels` is the only way to label. The
  subset gained `gen_ai.token.type`, `http.request.method` and `http.response.status_class`; the registry gained
  the first and the last.
- **Step 4: the three instruments that existed moved and were relabelled**: `http_requests` and `http_duration_ms`
  now carry `http.request.method` and `http.response.status_class` (were `http.method`, `http.status_class`), and
  `web_page_loads` carries `http.route` as the page's first segment (was `page.path`, the whole path). A dashboard
  that grouped by the old names needs the new ones.
- **Step 4: the tests read a count before and after**, not over a fresh `Metric.MetricRegistry`: a fresh one is a
  native `Map`, which `collections:check` refuses in any code file.
- **Step 4: rows are counted when a Confirm is stored**, in the handler, where the five words are known; uploads
  are measured a piece at a time (`upload_piece_chars`, `upload_piece_duration_ms`), in characters of the stored
  JSON, not bytes; refusals are counted by the reporter as it writes the refusal's line, so a refusal nothing
  reports is not counted.
- **Step 4: `.metrics.ts` holding "nothing else" is not checked**: the law reads where a maker is called, not what
  else a metrics file declares.
- **Step 6: what a Worker is told when a connection drops.** From Cloudflare's documentation (read 2026-11-30):
  `request.signal` fires `abort` when the client disconnects, by default only from compatibility date 2026-11-17 and
  before it with the `enable_request_signal` flag; work for the request "may be canceled" once the client is gone,
  and `waitUntil` extends it by up to 30 seconds. Ours is 2026-11-01, so the flag is now set in `wrangler.jsonc` and
  the stack. Measured locally (Miniflare 5.20261127.1-beta, workerd 1.20261127.1, a throwaway probe): through
  Miniflare's entry proxy the Worker's signal did not abort when the client did, with the flag or without, so the
  local run neither confirms nor denies it. **Not measured on the edge**: nothing was deployed for it.
- **Step 6: the audit had the default reversed.** It says a handler runs uninterruptibly and a Confirm whose client
  leaves finishes. In the installed Effect the web handler is uninterruptible but the router then makes each route
  interruptible (`HttpRouter.ts`, `uninterruptible: false`), so a Confirm was stoppable the day the platform began
  to send the signal (the compatibility date after 2026-11-17 would have done it with no code change). The work was
  therefore to make writes finish, not to make reads stop: every endpoint that is not a GET or a HEAD is registered
  `{ uninterruptible: true }`, by the method its contract declares (`finishingWrites`).
- **Step 6: a read is a GET or a HEAD, and nothing finer.** The three POSTs that only read (`items.view`,
  `imports.suggest`, `system.checkAi`) run to their end like a write; two of them spend a model call that is counted
  either way. The routes outside the API contract (Better Auth's, the model's forwarding route, the browser's
  telemetry) are left as the library runs them: interruptible, and Better Auth's own promise is not stopped by it.
- **Step 6: the law is `scopes:check`, and it reads a file, not a function.** It refuses a `Scope.make` of
  `effect/Scope` in a file with no guard (`Effect.onError`, `onExit`, `ensuring`, `acquireRelease`,
  `acquireUseRelease`) that holds a `Scope.close`. It found one place, the browser's exporters, now closed if they
  cannot be started. It does not prove the guard is on the same scope.
- **Step 6: the browser's one runtime is `import.meta.hot.dispose` on `appRuntime`.** Not seen on screen: no dev
  server was started for it. The browser exporters' scope stays open for the life of the page, as before.
- **Step 7: the standard is `stable`**, read against the code: every path and every `bun run` it names exists, and
  each rule but one has its check (a span on every service call is held by review). The upstream list is
  `UPSTREAM.md` beside this plan, since the brief is the exploration's and is not rewritten after graduation.
  Nothing was sent upstream: which rows become pull requests there is Benjamin's.

## Closing note

Closed 2026-11-30, with one acceptance line open ([the decision](../../explorations/observability/decisions/2026-11-30-rich-telemetry-closes-collector-open.md)); the upstream list stays a list ([the decision](../../explorations/observability/decisions/2026-11-30-upstream-list-only.md)).

The seven steps merged as #319, #333, #340, #348, #344, #365 and this one, with #364 between (a span test and the
hosted upload staging crossed on main).

**What changed.** A Confirm's span says whose it is, which import, and its rows by the five outcome words, adding up
to the rows in the file; nothing a person typed is on any span or line. Every log line carries its trace and span
ids, in both Workers. A model call records tokens, cost and whether a fallback answered. Attribute keys, metric
labels, instruments and hand-opened scopes are each held by a law. A write runs to its end when its client leaves.

**What is left.** One acceptance line is open and stays open: spans, logs and metrics arriving at a collector in a
test stage. Export is off until a collector URL is set, which is Benjamin's step. That a Worker is told when a
client disconnects is from Cloudflare's documentation and was not measured on the edge.

**What was learned.**

- An audit's claim about a library's default is checked against the installed source before a step is built on it:
  research 04 said handlers run uninterruptibly, and the router makes them interruptible.
- Two pull requests green alone can turn main red together when one moves a write and the other reads its span
  (#347 and #348). A span a test reads by name is part of the contract of the code that makes it.
- An in-memory store answers in one turn, so interruption can only be tested on the real one.

