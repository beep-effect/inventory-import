---
type: Research
title: Versioning surface inventory
description: Current command, MCP, schema, HTTP and Model API contracts and the decisions needed for compatibility gates.
---

# Versioning surface inventory

Inventory at `4c58b4078a`. The Inventory application release, the HTTP major, the generated OpenAPI document version, an MCP protocol revision and a stored record's format have different consumers and lifetimes. A version bump serves a compatibility policy only when it tells a caller which contract it can still use.

## Command lines

The [command reference](../../../docs/commands.md) documents root scripts, check laws, package scripts and examples. The runtime entry points and command trees below also cover commands that have no example in that reference. The common Effect CLI flags include help, version, completion, wizard and log level. Global and per-command options, aliases, positional arguments, defaults, stdout, stderr, exit status and documented side effects all matter to automation. Several command groups already have JSON or workflow-facing receipts, including `ci plan`, `pr`, `docs model`, `docs graph`, and the app's `api document` and `help-tree`.

| Entry | Actual version source | Callers and scope |
| --- | --- | --- |
| `bun run beep` / `beep-cli` | `0.0.0` from [the tooling entry](../../../packages/tooling/tool/cli/src/bin.main.ts), synchronized with its private manifest | Developer, CI, hook and agent automation. [Root tree](../../../packages/tooling/tool/cli/src/Root.command.ts) and [fast dispatch](../../../packages/tooling/tool/cli/src/Groups.command.ts). |
| `beep app` / Inventory's package scripts and own entry | Inventory manifest, `0.6.1` in this checkout. The release tag sets the released app version. | Dev, build, DB, auth, journeys and machine output. [Inventory entry](../../../apps/inventory/cli/src/bin.main.ts), [app scripts](../../../apps/inventory/package.json), [release rules](../../../docs/releasing.md#the-version). |
| `beep agents` / `agent-record` | `0.0.0` in its entry | Capture, transfer, Witness launcher and operational reports. [Agent record entry](../../../packages/tooling/tool/agent-record/src/bin.main.ts). |
| `beep map` / `app-map` | `0.0.0` in its entry | Mapping and capture commands, including emitted map data. [App map entry](../../../packages/tooling/tool/app-map/src/bin.main.ts). |
| `beep ontology` | `0.0.0` in its entry | Published vocabulary generation, reasoning and browser index. [Ontology entry](../../../packages/ontology/src/bin.main.ts). |
| `agent-briefings-host` | `0.0.0` in its entry | Stdio server launch with required `--repository`, `--worker` and a configured reader credential. [Host entry](../../../packages/agent-briefings/host/src/bin.main.ts). |
| Private Guard subprocess | Internal launch envelope | Serialized [supervisor order](../../../packages/tooling/tool/cli/src/commands/Guard/Supervisor.schema.ts) and process exit semantics. [Guard entry](../../../packages/tooling/tool/cli/src/commands/Guard/bin.main.ts). |

The forwarded commands hand the remaining words to the target CLI. The [root](../../../package.json), [Inventory](../../../apps/inventory/package.json) and [Model](../../../apps/model/package.json) script keys are additional invocation names used by developers and CI. Preserve their forwarding and exit behavior wherever those names are promised. Private package versions are placeholders. The existing [version-sync task](../../../packages/tooling/tool/cli/src/commands/VersionSync/VersionSync.task.ts) checks agreement of version strings. It has no baseline for a removed command, renamed flag or changed result.

### Registered Beep commands

The table records all root groups and their immediate children from `bun run beep --help` and each group's help. The [command reference](../../../docs/commands.md#bun-run-beep) gives the nested paths, documented flags and package script aliases. Its built-in completeness check includes 420 commands across the five documented CLI trees. The standalone briefing host and private Guard protocol are listed above. The full tree and fast dispatch are both relevant when extracting a future CI baseline.

| Root group | Immediate commands |
| --- | --- |
| `agents` | `capture`, `enroll`, `send`, `rebuild`, `erase`, `view`, `mcp`, `briefing-reads`, `build-briefings`, `schedule`, `outcomes`, `links`, `rates`, `replay-candidates`, `loop-proposal`, `loop-weekly` |
| `app` | See the Inventory tree below. |
| `cache` | `enroll`, `status`, `probe` |
| `changes` | `census` |
| `check` | `summary`, `run`, `changed`, `affects`, `profile`, `replay`, `laws`, `ledger-laws`, `by-file`, `packages`, `types`, `proofs`, `tests`, `lint`, `build`, `history`, `baseline`, `pressure` |
| `ci` | `ledger-base`, `mask-deploy-emails`, `not-held`, `tested-main`, `shared-cache`, `robot-pin`, `staging-turn`, `release-head`, `reference`, `security`, `fallow-tests`, `similar-code-scan`, `similar-code-full`, `similar-code-split`, `similar-code`, `nightly-failed`, `night-red`, `pre-push`, `preflight`, `leftovers`, `census`, `census-pulls`, `plan`, `relevance` |
| `commits` | `check`, `prepare`, `query`, `record` |
| `config-sync` | Direct command. |
| `conflicts` | `census`, `install`, `merge`, `regenerate` |
| `create-package` | Direct command. |
| `decisions` | `list`, `move`, `supersede` |
| `deps` | `update`, `lockfile`, `lint`, `outdated` |
| `docs` | `check`, `commands`, `examples`, `fix`, `loop`, `graph`, `glossary`, `migrate-glossary`, `map`, `migrate-origins`, `migrate-packet-goals`, `model`, `packet`, `links`, `retype`, `stale`, `units`, `rework`, `decision-outcomes`, `briefing-evidence` |
| `effect-idioms` | `index`, `lookup` |
| `goals` | `done` |
| `guard` | Direct command. |
| `hook` | `bash`, `ask`, `edit`, `defaults`, `shapes`, `idioms`, `schema-idiom`, `redact` |
| `i18n` | `fill` |
| `infra` | `setup`, `plan-check`, `export`, `dev` |
| `laws` | `assertions`, `atom-builds`, `atom-names`, `auth-table-writes`, `block-files`, `boundaries`, `cause-string`, `ci-partitions`, `clones`, `collections`, `comment-paths`, `component-names`, `configs`, `conflict-markers`, `cycles`, `decision-pointers`, `defaults`, `deprecated-apis`, `diagnostics`, `die`, `direction-classes`, `doc-annotation-leads`, `doc-blocks`, `doc-categories`, `doc-findings`, `doc-layout`, `doc-ledgers`, `doc-links`, `doc-overloads`, `doc-tags`, `dual`, `empty-checks`, `encoded`, `event-props`, `exports`, `fallow-projects`, `fast-refresh`, `fn-return`, `format`, `format-hook`, `hazards`, `identity`, `imports`, `internals`, `keys`, `late-checks`, `law-inputs`, `literal-aliases`, `literal-case`, `locale-format`, `loggers`, `logging-privacy`, `lower`, `metrics`, `misused-spread`, `model-inputs`, `module-folders`, `module-headers`, `native-arrays`, `ontology-terms`, `opaque-structs`, `option-identity`, `or-die`, `pattern-keys`, `places`, `plural-helpers`, `private-paths`, `process-exits`, `promises`, `props-types`, `provenance`, `readonly`, `ref-callbacks`, `registry-order`, `reporting`, `runs`, `schema-messages`, `schema-operations`, `schema-types`, `scopes`, `screens`, `scripts`, `scripts-hook`, `service-shape`, `shapes`, `silenced`, `sort-imports`, `span-keys`, `squash`, `swallow`, `switch`, `tags`, `test-asserts`, `test-bodies`, `throw`, `tracked-ignored`, `try`, `type-imports`, `typed-lint`, `unchecked`, `unions`, `unrun-examples`, `waits`, `words`, `workflow-fingerprints` |
| `leftovers` | `list`, `stacks`, `worktrees`, `runs`, `folders` |
| `lint` | `fix`, `sweep` |
| `map` | `capture`, `cleanup`, `clip`, `components`, `introspect`, `operations`, `query`, `record`, `routes`, `scrub`, `shapes`, `stack`, `state`, `test`, `validate` |
| `mutants` | `patches` |
| `ontology` | `write`, `reason`, `definitions`, `browser-index` |
| `orchestrator` | `who`, `claim`, `renew`, `release`, `handover`, `register`, `route`, `sweep`, `tell`, `timer` |
| `patches` | `build`, `carry`, `check`, `installed`, `prove` |
| `pr` | `open`, `body`, `footer`, `publish-draft`, `ready`, `merge`, `opener-claims` |
| `purge` | Direct command. |
| `push` | Direct command. |
| `quality` | `ceilings`, `strict` |
| `quickbooks-online` | `generate`, `check-coverage`, `check-drift` |
| `release` | `cut`, `verify`, `verify-head` |
| `schema-idioms` | `index`, `lookup`, `hint` |
| `scratch` | `check`, `drop`, `graduate`, `lint`, `list`, `new`, `serve`, `test` |
| `scripts` | `rewrite` |
| `secrets` | `capture-page`, `generate-password`, `import-qr`, `mint-github`, `mint-cloudflare`, `paste` |
| `vendor` | `check`, `sync`, `alchemy` |
| `version-sync` | Direct command. |

### Registered Inventory app commands

`bun run beep app help-tree` emitted 67 entries including the root and intermediate groups. This snapshot lists the full paths relative to `beep app`. The [root command](../../../apps/inventory/cli/src/Root.command.ts) also mounts the `help-tree` exporter itself.

| Group | Paths |
| --- | --- |
| `api` | `api`, `api document` |
| `auth` | `auth`, `auth schema`, `auth store`, `auth store copy`, `auth store readback`, `auth trial`, `auth trial-accounts`, `auth trial-agent`, `auth trial-available`, `auth trial-challenge`, `auth trial-device`, `auth trial-directory`, `auth trial-email-code`, `auth trial-groups`, `auth trial-inbox`, `auth trial-keys`, `auth trial-mcp`, `auth trial-operators`, `auth trial-organization`, `auth trial-outputs`, `auth trial-passkey`, `auth trial-providers`, `auth trial-reference`, `auth trial-removed`, `auth trial-social`, `auth trial-sso`, `auth trial-tokens` |
| `build` | `build`, `build identity`, `build preview`, `build report`, `build startup` |
| `db` | `db`, `db migrate`, `db reset`, `db accounts`, `db make-migrations`, `db studio`, `db violations` |
| `dev` | `dev`, `dev https`, `dev local`, `dev stack` |
| `help-tree` | `help-tree` |
| `i18n` | `i18n`, `i18n fill` |
| `journey` | `journey`, `journey api-reference`, `journey browser-handoff`, `journey browser-accounts`, `journey grid-keys`, `journey two-reviewers`, `journey item-editor`, `journey username`, `journey import-sample`, `journey take-back` |
| `lighthouse` | `lighthouse` |
| `parity` | `parity`, `parity record`, `parity record csv`, `parity record xlsx` |
| `quickbooks-sandbox` | `quickbooks-sandbox` |
| `telemetry` | `telemetry`, `telemetry up`, `telemetry down` |

## MCP

| Server and consumers | Transport and current version | Advertised or served contract |
| --- | --- | --- |
| Inventory's read-only items server | `POST /mcp`, JSON-RPC `2.0`; `initialize` returns protocol `2025-06-18` with tools capability. The response currently has no independent server release version. | `initialize`, `tools/list`, `tools/call` and the `list_items` tool. Preserve the tool ID, empty input shape and returned content envelope, JSON-RPC/HTTP errors and org-scoped OAuth behavior. The OAuth issuer, protected-resource metadata, grant and registration behavior feed the client setup. [Handler and tool](../../../packages/access/host/src/McpItems.http.ts), [registration contract](../../../packages/access/host/src/McpRegistration.config.ts). |
| Agent briefings / Witness | Stdio `agent-briefings`, server version `0.0.0`, supports MCP revisions `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`. Launched directly or through the `beep agents mcp` path in repo configuration. | `witness_sql` (`WitnessSqlRequest`, `WitnessSqlResult`), `get_briefing` (`BriefingSubject`, `Briefing`), both with `WitnessSqlRefused`. Published SQL table/column names and the 200-row bound matter to repeat callers. [Tool definitions](../../../packages/agent-briefings/host/src/Witness.mcp.ts), [client registration](../../../.mcp.json). |

The repository's other MCP client registrations point to tools owned by dependencies or providers (Better Auth, Fallow, Firecrawl, Grafana, Playwright and Traits in the root configuration). Their negotiated client-facing versions belong to those servers. Inventory's Better Auth plugin handles OAuth and MCP-related setup routes under the Access configuration. Track those as part of the Inventory auth/discovery contract.

## Wire and schema exports

All three first-party `packages/*/contract` workspaces are private at `0.0.0`. Their manifests expose public subpath families and close `internal/*`. Some of the exported modules carry TypeScript caller shapes, some carry the encoded request/result or durable data, and some provide catalogs, rules or ports. Freeze by consumer-facing boundary and encoded representation where a payload crosses it.

| Package and tracked source files | Public exports and data surfaces | Consumers to compare |
| --- | --- | --- |
| [Catalog contract](../../../packages/catalog/contract/package.json), 119 files | `Catalog.contract` covers imports, items and assistant HTTP groups. `Staging` holds upload headers, chunks, staged rows and problems. `Import` holds review decisions, import status/results, row outcomes, failures, retained decisions and events. `Item` holds item reads, identifiers, filters, sort, counts, stored shape and edits. `Assistant`, `Answer` and `Suggestion` hold view commands, suggestions, AI troubles and refusals. Shared `values` supply IDs, categories and encoded scalars. Public suffixes are catalog, contract, id, payload, read, rejection, rules and value. | Browser/client and HTTP handlers, Model operations and stored import records that outlive a rollout. |
| [Access contract](../../../packages/access/contract/package.json), 26 files | `Access.contract` holds identity, people, activity and acting-member headers. `People` covers roles, team/group and member payloads, reads and rejections. `Session` covers session state, membership, organization choice, account offers, sign-in features and refusal codes. `Activity/AuditTrail.read` holds audit results and shared `values` include account email. Public suffixes are catalog, contract, payload, read, rejection and value. | Browser/access client and site Worker, with downstream model auth and errors. |
| [Usage contract](../../../packages/usage/contract/package.json), 5 files | `Allowance/ModelCall.payload`, `ModelAllowance.port`, `AllowanceAnswer.value` and `ModelCallPurpose.value` describe calls, answers and the service port. Public suffixes are payload, port and value. | Catalog-to-usage calls and clients of the allowance port. Preserve the TypeScript port as well as payload encodings wherever separately shipped. |

Also inventory shared codecs from [kernel](../../../packages/kernel/package.json), [agent-record-model](../../../packages/foundation/modeling/agent-record-model/package.json), and `Domain.Api` schemas reachable from the Model API below. This includes Witness briefing and SQL types and record Worker envelopes. A codec's location does not determine whether it needs compatibility. For example, a kernel organization/member identity encoded in a request participates in every API that includes it. Existing schema, exports, boundary and test checks validate the candidate tree. A type check on rebuilt callers gives no proof that a previously shipped caller or persisted payload still works.

## HTTP and Model APIs

### Inventory v1 REST

[Api.contract.ts](../../../apps/inventory/src/api/v1/Api.contract.ts) composes seven groups under `/api/v1`. It emits OpenAPI `info.version: 1.1.0` through `beep app api document` and `/api/v1/openapi.json`; the live reference is `/api/v1/docs`. The inventory below comes from the generated document. Paths in the table are relative to `/api/v1`.

| Group | Operations |
| --- | --- |
| `activity` | `GET /activity` |
| `assistant` | `POST /assistant/view` |
| `identity` | `GET /identity/session`, `PUT /identity/language`, `GET /identity/members`, `GET /identity/me` |
| `imports` | `GET /imports/open`, `GET /imports/past`, `GET /imports/confirmed`, `GET /imports/changes`, `POST /imports/uploads`, `PUT /imports/uploads/{id}/chunks`, `POST /imports/uploads/{id}/finish`, `DELETE /imports/uploads/{id}`, `DELETE /imports/{id}`, `GET /imports/{id}`, `POST /imports/{id}/not-imported`, `POST /imports/{id}/review-download`, `GET /imports/{id}/table`, `POST /imports/{id}/suggest`, `POST /imports/{id}/commit`, `POST /imports/{id}/take-back`, `POST /imports/{id}/reopen` |
| `items` | `GET /items`, `GET /items/page`, `GET /items/facets`, `PUT /items/{id}` |
| `people` | `GET /people`, `POST /people`, `POST /people/{memberId}/role`, `DELETE /people/{memberId}`, `GET /people/teams`, `POST /people/teams`, `DELETE /people/teams/{teamId}`, `POST /people/teams/{teamId}`, `POST /people/teams/{teamId}/members`, `DELETE /people/teams/{teamId}/members/{memberId}`, `GET /people/roles`, `POST /people/roles`, `GET /people/roles/grants`, `POST /people/roles/grants`, `DELETE /people/roles/grants/{memberId}` |
| `system` | `GET /system/status`, `POST /system/ai-check` |

### Other HTTP and RPC entry points

| Surface | Current address and contract |
| --- | --- |
| Better Auth | `/api/auth/*`, with a separate [auth reference](../../../packages/access/host/src/AuthReference.config.ts). The [sign-in router](../../../packages/access/host/src/SignIn.route.ts) and [auth composition](../../../packages/access/host/src/AuthComposition.config.ts) determine served routes, cookies, callbacks and closed paths. Include sign-in/session, account lifecycle and recovery, organization/member/team/role operations, enabled provider/plugin routes, OIDC/OAuth discovery, tokens and JWKS where enabled. Explicit trial-only exposures are listed in the [trial router](../../../packages/access/host/src/TrialSignIn.route.ts). The installed Better Auth version is a dependency pin. |
| Inventory MCP, Agent Auth and API keys | POST `/mcp` and GET metadata at `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp` in the [MCP route](../../../packages/access/host/src/McpItems.http.ts). GET `/.well-known/agent-configuration` in [AgentConfiguration.http.ts](../../../packages/access/host/src/AgentConfiguration.http.ts). GET `/api/keys/organizations/:organizationId/items` in [KeyItems.http.ts](../../../packages/access/host/src/KeyItems.http.ts). Caller-facing security metadata, scopes, statuses and refusal shapes belong to these contracts alongside payload schemas. |
| Browser telemetry | GET `/api/otlp/status` and POST `/api/otlp/v1/{traces,logs,metrics}` when configured. OTLP carries its own version on the signal paths. [OTLP contract](../../../apps/inventory/src/api/Otlp.contract.ts). |
| Browser Model proxy | `/api/model/:model/member` and `/api/model/:model/member/:member` address catalog or usage with the selected member context. The public proxy forwards Alchemy RPC and its encoded requests, responses, rejections and streams to the private Model Worker. [Proxy route](../../../apps/inventory/src/server/Model.route.ts), [proxy contract](../../../apps/inventory/src/api/Model.contract.ts). |
| Model Worker service binding | `/catalog/member`, `/catalog/server`, `/usage/member`, `/usage/server`, `/username/server`. It has no deployed public hostname. Current routing uses model and audience plus an optional trailing slash for RPC. Check skew between older browser/site callers and the Worker during deployment and rollback. [Worker route](../../../apps/model/src/Model.route.ts), [address schema](../../../apps/model/src/HostedModel.schema.ts). |
| Agent record Worker | Independently consumed by local agents and the briefing host. One unprefixed [IngestApi](../../../packages/foundation/modeling/agent-record-model/src/IngestApi.ts) composes the groups listed below. Each has its own operation IDs, auth and wire types. The compiled [ingest handler](../../../packages/drivers/agent-record-ingest/src/internal/worker.ts) mounts that contract. |

| Agent record group | Operations |
| --- | --- |
| [Ingest](../../../packages/foundation/modeling/agent-record-model/src/IngestApi.ts) | `POST /writers`, `DELETE /writers/:digest`, `PUT /runs/:run`, `DELETE /runs/:run` |
| [Rebuild](../../../packages/foundation/modeling/agent-record-model/src/RebuildApi.ts) | `GET /outcomes/checkpoint`, `PUT /outcomes/merge`, `GET /rebuild/evidence`, `GET /rebuild/object`, `GET /rebuild/current`, `PUT /rebuild/briefing`, `PUT /rebuild/partition`, `PUT /rebuild/current` |
| [Erase](../../../packages/foundation/modeling/agent-record-model/src/EraseApi.ts) | `GET /erase`, `POST /erase`, `POST /erase/:operation/apply`, `POST /erase/:operation/finish` |
| [Witness read](../../../packages/foundation/modeling/agent-record-model/src/WitnessReadApi.ts) | `POST /witness/readers`, `DELETE /witness/readers/:digest`, `GET /witness/current`, `GET /witness/briefing`, `GET /witness/partitions`, `GET /witness/partition` |
| [Loop](../../../packages/foundation/modeling/agent-record-model/src/LoopApi.ts) | `PUT /loop/candidate`, `GET /loop/candidates`, `GET /loop/candidate` |

| Model API and audience | Registered operation surface |
| --- | --- |
| [CatalogMemberApi](../../../packages/catalog/domain/src/CatalogMember.api.ts) | Commands `MatchColumn`, `ReopenImport`, `DecideRow`, `UndoRowStep`, `DecideGroup`, `UndoGroup`; view `ImportStatus`; stream `ImportActs`; queries `ImportReview`, `MySteps`, `MyStepUnder`, `ImportResultCounts`, `ImportOutcomes`, `TakeBackPreview`. |
| [CatalogServerApi](../../../packages/catalog/domain/src/CatalogServer.api.ts) | Commands `StageImport`, `ConfirmImport`, `MarkItemsWritten`, `TakeBackImport`, `MarkItemsTakenBack`, `RemoveImport`, `RecordSuggestion`. |
| [UsageMemberApi](../../../packages/usage/domain/src/UsageMember.api.ts) / [UsageServerApi](../../../packages/usage/domain/src/Usage.api.ts) | Member view `AllowanceToday`; server command `TakeCall`. |
| [UsernameServerApi](../../../packages/access/domain/src/Username/UsernameServer.api.ts) | Commands `ClaimUsername`, `ReplaceUsername`; queries `CurrentUsername`, `UsernameOwner`. |
| [CatalogApi](../../../packages/catalog/domain/src/Catalog.api.ts) | Full Catalog Model API used for its search and verification. The hosted Worker selects the narrower member and server APIs above. Internal domain service callers still depend on its operation and schema names. |

## Decisions for Benjamin

### 1. What does each version select?

**Recommended: release identity plus per-surface compatibility.** The release version identifies the shipped app and its inventory CLI build. Give declared machine interfaces explicit compatibility identities: a CLI command/output contract revision, MCP server/tool contract revision alongside protocol negotiation, durable format revision with reader support, and a major HTTP route or Model RPC contract revision when parallel versions are needed. Existing HTTP v1 paths remain usable within their support window. A private type used only by co-built consumers can use its repository revision and compile checks until it crosses an independent rollout or storage boundary.

**Alternative: one coordinated app version.** Stamp all surfaces with the release version and upgrade all consumers together. Simpler to publish, with a larger coordination cost for an old browser, enrolled agent, third-party MCP client or persisted record.

### 2. When does a change break a consumer?

**Recommended: use caller direction and deployment skew.** New code reading old input must accept input the old contract allowed. Old code reading new output must be able to decode and interpret it. Removing a CLI flag, changing a JSON field or success exit code, renaming an MCP tool, making an HTTP request field required, or emitting a new Model rejection tag to an old closed union can all break a caller. Adding an optional output property is compatible only where old parsers accept unknown fields. Test changed defaults, pagination and auth outcomes with consumer fixtures. Read historical durable records after upgrade and, where rollback is supported, read newly written records with the supported rollback reader.

**Alternative: freeze the whole generated shape within a version.** Reject any checked shape change and require a new revision even for additions. Detection is simpler, with more parallel versions and fewer compatible extensions.

### 3. Which check refuses a breaking change?

**Recommended: a required CI comparison against explicit supported baselines.** In PR and merge-queue CI, generate the candidate inventory and compare it with approved releases or protocol baselines. A baseline update in the same PR must still compare against every supported old artifact. Fail closed if a required baseline or generator is missing. Report the surface, operation, direction and failing old example. The migration path adds an independently addressable contract or a compatibility adapter and demonstrates it with the old caller. Retirement needs a recorded support decision and corresponding baseline change.

| Surface | Candidate check | First failing fixture |
| --- | --- | --- |
| CLI | Compare normalized command paths, aliases, types, requiredness and defaults from Effect CLI. Run previous scripted invocations and validate documented JSON results and exit statuses. | Remove an accepted option or rename a JSON result key. |
| MCP | Compare initialization, advertised tool IDs and input/result schemas through protocol fixtures. Run old calls over their actual HTTP or stdio transport. | Remove `list_items` or change the shape of a `get_briefing` reply. |
| Wire schema | Compare reachable encoded shapes by input/output direction and decode earlier payloads and snapshots. A compatibility fixture covers refinements, transformations and unknown-field behavior that structural diff misses. | Add a required historical-record field without a default or migration. |
| HTTP | Compare generated OpenAPI methods, paths, operation IDs, auth, statuses and schemas. Use local request fixtures for separately mounted routes and conditions outside OpenAPI. | Tighten an items query or remove a successful response status. |
| Model RPC | Generate the offered operations by audience and run previous encoded command/query/stream clients against candidate handlers. Include serialized rejection tags. | Rename `ImportActs` or add a reply variant rejected by an old closed union. |

**Alternative: begin with snapshots plus release review.** Snapshots identify drift quickly but reviewers decide whether it is breaking. A same-PR refresh alone would not refuse a breaking change.

### 4. Which consumer supplies the first baseline?

**Recommended: protect one live independent caller first.** Start with Inventory v1's items read and its adjacent `list_items` MCP read. Both already have concrete contract sources. Keep the oldest supported v1 example plus the immediately previous deployed contract in the first comparison. Pin representative requests, replies and refusals and prove a compatible addition passes and a deliberately breaking change fails. A caller’s oldest supported version and any end date need an explicit decision before removing its baseline. Then reuse the direction rules on Witness and Model RPC.

**Alternative: start with internal automation.** Use the existing Inventory `help-tree` and `api document` JSON consumers to prove the extraction and gate before adding live remote interfaces. This is cheaper to exercise locally and leaves the remote caller coverage for the next slice.

The command inventory and Inventory OpenAPI were read from local commands. The other routes, MCP servers and schemas were inventoried from source and checked against their mounts. Live protocol handshakes, deployed routes and compatibility comparisons remain research for the proposed gate.
