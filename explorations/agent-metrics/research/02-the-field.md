---
type: Research
title: The field
description: "What the field offers in December 2026 for a team-wide record of coding-agent sessions: backends, span and trajectory formats, team storage, tools that already read harness files, what the eval evidence supports, and the surfaces an agent reads through; five research lanes, 54 claims each checked by one sceptic, on 2026-12-03."
from: explorations/agent-metrics
---

# The field

Five lanes searched the field on 2026-12-03. The first three (Muse Wonder 1.0, Grok 4.7 through T3, native Grok
4.7 with X search) returned 136 claims; 30 of them, the ones the design leans on, were checked (c01 to c30). The
last two (GPT-6.2 Astra high, Gemini 4 Neon xhigh through Antigravity) returned 98 more; 24 of those were checked
(d01 to d24). Each check was one sceptic (Claude Opus 5.5) against primary sources. In all, 18 stood as written
and 36 were corrected; none was refuted outright. Only the checked statements are given below, in their corrected
form. A claim marked "corrected" says what changed. Where a later check changed an earlier bullet, the bullet
says so and names the lane whose reading was wrong. Anything taken from a lane report alone is marked "said by one
lane, unchecked".

## Backends for traces and evals

- **Arize Phoenix** (confirmed, c01). The server is under the Elastic License 2.0: free to self-host with "no
  feature gates", but not to offer to others as a hosted service. That makes it source-available, not open source
  as the OSI defines it. `phoenix-otel` and `phoenix-client` are Apache 2.0. It is one containerised application
  on SQLite by default, PostgreSQL 14 or later for production; it can scale out with several instances on one
  Postgres. One instance is one tenant. Its docs send high-volume ingestion and OLAP to the proprietary Arize AX.
  Dynatrace completed its purchase of Arize on 1 October 2026 and says Phoenix stays open source.
  [license](https://arize.com/docs/phoenix/self-hosting/license),
  [architecture](https://arize.com/docs/phoenix/self-hosting/architecture),
  [Dynatrace](https://www.dynatrace.com/news/press-release/dynatrace-completes-acquisition-of-arize/)
- **Langfuse** (confirmed, c02 and d14). Core is MIT; the `ee/` folders are not. ClickHouse announced it had
  acquired Langfuse on 16 January 2026, with no planned licence change. Organisation-level roles are in the open
  source edition; project-level roles, retention policies, audit logs and SCIM need an enterprise key. A self-host
  runs a web and a worker container over Postgres (users, projects, prompts, datasets, judge settings), ClickHouse
  (traces, observations, scores), Redis or Valkey (queue, cache) and S3 (raw events, media, exports). Ingest writes
  each event to S3 first and the worker loads it into ClickHouse. The v4 preview was announced on 10 March 2026;
  self-hosted v4 was generally available by July or August 2026 (the changelog of 17 August), with no forced
  cutover and security patches for v3 to January 2027. Langfuse Cloud became v4-only on 16 November 2026. v4
  needs ClickHouse 25.12 or later and Postgres 15 or later. A v4.0.0 tag on 29 July, and v4 opening full-text
  search, monitors and the v2 Observations and Metrics APIs to the open-source edition: said by one lane,
  unchecked. Its new `events_full` and `events_core` tables were seen only in search snippets of the upgrade guide.
  Sharpened: the Gemini lane dated v4 to November 2026; that is Cloud's cutover, not the self-hosted release.
  [LICENSE](https://raw.githubusercontent.com/langfuse/langfuse/main/LICENSE),
  [acquisition](https://langfuse.com/blog/joining-clickhouse),
  [self-host pricing](https://langfuse.com/pricing-self-host),
  [architecture](https://langfuse.com/handbook/product-engineering/architecture),
  [v4](https://langfuse.com/changelog/2026-08-17-langfuse-v4),
  [upgrade](https://langfuse.com/self-hosting/upgrade/upgrade-guides/upgrade-v3-to-v4)
- **Laminar** (confirmed, d18). `lmnr-ai/lmnr` is Apache 2.0 and open-core: enterprise code is built only with
  the app-server's `signals` feature and lives in a private repository. Storage is ClickHouse plus PostgreSQL;
  ClickHouse reads some Postgres tables live through a read-only role. `POST /v1/sql/query` takes a project API
  key and runs SELECT-only queries over spans, traces, signal events, logs, datasets and evaluations. It has
  full-text search over spans, labeling queues, datasets, an evals SDK and CLI, and MCP and CLI access.
  Self-hosted Signals (with their clusters and alerts) need an enterprise key, `LMNR_LICENSE_KEY`.
  [repo](https://github.com/lmnr-ai/lmnr),
  [hosting options](https://laminar.sh/docs/hosting-options),
  [SQL editor](https://laminar.sh/docs/platform/sql-editor)
- **Comet Opik** (corrected, d05). Apache 2.0, backend included. A self-host runs ClickHouse (with ZooKeeper),
  MySQL, Redis and MinIO, by Docker Compose (meant for local development and testing) or Helm. It has evaluation,
  online LLM-as-judge rules, prompt management and the `opik-mcp` server. Corrected: self-hosted Opik lacks user
  management, so the Gemini lane's "full self-host feature parity" does not hold.
  [repo](https://github.com/comet-ml/opik),
  [self-host](https://www.comet.com/docs/opik/self-host/overview)
- **Bulk export is gated on hosted plans** (corrected, c03). Langfuse Cloud's scheduled blob export is not
  available on Hobby or Core; Pro needs the Teams add-on. Self-hosted Langfuse lists it as available, with
  IAM-role authentication in the enterprise edition only. It writes observations (with trace context) and scores.
  LangSmith is proprietary; its Parquet export to S3 is Enterprise-only for sign-ups after 3 August 2026, while
  earlier customers keep it on Plus until 1 February 2027. LangSmith's store, SmithDB (Rust, on DataFusion and
  Vortex), was announced on 13 May 2026 after a migration of several months, for US Cloud only; self-hosted is
  "Soon". Corrected: the Enterprise rule has a grandfather clause, and SmithDB was a gradual move, not a May event.
  [Langfuse export](https://langfuse.com/docs/api-and-data-platform/features/export-to-blob-storage),
  [LangSmith export](https://docs.langchain.com/langsmith/data-export),
  [SmithDB](https://www.langchain.com/blog/introducing-smithdb)
- **Hook capture across harnesses already exists** (corrected, c06). OpenLIT (Apache 2.0, ClickHouse per its
  README) has `openlit coding install --vendor=<cursor|claude-code|codex|opencode|all>`. Its spans carry `gen_ai.*`
  and `coding_agent.*` attributes; it reads Claude Code's transcript for tokens and dedupes against Claude Code's
  own OTel on `session.id`, the native figures winning. `opentelemetry-hooks` (o11y-dev, MIT, now 0.15.0) turns
  hook events from eight harnesses into GenAI-shaped spans and logs and does not dedupe against native telemetry.
  Corrected: OpenLIT has no Windsurf hook; opentelemetry-hooks 0.13.2 covered seven harnesses, and 0.15.0 adds
  Windsurf.
  [OpenLIT setup](https://docs.openlit.io/latest/openlit/coding-agents/setup-and-configure),
  [OpenLIT](https://github.com/openlit/openlit),
  [opentelemetry-hooks](https://github.com/o11y-dev/opentelemetry-hooks)

**What follows for us.** The record is files on R2 and any engine reads them, so a backend is a view and must be
replaceable. That is now decided: [no viewer runs all the time](../decisions/2026-12-03-no-standing-viewer.md); a
command exports a session or a day as standard OpenTelemetry into a viewer started locally when wanted, and
Phoenix on dankserver stays as it is for beep-effect. So the backends above are export targets, not candidates
for a standing service. Phoenix fits a local look at one session; its docs say it is not built for the volume we
hold (01: 28 GB of Claude Code sessions alone). Langfuse is still the strongest team viewer checked, and the
decision rejected it for its four stores; it comes back only when a second person wants to browse without a
command. Laminar and Opik are both Apache 2.0 on ClickHouse and are fair second targets for the export; Laminar's
SELECT-only SQL API is the same shape as our own MCP server. None of them owns the record. The hook tools show the
dedupe problem is real: a session seen by a hook and by native OTel is two observations, and [the raw-files
decision](../decisions/2026-12-03-raw-files-are-the-record.md) keeps them as two rows with "these are the same
run" as a separate claim, never a merge at collection.

## Standards and formats

- **OTel GenAI conventions are still Development** (confirmed, c07; sharpened, d13). All 281 stability markers in
  `semantic-conventions-genai` v0.1.0 are `development`. semconv v1.42.0 (12 June 2026) moved the GenAI and MCP
  conventions to that repository, which tagged v0.1.0 on 21 November 2026, its only release; it depends on core
  semconv v1.45.0. Message content, system instructions, tool definitions, tool arguments and tool results are
  opt-in. v0.1.0 added `gen_ai.client.inference.duration`; opentelemetry-python-contrib still emits
  `gen_ai.client.operation.duration`. Only the Python instrumentations were checked. Cache-read and cache-write
  tokens are subsets of input tokens, and reasoning tokens a subset of output tokens.
  [repo](https://github.com/open-telemetry/semantic-conventions-genai),
  [releases](https://github.com/open-telemetry/semantic-conventions/releases),
  [token metrics](https://github.com/open-telemetry/semantic-conventions-genai/blob/v0.1.0/docs/gen-ai/gen-ai-token-metrics.md)
- **The GenAI vocabulary** (corrected, c08 and d13). Spans in v0.1.0 are `gen_ai.create_agent.client`,
  `gen_ai.invoke_agent.internal`, `gen_ai.plan.internal` and `gen_ai.execute_tool`; attributes include
  `gen_ai.request.model`, `gen_ai.usage.input_tokens` and `gen_ai.agent.id`. v0.1.0 merged the `invoke_workflow`
  span into `gen_ai.invoke_agent.internal`: `invoke_workflow` survives only as an operation name on that span
  (beside `invoke_agent` and `invoke_{framework_entrypoint}`), and `gen_ai.workflow.name` became
  `gen_ai.agent.name`. An `invoke_agent` span SHOULD NOT be reported when the call is an internal detail of
  delegating to a sub-agent; nested workflows are still reported. A sub-agent reached through an agent-transfer
  `execute_tool` span gets its own `invoke_agent` span. MCP instrumentation that can reliably detect an outer
  `execute_tool` span adds its attributes there, and propagates trace context in `params._meta` under the
  unprefixed keys `traceparent`, `tracestate` and `baggage`. The MCP conventions still describe the 2025-06-18
  stateful lifecycle; MCP 2026-07-28 removes `initialize` and protocol sessions, and issue #437 to align them is an
  open proposal. Corrected: `gen_ai.client.token.usage` was removed in v0.1.0, replaced by inference token
  histograms and counters, and `gen_ai.client.operation.duration` is now a narrowed fallback. Corrected by d13:
  this bullet's first reading (c08) and the Gemini lane both treated `invoke_workflow` as a span of its own.
  [spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-agent-spans.md),
  [metrics](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-metrics.md),
  [mcp](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/mcp.md),
  [v0.1.0](https://github.com/open-telemetry/semantic-conventions-genai/releases/tag/v0.1.0),
  [#437](https://github.com/open-telemetry/semantic-conventions-genai/issues/437)
- **OpenInference** (corrected, c09). Apache 2.0, from Arize, a separate attribute vocabulary.
  `openinference.span.kind` is required, with twelve values (LLM, CHAIN, TOOL, RETRIEVER, RERANKER, EMBEDDING,
  AGENT, GUARDRAIL, EVALUATOR, PROMPT, DECISION, UNKNOWN), plus `llm.model_name`, `llm.token_count.*` and
  `tool.*`. Libraries for Python, TypeScript, Java and Go. Corrected: every attribute is Development (174, plus 3
  deprecated, none stable), not "many".
  [spec](https://github.com/Arize-ai/openinference/blob/main/spec/attributes/semantic-conventions.md)
- **ATIF**, Harbor's trajectory format (confirmed, c10 and d03). Versioned JSON, RFC 0001, stored as
  `trajectory.json`. Root fields: `schema_version`, `session_id` (run-scoped since v1.7; trajectories may share
  one), `trajectory_id` (required on embedded sub-agents since v1.7), `agent`, ordered `steps`, `notes`,
  `final_metrics`, `continued_trajectory_ref`, `extra`, `subagent_trajectories`. ATIF calls its units steps;
  `final_metrics` holds prompt, completion and cached token totals, `total_cost_usd` and `total_steps`. Context
  compaction is not a schema field: it is a convention, a `context_management` object in a system step's `extra`.
  ATIF-v1.8 (audio content referenced by path) is current, and Harbor's code accepts v1.0 to v1.8. Harbor is
  Apache 2.0. Sharpened by d03: the RFC now marks v1.8 Current, so c10's note that the changelog still listed it
  under "Unreleased" no longer holds.
  [RFC 0001](https://github.com/harbor-framework/harbor/blob/main/rfcs/0001-trajectory-format.md),
  [Harbor](https://github.com/harbor-framework/harbor)
- **Agent Trace and git-ai** (corrected, c11, d10 and d02). Agent Trace (agent-trace.dev, "Version 0.1.0",
  "Status: RFC", January 2026, CC BY 4.0) records line-level code attribution, not transcripts, and does not say
  how records are stored. A record ties a VCS revision (`git`, `jj`, `hg` or `svn`) to files, conversations and
  line ranges (with an optional content hash); a contributor is human, ai, mixed or unknown, with an optional
  `model_id`. The page thanks partners for "helping shape" it (Amp, Amplitude, Cline, Cloudflare, Cognition,
  git-ai, Jules, OpenCode, Tapes, Vercel); Cursor is not among them, and the `cursor/agent-trace` repository the
  site links to returned 404 on 2026-12-03. git-ai is an Apache 2.0 Rust Git extension: an authorship log per
  commit (`authorship/3.0.0`) as a Git note under `refs/notes/ai`, written from `git-ai checkpoint` calls that
  agents make as they write code, not from Git hooks. Locally it survives rebase, cherry-pick, stash, squash
  merges, amend, reset and pull, but not `git mv`, filter-repo or `git replace`; a hosted squash or rebase merge
  keeps it only with Git AI for Teams or its CI actions. Corrected: the Gemini lane said Cursor backs the spec and
  left out `svn`, and wrote the command `git ai checkpoint`.
  [agent-trace.dev](https://agent-trace.dev/),
  [git-ai spec](https://github.com/git-ai-project/git-ai/blob/main/specs/git_ai_standard_v3.0.0.md),
  [git-ai](https://github.com/git-ai-project/git-ai)
- **Claude Code's native OTel** (corrected, c12 and d04). Opt-in with `CLAUDE_CODE_ENABLE_TELEMETRY=1`. Metrics:
  sessions, tokens (input, output, cache read, cache creation), cost in USD, lines of code, commits, pull requests,
  edit decisions, active time. Log events include `user_prompt`, `assistant_response`, `tool_result`,
  `tool_decision`, `api_request`, `api_error` and others. Traces are beta and off by default: they need
  `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1` and `OTEL_TRACES_EXPORTER` as well, and give `claude_code.interaction`
  over `llm_request` and `tool`, a sub-agent nested under its parent's tool span. Content is off by default, behind
  four separate switches: `OTEL_LOG_USER_PROMPTS` (prompt text), `OTEL_LOG_TOOL_DETAILS` (tool parameters, Bash
  commands, MCP and tool names), `OTEL_LOG_TOOL_CONTENT` (tool output on the `tool.output` span event; needs
  tracing) and `OTEL_LOG_RAW_API_BODIES` (full request and response bodies, which "can include the entire
  conversation history"). Content is truncated at 60 KB by default. Repository identity (`vcs.*`) needs
  `OTEL_METRICS_INCLUDE_REPOSITORY=true` and v2.1.269 or later. Corrected: only metric and event names carry
  `claude_code.`; attributes are mostly unprefixed and some spans use `gen_ai.*`; hook spans need the detailed beta
  tracing flags. Corrected by d04: the Gemini lane folded tool details into `OTEL_LOG_TOOL_CONTENT`. c12 counted
  five content flags, one for responses among them; d04 read only the first 100 KB of a 187 KB page and found
  four, so the fifth is not confirmed.
  [monitoring-usage](https://code.claude.com/docs/en/monitoring-usage)
- **Codex CLI's native OTel** (corrected, c13; confirmed, d17). The `[otel]` table has three exporters:
  `exporter` (logs), `trace_exporter` and `metrics_exporter`, each `none`, `statsig`, `otlp-http` (binary or
  JSON) or `otlp-grpc`. Log and trace export is off by default. Metrics are not: `metrics_exporter` defaults to
  `statsig` and follows `analytics.enabled`, so anonymous usage goes to OpenAI unless `[analytics] enabled =
  false`. OTLP metrics are delta temporality unless `OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE` says
  otherwise; `codex.turn.token_usage` is one. Prompts are redacted unless `log_user_prompt` (default false);
  `log_agent_responses` exports final answers only, capped at 64 KiB; newer opt-ins include
  `log_guardian_assessments` and `log_sse_deltas`. Events carry `conversation.id` and `turn.id`. `codex exec`
  JSON mode emits `thread.started`, `turn.started`, `turn.completed`, `turn.failed`, `item.*` and `error`, with
  usage split into input, cached input, cache-write input, output and reasoning output. Rollouts are `.jsonl`
  files under `CODEX_HOME/sessions` (default `~/.codex`), also read as zstd `.jsonl.zst`. Corrected: the event
  list in the docs is "representative" and longer than the lane's. Sharpened by d17: OTLP/HTTP is one exporter
  among four, not the only one as the Gemini lane put it. Unverified: that span `thread.id` is the process thread,
  and that names change between releases (no source says so).
  [otel README](https://raw.githubusercontent.com/openai/codex/main/codex-rs/otel/README.md),
  [config reference](https://developers.openai.com/codex/config-reference),
  [config schema](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/config.schema.json)
- **Gemini CLI** (corrected, c14; confirmed, d21). Native export of logs, metrics and traces. Telemetry is off by
  default, targets OTLP gRPC on `localhost:4317`, and is set in `.gemini/settings.json` or by `GEMINI_TELEMETRY_*`
  variables. `logPrompts` defaults to true, so prompt text is logged once telemetry is on; detailed trace
  attributes need `telemetry.traces`. Every signal carries `session.id` and `installation.id`, and `user.email`
  when signed in. Corrected: it does honour `OTEL_EXPORTER_OTLP_ENDPOINT`, after its own flag and variable.
  [telemetry](https://geminicli.com/docs/cli/telemetry/)
- **Cursor, now Grok Build** (corrected, c15; confirmed, d21). cursor.com docs redirect to docs.grok.com. The OTel
  export is Enterprise-only, still beta and server-side: metrics and logs over OTLP/HTTP protobuf, no traces.
  Conversation content is opt-in (32 KiB a message), tool I/O a separate opt-in; sub-agent prompts are never
  exported. Hooks exchange JSON over stdio, cover session, prompt, tool, sub-agent, shell, MCP and file events, and
  can block and in places rewrite. User hooks at `~/.cursor/hooks.json` and project hooks work on every plan;
  Enterprise adds MDM-managed and team hooks. Corrected: outside Enterprise, the Teams Admin API also gives
  per-event model and token usage, so hooks are the only capture point for agent actions, not for usage.
  [OTel export](https://docs.grok.com/build/agents-window/enterprise/opentelemetry-export),
  [hooks](https://docs.grok.com/build/agents-window/hooks)
- **The rest of our harnesses** (corrected, c16). Grok CLI 1.0.97 does have an opt-in native exporter (metrics and
  OTLP logs, no traces) behind `GROK_EXTERNAL_OTEL=1`; this rests on the shipped binary's embedded docs and a
  third-party guide, not an xAI page. Muse Code 1.4.25 appears to carry an OTLP exporter but Meta documents none:
  unconfirmed. No native export was found for Kimi Code CLI 2.5.2, Junie or T3 Code, pending a fuller check.
  [SigNoz guide](https://signoz.io/docs/grok-build-observability/),
  [Kimi env vars](https://www.kimi.com/code/docs/en/kimi-code-cli/configuration/env-vars.html)

**What follows for us.** We decided to keep [everything a harness
records](../decisions/2026-12-03-all-of-the-data.md) and that [each harness's own files, secret-stripped, are the
record](../decisions/2026-12-03-raw-files-are-the-record.md), every table rebuilt from them by a versioned parser.
The standards support that order: GenAI conventions and OpenInference are both entirely Development, and v0.1.0
already renamed the token metric and merged a span kind. `gen_ai.*` and OpenInference appear only in the viewer
export ([no standing viewer](../decisions/2026-12-03-no-standing-viewer.md)), never in the record. Native OTel is
uneven and mostly content-off, and Claude Code's raw-body switch shows the alternative is all or nothing: whole
conversations in log events. Session-file parsing stays necessary (01: the files hold more than the exporters
send). [The first slice is Claude Code alone](../decisions/2026-12-03-one-harness-end-to-end-first.md), from
capture to one number; Codex follows later, and since it deletes its rollouts after about 8 days and may compress
them, its sessions from before then are captured only as far as its SQLite store still holds them. ATIF is the
closest published shape to our rebuilt session tables, with sub-agents embedded, and is read before their schema is
fixed (the brief's `agent-record` step 1); it is also the natural format to export a session for replay. Agent
Trace answers a different question (which lines an agent wrote) and could attach to the pull-request provenance
this repository already writes.

## Storage for a team

- **DuckDB** (corrected, c17; confirmed, d12). One process at a time opens a file read-write; another gets "Could
  not set lock on file". Quack, its client-server protocol, was introduced in 1.5.3 (May 2026) and announced on
  12 May 2026; several client processes can then write one database, peaking at 5,434 small transactions a second
  with 8 threads. DuckDB 2.0.0 LTS "Cinnamon Teal" (21 October 2026, supported to at least October 2027) polished
  Quack and added `-serve`, `-connect` and `CONNECT`, async I/O for object-storage reads, a `VARIANT` type and a
  CLI Agent Mode. 2.0.1, the first patch, came on 20 November 2026. Corrected: the post does not call Quack beta.
  [concurrency](https://duckdb.org/docs/2.0/connect/concurrency),
  [Quack](https://duckdb.org/2026/05/12/quack-remote-protocol),
  [2.0.0](https://duckdb.org/2026/10/21/announcing-duckdb-200),
  [2.0.1](https://duckdb.org/2026/11/20/announcing-duckdb-201)
- **DuckDB reads and writes Iceberg** (confirmed, d06). With an Iceberg REST catalog attached (`ATTACH ... TYPE
  iceberg`), the extension supports INSERT, UPDATE, DELETE and MERGE INTO, on partitioned and unpartitioned
  tables. Deletes are merge-on-read positional deletes only, and a write fails if the table's write mode is set to
  anything else. A direct `iceberg_scan` needs no catalog and is read-only.
  [writing](https://duckdb.org/docs/2.0/core_extensions/iceberg/writing_to_iceberg.html),
  [overview](https://duckdb.org/docs/2.0/core_extensions/iceberg/overview.html)
- **DuckLake** (corrected, c18 and d15). MIT, spec and extension. 1.0 was released on 13 April 2026; 1.1 on 21
  October 2026, with a new extension shipped in DuckDB 2.0 that still reads and writes 1.0 catalogs (migration is
  opt-in). Parquet sits in object storage, metadata in a SQL catalog: DuckDB, PostgreSQL, SQLite, Quack or MySQL
  (not recommended). A DuckDB-file catalog takes one process at a time, so several writers need a catalog every
  machine reaches, usually Postgres. Writers write Parquet first; the catalog commit publishes it. Small writes are
  inlined into the catalog (10 rows by default). With `ENCRYPTED`, Parquet data and delete files are encrypted, a
  fresh key per write stored in the catalog; Puffin deletion vectors are not. MotherDuck sells a hosted DuckLake,
  whose concurrent writes from one account must be append-only; its agent-observability guide flattens OTel spans
  into SQL tables, with content kept apart: span analytics, not a transcript store. Corrected: only a commit that
  clashes on the snapshot id without a logical conflict retries; a logical conflict aborts. Corrected by d15:
  MotherDuck is not on DuckLake's list of catalog databases. That list makes Grok's reading and c18's check
  ("Postgres, or MotherDuck") wrong on MotherDuck, and the Astra and Gemini lanes too, which offered "Postgres or
  MotherDuck" as the catalog. Muse's MySQL was right, though not recommended. The Gemini lane's "requires DuckDB
  2.0+" overstates it, and encryption is not new in 1.1.
  [1.0](https://ducklake.select/2026/04/13/ducklake-10/),
  [1.1](https://ducklake.select/2026/10/21/ducklake-11/),
  [catalogs](https://ducklake.select/docs/stable/duckdb/usage/choosing_a_catalog_database),
  [conflicts](https://ducklake.select/docs/stable/duckdb/advanced_features/conflict_resolution),
  [encryption](https://ducklake.select/docs/stable/duckdb/advanced_features/encryption),
  [MotherDuck DuckLake](https://motherduck.com/docs/integrations/file-formats/ducklake/),
  [agent observability](https://motherduck.com/docs/getting-started/agent-observability/)
- **Cloudflare Basin** (corrected, c19; confirmed, d08). GA on 1 October 2026; Basin was formerly the Cloudflare
  Data Platform. Pipelines became Basin Pipelines, R2 Data Catalog became Basin Catalog and R2 SQL became Basin
  SQL; existing resources keep working but "will be deprecated over time". Basin Pipelines writes Iceberg tables to
  Basin Catalog, or JSON or Parquet files to R2. Basin Catalog is managed Iceberg behind a standard REST catalog,
  and compacts files, expires snapshots and optimises manifests itself. DuckDB, Spark, Snowflake and PyIceberg can
  read it, and R2 charges no egress. Sharpened by d08: the lanes' GA blog link returns 404; the post is at
  `blog.cloudflare.com/cloudflare-basin`, and the Gemini lane's recommendation still names the parts by their old
  names. Whether DuckDB should read Basin's Iceberg tables or Pipelines should land Parquet for DuckLake is still
  untested by us.
  [changelog](https://developers.cloudflare.com/changelog/post/2026-10-01-basin-ga/),
  [blog](https://blog.cloudflare.com/cloudflare-basin/),
  [Basin Catalog](https://developers.cloudflare.com/basin-catalog/)
- **Basin's limits and deletes** (corrected, d07). The Pipelines overview promises exactly-once delivery to R2;
  the limits page caps an ingestion request at 5 MB. Neither documents a producer idempotency key or
  deduplication. Deleting data from Basin Catalog must go through a catalog transaction; deleting metadata or data
  files by hand can corrupt the catalog. Corrected: the Astra lane cited the limits page for exactly-once, and said
  bucket lifecycle rules on live table prefixes corrupt tables; Cloudflare never mentions lifecycle rules, so that
  is an inference from the warning, not Cloudflare's statement.
  [Pipelines](https://developers.cloudflare.com/basin-pipelines/),
  [limits](https://developers.cloudflare.com/basin-pipelines/platform/limits/),
  [deleting data](https://developers.cloudflare.com/basin-catalog/deleting-data/)
- **Cloudflare D1** (confirmed, d01). Each database is single-threaded, processing one query at a time; it is
  capped at 10 GB on Workers Paid (500 MB Free), a row or BLOB at 2 MB, and a query result at 50 MB (since 4
  November 2026). Time Travel keeps 30 days on Paid. An account may hold up to 1,000,000 databases and 1 TB, so
  the size cap is per database. That D1 is unfit as a transcript store is the lanes' own inference, not
  Cloudflare's; the 2 MB row and 50 MB result caps are what bite on transcript payloads.
  [limits](https://developers.cloudflare.com/d1/platform/limits/)
- **Redaction in the Collector** (confirmed, c20). The contrib redaction processor keeps only `allowed_keys` (an
  empty list allows none), masks parts of allowed values that match `blocked_values`, and can hash with HMAC-SHA256
  or 512 (added 20 February 2026). Beta for traces, alpha for logs and metrics. The transform and attributes
  processors can hash and drop. The official guidance: not collecting beats redacting, and hashes of small input
  spaces can be reversed.
  [README](https://raw.githubusercontent.com/open-telemetry/opentelemetry-collector-contrib/main/processor/redactionprocessor/README.md),
  [handling sensitive data](https://opentelemetry.io/docs/security/handling-sensitive-data/)

**What follows for us.** The table-format question is decided: [plain files
first](../decisions/2026-12-03-plain-files-first.md), raw files under one prefix and rebuilt tables as
date-partitioned Parquet under another, with a small manifest per upload and DuckDB reading by glob. It reopens
when two writers must change one table at once or a reader needs a table as it stood on a past day. The new facts
make the later step cheaper, not the first one different: DuckDB now writes Iceberg through a REST catalog, and
DuckLake 1.1 ships with DuckDB 2.0, so either format can register the same files later. Two cautions carry over.
DuckDB writes Iceberg deletes only as merge-on-read, and Basin Catalog's tables must be deleted through the
catalog, so a lifecycle rule must never touch a catalog-managed prefix once one exists. None is wanted anyway: the
record [does not expire](../decisions/2026-12-03-kept-and-erased-by-command.md), and an erase command deletes a
session or a secret through the Worker, rebuilds the tables without it and leaves a tombstone. Writers reach the
bucket through [an ingest Worker](../decisions/2026-12-03-an-ingest-worker-is-the-way-in.md), not Basin
Pipelines, each with its own token; the Worker stamps the sender as [a GitHub
login](../decisions/2026-12-03-a-person-is-a-github-login.md), and its daily cron [tells Benjamin privately when a
machine has gone quiet](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md). If Pipelines is ever
put behind it, it caps a request at 5 MB and has no idempotency key, so the Worker's manifest must carry the
dedupe. Quack is not a shared store for us: it needs a server alive, which the R2 decision chose against. D1 is
not a record store at these caps; at most it could hold the Worker's small control state, which nothing has
decided. On redaction, the Collector processor works on attributes and is built for metadata, and none of these
tools was checked on free text. Our own method is decided: [redaction replaces and
counts](../decisions/2026-12-03-redaction-replaces-and-counts.md), three passes on the machine (known secret
formats, high-entropy strings, the machine's own secret values), each hit a typed placeholder counted in the
manifest, proven by planted canaries, and only for the sessions of [enrolled
repositories](../decisions/2026-12-03-enrolled-repositories-only.md).

## Tools that already parse harness session files

- **agentsview** (corrected, c21 and d09). kenn-io/agentsview (wesm/agentsview redirects there), MIT, copyright
  Kenn Software LLC; Wes McKinney is its top contributor, though no project page names him as author. Go, one
  binary with the frontend embedded. Its own counts disagree: the README's list has 74 agents (c21), its About
  line says more than 50, its site "60+ agent formats". Among them are Claude Code, Codex, Cursor, Gemini CLI,
  Antigravity, OpenCode, Junie, Kimi, Muse Code, Grok and Copilot CLI. It syncs into SQLite with FTS5, can push to
  PostgreSQL or ClickHouse (a read-only `pg serve` for team dashboards, with an optional shared bearer token),
  serves a UI on 127.0.0.1:8080, prices tokens from LiteLLM and OpenRouter rates, and nests Cursor CLI sub-agents
  since v0.43.0. Hosted Raw Sync is a separate path with device credentials. Its session export reports schema
  version 7 with a per-session `transcript_revision` counter, which the docs say adds no durable checkpoint, no
  modified-since filter and no tombstones. Git outcomes are opt-in (`stats --include-git-outcomes`). Corrected:
  the `outcome_confidence` column defaulting to low belongs to each session's heuristic outcome signal, not the git
  outcomes. Corrected by d09: the Astra lane read the export as having checkpoint semantics, the reverse of the
  docs, and the Gemini lane called Wes McKinney its creator.
  [agentsview](https://github.com/kenn-io/agentsview),
  [schema.sql](https://github.com/kenn-io/agentsview/blob/main/internal/db/schema.sql),
  [pg sync](https://www.agentsview.io/docs/pg-sync/),
  [session export](https://www.agentsview.io/docs/session-export/)
- **ccusage** (corrected, c22). A local CLI that reads the usage logs of exactly 20 harnesses (Claude Code, Codex,
  OpenCode, Amp, Kimi, Copilot CLI, Gemini CLI, Antigravity, Grok Build CLI and others) and prints tables or
  `--json`. It stores no transcripts. Codex logs carry no USD cost, so cost is estimated from tokens with LiteLLM
  prices. Unified views skip OpenCode's copies of Claude Code turns, and the docs say a turn across midnight can be
  counted twice or partly left out. Corrected: 20, not "20+", and it is not batch-only: it has a statusline
  command and active-block monitoring.
  [guide](https://ccusage.com/guide/), [Codex](https://ccusage.com/guide/codex/)
- **cass and casr** (corrected, c23). cass (coding_agent_session_search, Rust) is a local TUI and CLI index of
  session history with JSON output for agents, over 30 providers including Codex, Claude Code, Gemini CLI, Cursor,
  OpenCode, Kimi Code, Muse Code, Antigravity and Grok Build. casr converts a session into another harness's
  native file through a canonical intermediate form and prints the resume command. Its author says each harness
  "uses a totally different format". Corrected: casr shares no code with cass; it grew from the same work.
  [cass](https://github.com/Dicklesworthstone/coding_agent_session_search),
  [casr](https://github.com/Dicklesworthstone/cross_agent_session_resumer)
- **Grafana agento11y** (corrected, c24). Apache 2.0. Plugins for Cursor, Claude Code, Codex, Copilot CLI,
  OpenCode, Pi, Vibe and Kiro CLI record sessions locally and can backfill 90 days. Forwarding to Grafana Cloud is
  optional and sends metadata only by default (model, tokens, tool names, timing, estimated cost); prompts and
  output stay local unless the user chooses more. Corrected: the licence is stated, and 2 December 2026 is the
  announcement, not the first release (tags go back to at least October).
  [blog](https://grafana.com/blog/agento11y-open-source-safety-and-observability-for-local-coding-agents-by-grafana-labs/),
  [repo](https://github.com/grafana/agento11y)
- **Vendor usage APIs undercount** (corrected, c25). Anthropic's Claude Code Analytics API returns one UTC day a
  call, counts only Claude Code's own commits and pull requests, and omits usage by people signed in on Pro, Max,
  Team or Enterprise. OpenAI deprecated its Codex daily-usage endpoint for a unified one that returns ChatGPT and
  Codex usage together. Cursor's API overview lists Admin, Analytics and AI Code Tracking for Enterprise.
  Corrected: subscription usage is visible elsewhere (Anthropic's Enterprise Analytics API, claude.ai dashboards,
  OTel); the 15 December 2026 retirement date comes only from a third party (DX); some Cursor Admin endpoints work
  on Teams.
  [Claude Code Analytics API](https://platform.claude.com/docs/en/manage-claude/claude-code-analytics-api),
  [Codex migration](https://learn.chatgpt.com/docs/enterprise/analytics-api-migration),
  [Cursor admin API](https://docs.grok.com/build/agents-window/account/teams/admin-api)

**What follows for us.** Parsing the files is a solved problem in other people's code, and three tools each cover
far more harnesses than beep-effect's two parsers did. Their schemas are the cheapest map of what each harness
writes, and 01's warning holds: formats move, so a parser is something that breaks, and casr's author agrees.
That is why it is decided that [the raw files are the record](../decisions/2026-12-03-raw-files-are-the-record.md)
and our parsers are versioned and rerun: a parser fault is mended by a rebuild, not lost. None of these tools is
the team record: agentsview is a per-machine SQLite with optional push, and its export has no durable checkpoint
or tombstones, so it cannot be our change feed; ccusage keeps no sessions; agento11y forwards metadata only by
default. These tools also read every project on a machine; ours reads only the sessions of [enrolled
repositories](../decisions/2026-12-03-enrolled-repositories-only.md), and [one harness, Claude Code, end to
end](../decisions/2026-12-03-one-harness-end-to-end-first.md) before any other. With agentsview now confirmed
MIT, its parsers can be read and borrowed as each later harness is added, and the packages stay [built here,
liftable](../decisions/2026-12-03-built-here-liftable.md). The vendor APIs confirm 01's rule that list
price, subscription use and real spend are three numbers: none of them gives the third on its own.

## Evals and self-improvement

- **Harness and eval frameworks** (confirmed, c26). Harbor (Apache 2.0, from the Terminal-Bench creators) is the
  official Terminal-Bench 2.0 harness; it runs containerised tasks against pluggable agents (Claude Code,
  OpenHands, Codex CLI) and defines ATIF. Inspect AI is MIT (UK AI Security Institute). promptfoo is MIT; OpenAI
  announced on 9 March 2026 it would acquire it, and its README says it is part of OpenAI and stays MIT.
  [Harbor](https://github.com/harbor-framework/harbor),
  [promptfoo](https://openai.com/index/openai-to-acquire-promptfoo/)
- **Anthropic's eval guidance** (confirmed, d11). "Demystifying evals for AI agents" (9 January 2026) says 20 to 50
  simple tasks drawn from real failures is a good start. It prefers deterministic graders where possible, LLM
  graders calibrated against human experts where not, and human graders for extra checks. It expects regression
  evals to pass at nearly 100%, and defines pass^k (all k trials succeed) beside pass@k (at least one does).
  [article](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)
- **Throughput and token spend are poor proxies** (corrected, c27). Thoughtworks Radar put "coding throughput as a
  measure of productivity" in Caution in April 2026 and kept it there in November; April suggests first-pass
  acceptance as a leading indicator. A JetBrains study of 404 engineers (arXiv 2611.13396) found that among weeks
  with similar commit counts the 90th percentile of spend was 39 to 240 times the 10th, and recommends spend mainly
  for resource accounting. METR's February 2026 update calls its late-2025 estimates (18% speedup for returning
  developers) an unreliable signal because of selection effects, likely a lower bound. Corrected: the ring is
  Caution, not Hold; METR does not call its 2025 study "historical"; no source says these metrics are "noise".
  [Radar](https://www.thoughtworks.com/en-us/radar/techniques/coding-throughput-as-a-measure-of-productivity),
  [arXiv 2611.13396](https://arxiv.org/abs/2611.13396),
  [METR](https://metr.org/blog/2026-02-24-uplift-update/)
- **Context files** (corrected, d19). ETH Zurich's "Evaluating AGENTS.md" (arXiv 2602.11988, v3 of 29 September
  2026, with LogicStar.ai) found LLM-generated context files lowered resolution in most settings, but by little
  and not significantly (0.5% on SWE-bench, p=0.87; 2% on CTXbench, p=0.37), while raising inference cost by over
  20%. Developer-written files improved resolution by 2.4% on average, also not significant (p=0.21), and raised
  cost by up to 19%. A second study (arXiv 2601.20404, 10 repositories, 124 pull requests) found an AGENTS.md went
  with 28.64% lower median runtime and 16.58% fewer output tokens, with completion comparable; it measures
  efficiency only. Corrected: the Gemini lane overstated the drop; v3 softened v1's "tend to reduce task success
  rates" to "does not generally improve".
  [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988), [efficiency](https://arxiv.org/abs/2601.20404)
- **Prompt optimisers** (corrected, c28 and d24). GEPA (arXiv 2507.19457, ICLR 2026 oral; MIT, `gepa-ai/gepa`,
  also `dspy.GEPA`) is a reflective prompt optimiser that selects candidates from a Pareto frontier. The current
  abstract says 6% over GRPO on average across six tasks (up to 20%) with up to 35 times fewer rollouts; the ICLR
  page says 6 points (up to 19). It is over 10% over MIPROv2. It optimises a compound system's prompts; it is not a
  study of a harness editing its own instructions. ReAPO (arXiv 2611.36061, all authors at UiPath, which funded
  it) matches or beats GEPA and MIPROv2 on most benchmarks with 2 to 7 times fewer rollouts, and warns that single
  runs on small benchmarks can change the apparent ranking. Corrected: GEPA wins on PUPA; the paper says variance
  "may obscure" gains, and its intervals overlap GEPA's on five of six benchmarks. Corrected by d24: the Gemini
  lane's "6% to 10% on average" mixes two versions; the 10% is v1, four tasks, now superseded.
  [GEPA](https://arxiv.org/abs/2507.19457), [ReAPO](https://arxiv.org/abs/2611.36061)
- **ACE, evolving playbooks** (corrected, c29 and d24). ACE (arXiv 2510.04618, ICLR 2026; repository
  `ace-agent/ace`, Apache 2.0) keeps a playbook of bullets with helpful and harmful counters, maintained by
  Generator, Reflector and Curator roles through delta updates merged without a model, to avoid collapse under
  full rewrites. It reports
  +10.6% on agent benchmarks and +8.6% on finance; on offline AppWorld it beats ReAct with GEPA by 11.9% in the
  text (its Table 1 implies about 13 points), with 82.3% lower adaptation latency and 75.1% fewer rollouts.
  Corrected: an independent re-evaluation exists (arXiv 2611.30494, November 2026) on 8B models with the official
  code, and found limited, inconsistent gains over plain baselines. The viral "append lessons to CLAUDE.md, never
  delete" recipe and its 38.6% to 64.2% figure are not in the ACE paper; their source and the cass user's report
  of thousands of over-specific rules could not be verified.
  [ACE](https://arxiv.org/abs/2510.04618), [re-evaluation](https://arxiv.org/abs/2611.30494)
- **Meta-Harness** (confirmed, d16). arXiv 2603.28052 (30 March 2026) runs an outer-loop proposer that reads the
  source, scores and execution traces of all earlier candidate harnesses through a filesystem, and reports
  discovered harnesses that beat the best hand-built ones on TerminalBench-2. On Opus 4.6 it scored 76.4% and
  ranked second, behind a result the authors could not reproduce; on Haiku 4.5 it ranked first at 37.6%, 2.1
  points ahead. Search and final evaluation used the same 89 tasks, with no held-out split.
  [Meta-Harness](https://arxiv.org/abs/2603.28052)

**What follows for us.** The evidence supports two things. First, volume metrics are not outcomes: 01 found
beep-effect never collected an outcome, and the field's suggestion is first-pass acceptance. It is decided that a
merge [held up unless its lines are rewritten within 30
days](../decisions/2026-12-03-held-up-is-rework-within-thirty-days.md) or `main` went red on it, beside the
decisions and quality-loop rounds this repository already holds. Goals and their steps enter the model as [a
generic unit of work](../decisions/2026-12-03-a-generic-unit-of-work.md) the repository declares, so a rewrite by
a later step of the same goal is left out of rework. Second, self-improvement claims are fragile: the one
independent check of ACE found weak gains, ReAPO shows single runs mislead, Meta-Harness had no held-out split,
and context files written by a model did not help while costing a fifth more. It is decided that [the loop opens
pull requests](../decisions/2026-12-03-the-loop-opens-pull-requests.md) a person merges, judged by the same rework
rule, so no instruction change reaches `main` unread, and that the loop is the last of [four goals in
order](../decisions/2026-12-03-agent-metrics-four-goals-in-order.md), built once there is a number for it to move. What it must
show before opening one is still open, asked at `agent-loop` step 1; this evidence argues for repeated runs with
an interval, pass^k beside pass@k, and a held-out set, and for cost as a column of its own when a change grows a
context file. Replay of a stored session needs its content, which [the
shared-transcript decision](../decisions/2026-12-03-redacted-transcripts-are-shared.md) allows. Harbor's
containerised tasks and ATIF are the nearest published shape for replaying a session as an eval, and Anthropic's
20 to 50 tasks from real failures is a fair first size.

## Agent-facing surfaces

- **MCP servers over telemetry** (corrected, c04). Phoenix (19.0.0 or later) has a built-in remote MCP at `/mcp`,
  still beta: read-only SQL and GraphQL query tools behind a default code mode that runs Python in a sandbox with
  no filesystem or network. Corrected: the server as a whole is not read-only; it exposes the REST API and GraphQL
  mutations where the deployment can write. Langfuse's MCP lists 110 tools (52 in July), including writes such as
  `createScore` and `createEvaluator`, all on by default, restricted only by a client allowlist. Braintrust's MCP
  has `sql_query` and `infer_schema`, with writes under the caller's permissions. A vendor-written Pydantic
  comparison (one run, synthetic) found SQL paths took fewest calls on a multi-step question, and says it "does not
  prove SQL always wins".
  [Phoenix MCP](https://arize.com/docs/phoenix/integrations/mcp),
  [Langfuse MCP](https://langfuse.com/docs/api-and-data-platform/features/mcp-server.md),
  [Braintrust MCP](https://docs.braintrust.dev/integrations/developer-tools/mcp),
  [Pydantic](https://pydantic.dev/articles/observability-tools-agents-want)
- **Opik's MCP** (corrected, d05). One tool, `write`, can score, comment, save prompt versions and create traces,
  test suites and experiments; everything else reads, and nothing deletes. There is no read-only mode yet: the FAQ
  says to gate `write` with the client's tool approval. Scope is one workspace per client config, under the user's
  permissions. Cursor's hard 60-second per-call timeout is hit when reading very large traces; Claude Code and VS
  Code have no such cap. Corrected: the timeout is Cursor's alone, and the FAQ is silent on per-project scope.
  [Opik MCP FAQ](https://www.comet.com/docs/opik/mcp-server/faq)
- **MotherDuck's MCP and Code Mode** (corrected, d20). MotherDuck's hosted remote MCP server has a read-only
  `query` tool and a read-write `query_rw` tool and exposes both; restricting writes is the user's job (block the
  tool in the client, use a read-scaling token, or filter through a proxy). The read-only default belongs to the
  separate local `mcp-server-motherduck`, which has one `execute_query` tool and writes only with `--read-write`.
  Cloudflare's Code Mode post of 26 September 2025 offered one tool that runs model-written TypeScript in V8
  isolates; the `search()` and `execute()` pair, and the drop from about 1.17 million tokens to about 1,000, come
  from a later post of 20 February 2026, measured by Cloudflare against a hypothetical server. Corrected: the
  Gemini lane merged the two MotherDuck servers into one read-only-by-default server, and credited the 2025 post
  with the 2026 figures.
  [MotherDuck read-only](https://motherduck.com/docs/key-tasks/ai-and-motherduck/mcp-workflows/securing-read-only-access/),
  [mcp-server-motherduck](https://github.com/motherduckdb/mcp-server-motherduck),
  [Code Mode](https://blog.cloudflare.com/code-mode/),
  [Code Mode MCP](https://blog.cloudflare.com/code-mode-mcp/)
- **Session identity on MCP calls** (corrected, c05). Codex puts `threadId`, `sessionId`, `callId` and turn
  metadata in `params._meta` of each MCP `tools/call`. Claude Code sends no session id in the request; stdio
  servers get `CLAUDE_CODE_SESSION_ID` in their environment, and HTTP servers see only the connection's
  `Mcp-Session-Id`. Cursor sends no conversation id. Corrected: the claim that Claude, Codex and Cursor all send
  one, and the claude.ai-connector limit, did not hold; the cited X post could not be read.
  [Claude Code changelog](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md),
  [Codex](https://github.com/openai/codex)
- **Prompt-injection defences by design** (confirmed, d23). CaMeL (arXiv 2503.18813, Google, Google DeepMind and
  ETH Zurich) takes control and data flow from the trusted user query, so untrusted data cannot change the
  program, and runs it in an interpreter that tracks each value's provenance and blocks a tool call that breaks a
  policy. Fides (arXiv 2505.23643, Microsoft) is a planner that tracks confidentiality and integrity labels by
  dynamic taint-tracking and checks each tool call against a policy before it runs.
  [CaMeL](https://arxiv.org/abs/2503.18813), [Fides](https://arxiv.org/abs/2505.23643)
- **GitHub Agentic Workflows** (corrected, c30 and d22). MIT. Technical preview on 13 February 2026, public preview
  in June, generally available since 28 October 2026. `gh aw compile` turns Markdown with YAML frontmatter into a
  pinned `.lock.yml` Actions workflow. The agent job is read-only and sandboxed by default; writes go only through
  declared `safe-outputs`, which separate jobs with scoped permissions buffer, check and apply
  (`create-pull-request` defaults to one); secrets stay out of the agent job. Engines: Copilot CLI by default
  (it needs a Copilot licence), Claude Code, Codex, Gemini, Pi and custom. Releases 0.83.3 to 0.85.4 were
  withdrawn over a security vulnerability. Corrected by d22: the Gemini lane still called it a GitHub Next
  technical preview, and Pi was missing from the engine list.
  [gh-aw](https://github.com/github/gh-aw),
  [safe outputs](https://github.github.com/gh-aw/reference/safe-outputs/),
  [GA](https://blog.github.com/changelog/2026-10-28-github-agentic-workflows-generally-available/)

**What follows for us.** The surface is decided: [the MCP server gives prebuilt briefings and read-only
SQL](../decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md), takes no writes, and runs on the
agent's machine as a command of our CLI reading R2. Over files on R2 the SQL is a DuckDB read, which also avoids
the span queries that hung Phoenix (01). The new checks back the no-writes rule: Langfuse turns writes on by
default, MotherDuck's hosted server exposes `query_rw` unless the user blocks it, and Opik can gate its `write`
tool only in the client. A server that has no write tool needs no such gate. Session identity on a call is uneven
(Codex sends it; Claude Code only to stdio servers, through the environment), so the decision takes which briefings
a session read from that session's own tool calls afterwards. Who may run SQL over content, as against metadata, is
still open: whether a reader other than the MCP server on an enrolled machine is let in is asked at
`agent-briefings` step 1, and who may read content when a second person joins. Code Mode's `search()` and
`execute()` pair is a way to keep a large tool surface small in context, and matters only if the SQL tool's schema
grows. For the out-of-band agent it is decided that [the loop opens pull
requests](../decisions/2026-12-03-the-loop-opens-pull-requests.md), each stating its evidence as counts, and that
[nothing from sessions appears in this public
repository](../decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md). Where it runs is still
open, asked at `agent-loop` step 1. gh-aw fits the shape (read-only agent job, one pull request as a declared
output, now GA and MIT), but a workflow in this public repository's Actions would need a reader token for R2 in its
settings. [The ingest-Worker decision](../decisions/2026-12-03-an-ingest-worker-is-the-way-in.md) left how a reader
is let in open, and [the watcher decision](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md)
already rejected a scheduled GitHub workflow for that reason. The agent also reads untrusted text from transcripts;
CaMeL and Fides show the by-design answer is to keep that text from steering which tools run, and here the only
write is a pull request a person reviews.

## Candidates

| Name | What | Licence | As what it could serve us | Reason against |
| --- | --- | --- | --- | --- |
| Arize Phoenix | trace and eval server | ELv2 server, Apache 2.0 clients | a local viewer for an exported session | one tenant; not for our volume; no bulk export (01) |
| Langfuse | trace and eval platform | MIT core, `ee/` separate | an export target; a team viewer if one is ever kept | four stores to run; retention and project roles need a key |
| Laminar | trace, eval and SQL platform | Apache 2.0 core, Signals need a key | an export target with a SELECT-only SQL API | ClickHouse and Postgres to run |
| Comet Opik | trace, eval and prompt platform | Apache 2.0 | an export target | five services to run; no user management self-hosted; MCP `write` gated only in the client |
| LangSmith | hosted trace platform | proprietary | none | proprietary; export Enterprise-only for new sign-ups |
| OpenLIT | hook capture and backend | Apache 2.0 | a reference for hook wiring and native-OTel dedupe | its own ClickHouse store, not ours |
| opentelemetry-hooks | hooks to GenAI spans | MIT | span emitter for harnesses without OTel | no dedupe with native telemetry |
| OTel GenAI semconv | span vocabulary | Apache 2.0 | a projection in the viewer export | all Development; renamed and merged in v0.1.0 |
| OpenInference | span vocabulary | Apache 2.0 | Phoenix's native projection | all Development; a second vocabulary |
| ATIF | trajectory JSON | Apache 2.0 (Harbor) | a reference for our session tables and replay export | made for benchmarks, not live sessions |
| Agent Trace | line attribution spec | CC BY 4.0 | attribution on pull requests | answers a different question |
| git-ai | line attribution in Git notes | Apache 2.0 | attribution on pull requests | lost on hosted squash merges without its CI actions |
| DuckDB | query engine | not checked | the engine reading R2 | one writer per file |
| DuckLake | table format | MIT | a format over our Parquet, later | needs a Postgres catalog for several writers |
| Basin Catalog | managed Iceberg | proprietary service | a format over our Parquet with compaction, later | old names deprecating; untested with our files |
| Cloudflare D1 | serverless SQLite | proprietary service | small control state at most | 2 MB rows, 50 MB results, 10 GB a database |
| Collector redaction | attribute redaction | Apache 2.0 | redacting metadata in an OTel path | attributes only; not free-text transcripts |
| agentsview | session parser and UI | MIT | parsers for 50 to 74 agents to read and borrow | per-machine store; export has no durable checkpoint |
| ccusage | usage and cost CLI | not checked | a cross-check on token and cost numbers | keeps no sessions |
| cass, casr | session index, converter | not checked | parsers and a canonical form to compare | local only |
| Grafana agento11y | local recorder | Apache 2.0 | 90-day backfill; local capture | forwards metadata only by default |
| Harbor | eval harness | Apache 2.0 | replaying sessions as tasks | benchmark-shaped |
| Inspect AI, promptfoo | eval frameworks | MIT | eval runners | not checked against our needs |
| GEPA, ACE | prompt and playbook optimisers | MIT, Apache 2.0 | methods for the loop's proposals | gains small or unreplicated outside their benchmarks |
| Meta-Harness | harness search method | not checked | a reference for a proposer reading traces | no held-out split in its own evaluation |
| gh-aw | agent workflows in Actions | MIT | the out-of-band agent's runner | GitHub-bound; R2 reader token in a public repository's settings |

"Not checked" means no sceptic confirmed the licence; a lane may have named one.

## Where the lanes disagree

- **ATIF.** Muse found no primary source; Grok cited Harbor's RFC 0001 at v1.8. The check sided with Grok (c10),
  and Astra and Gemini also cite v1.8; d03 found it now marked Current.
- **Muse Code's OTel.** Muse said it has an exporter that cannot send custom headers; Grok found none. The check
  found an exporter in the binary but no Meta documentation: unconfirmed (c16). Astra said Meta documents
  `/export trajectory` as the full session log; said by one lane, unchecked.
- **DuckLake 1.0 date.** Muse and Grok said 13 April 2026, Grok with X search 16 April. The check confirmed
  13 April (c18); 16 April may be MotherDuck's announcement.
- **DuckLake catalogs and writers.** Muse said Postgres, MySQL or SQLite catalogs and that several DuckDB instances
  write concurrently; Grok said SQLite, Postgres or DuckDB and that several writers need Postgres, MotherDuck or
  Quack. Astra and Gemini named Postgres or MotherDuck. c18 sided with Grok; d15 then found the official list is
  DuckDB, PostgreSQL, SQLite, Quack and MySQL (not recommended), without MotherDuck. Muse was right on MySQL, Grok
  on Quack, and every lane that named MotherDuck as a catalog was wrong.
- **Iceberg through Basin Catalog.** Astra and Gemini favour Iceberg tables in Basin Catalog, read by DuckDB
  (Gemini offers DuckLake 1.1 as its second option); the first three lanes and this report kept plain partitioned
  Parquet as the first slice. Decided: [plain files first](../decisions/2026-12-03-plain-files-first.md), with
  either format able to adopt the files later.
- **Phoenix and Laminar.** Astra would keep Phoenix on PostgreSQL for a pilot and compare it with Laminar on the
  same long, interrupted, multi-agent session. Gemini would replace Phoenix with Langfuse v4 or Opik. Decided:
  [no standing viewer](../decisions/2026-12-03-no-standing-viewer.md); such a comparison would be two targets of
  the same export, not a service kept up.
- **AgentsView first.** Astra would pilot AgentsView on two machines before writing parsers, to measure what
  survives export for each harness. The other lanes would borrow its parsers. Decided: [the raw files are the
  record](../decisions/2026-12-03-raw-files-are-the-record.md) and our versioned parsers rebuild every table, so a
  pilot would map fields, not supply the record; its export has no durable checkpoint (d09).
- **A write tool on the MCP server.** Astra would accept annotations through a separate operation that records who
  asserted each claim. Decided: [briefings and read-only
  SQL](../decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md), no writes.
- **Promotion of the loop's changes.** Astra would require a held-out improvement and human review before a change
  is promoted; Gemini would gate it with CODEOWNERS. Decided: [the loop opens pull
  requests](../decisions/2026-12-03-the-loop-opens-pull-requests.md) a person merges; what it must show first is
  open.
- **GEPA margins.** Muse said about 13 points over MIPROv2 and 20 over GRPO; Grok with X search said 6% on average
  over GRPO (up to 20%) and over 10% over MIPROv2; Gemini said 6% to 10%. The checks confirmed Grok with X search
  (c28) and traced Gemini's 10% to the superseded v1 (d24).
- **ACE units.** Muse said +10.6 points; the Grok lanes said +10.6%. The abstract says percent (c29).
- **agentsview licence and version.** Muse and Grok said MIT; Grok with X search said MIT and v0.49.1 come only
  from a directory page, and cited v0.48.0. c21 saw v0.48.0 in the README; d09 confirmed MIT, copyright Kenn
  Software LLC. Astra read its export as having checkpoint semantics; the docs say the reverse (d09).
- **ccusage licence.** Muse said unverified; Grok said MIT. Not checked.
- **Phoenix MCP version.** Muse said `/mcp` is on every server, citing 15.1.0 with about 30 tools; Grok said since
  19. The check found 19.0.0 or later (c04).
- **Langfuse storage and v4.** Grok with X search said v3 moved the core store from Postgres to ClickHouse; Grok
  said Postgres still holds users, projects, prompts and datasets. The check sided with Grok (c02). Gemini dated
  v4 to November 2026, which is Cloud's v4-only date; self-hosted v4 was generally available by July or August
  (d14).
- **Claude Code content flags.** Grok listed three `OTEL_LOG_*` flags; Grok with X search named two and called them
  unconfirmed. c12 found five; d04, reading part of the page, found four, and Gemini had folded two of them into
  one. Four are confirmed.
- **Cursor export contents.** Grok said metrics and logs with opt-in conversation text and tool I/O; Grok with X
  search said three metrics. The check found metrics and logs (c15), still beta (d21).
- **Agent Trace's backers.** Gemini said Cursor backs it; c11 and d10 found Cursor is not on the partner list and
  its linked repository now returns 404.
- **Opik's self-host.** Gemini said full feature parity; d05 found user management left out.
- **MotherDuck's MCP.** Gemini said it is read-only by default; d20 found that true only of the local server.
- **D1.** Gemini would keep D1 to small operational metadata; Astra would use it as the Worker's control plane.
  Both rest on the same limits (d01); nothing has decided a use for it.
- **Helicone.** Muse said it is in maintenance mode after Mintlify's acquisition; Grok added that it was later
  called part of Experiential Labs, with commits on 17 November 2026. Said by the lanes, unchecked.
- **ClickStack licence.** Muse said its component licences are unsourced; Grok with X search said MIT from a
  secondary source. Unchecked.

## Not done

- Five lanes returned: Muse Wonder 1.0, Grok 4.7 through T3 without X search, native Grok 4.7 with X search,
  GPT-6.2 Astra high, and Gemini 4 Neon xhigh through Antigravity.
- 136 + 98 = 234 claims were extracted, and 30 + 24 = 54 checked, each by one Claude Opus 5.5 sceptic and none by
  a second. Verdicts in all: 18 confirmed (6 + 12), 36 corrected (24 + 12), 0 refuted. Parts of some corrected and
  confirmed claims could not be verified and are marked so above (c13, c16, c19, c25, c29; d04 read part of its
  page; d14's v4 table names rest on search snippets).
- The other 180 claims (106 + 74) are unchecked and are not used here, except where marked "said by one lane,
  unchecked".
- Licences marked "not checked" in the candidates table were not confirmed by a sceptic.
- Nothing was installed or run against our own files: no parser, no table format, no redaction of a real session,
  no export into a viewer.
- Free-text secret redaction for transcripts, which the shared-transcript decision depends on, was not researched
  by any checked claim; its method was decided since without it ([redaction replaces and
  counts](../decisions/2026-12-03-redaction-replaces-and-counts.md)).
