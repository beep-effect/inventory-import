---
type: Research
title: App schema ownership audit
description: Inventory of schema operations and starting values in tracked app TypeScript, with candidate owners, syntax patterns and controls.
---

# App schema ownership audit

The source snapshot is `96a00c8d07f6e34cf888e242d1fe7c52ee5bd376`. The audit covers 343 tracked files under
`apps/`, of which 325 are TypeScript and 18 are TSX. The counts include CLI sources, declarations, configuration,
tests, fixtures and test support. The candidate dispositions are provisional pending the goal's decisions.

| App | Source and configuration | Test, fixture and support | Derived operations in source | Derived operations in tests |
| --- | ---: | ---: | ---: | ---: |
| Inventory, including the CLI | 149 | 130 | 74 | 147 |
| Model | 19 | 33 | 8 | 24 |
| Taxonomy | 11 | 1 | 3 | 0 |
| Total | 179 | 164 | 85 | 171 |

Each derived operation is counted at its factory call, even when several callers reuse it. These are observations,
including controls and same-file uses. The counts do not measure distinct schemas or required migrations.

| Effect factory family | Source | Test | Spellings present |
| --- | ---: | ---: | --- |
| Effect decode | 16 | 58 | `decodeEffect`, `decodeUnknownEffect` |
| Effect encode | 9 | 44 | `encodeEffect` |
| Option decode | 28 | 4 | `decodeOption`, `decodeUnknownOption` |
| Option encode | 0 | 2 | `encodeOption` |
| Result decode | 0 | 4 | `decodeResult` |
| Result encode | 0 | 2 | `encodeResult`, `encodeUnknownResult` |
| Exit decode | 0 | 1 | `decodeExit` |
| Guard | 31 | 41 | `is` |
| Equivalence | 1 | 0 | `toEquivalence` |
| Generation | 0 | 15 | `Arbitrary.schema` |

The scan includes both typed and unknown variants of all six codec modes. Promise and Sync in either direction,
`encodeUnknownEffect`, `encodeUnknownOption`, `decodeUnknownResult`, `decodeUnknownExit`, both Exit
encoders, `S.asserts` and `S.toFormatter` had zero factory calls. Generation is adjacent evidence from tests.
The 256 observations break down into 176 immediately applied factory calls, 29 variable initializers and 51
other expressions, including callbacks. The schema operand was a named import in 107 calls, a top-level local
variable in 53, a member expression in 22, a class or other scoped identifier in 23, and a call expression in
51. Member expression counts include built-in Effect schemas as well as this repository's schema members.
The factory calls found in apps have no explicit factory-level parse-options argument.

The separate dispatch scan saw 32 `.match`, six `.matchOrElse` and four `.isAnyOf` calls outside imported Effect
namespaces. The property scan saw 33 `.guards.Case` and 39 `.is.Case` reads. It also found five explicit type
predicates and 39 strict comparisons between a discriminator property and a string literal. These are broad
syntax counts. Their receivers include local enums and third-party data. Existing owner-derived dispatch with
a caller-specific case map is common.

## Reproducing the census

Run the inventory from the audited checkout. The following queries give the file set and the operation and preset
review queues. Text search also finds examples in comments, so use the syntax tree for the numbers above.

```sh
git ls-files 'apps/**/*.ts' 'apps/**/*.tsx'
git grep -nE '(decode|encode)(Unknown)?(Effect|Option|Result|Exit|Promise|Sync)|[.]asserts\(|[.]toEquivalence\(|[.]toFormatter\(|Arbitrary[.]schema\(|S[.]is\(' -- 'apps/**/*.ts' 'apps/**/*.tsx'
git grep -nE '[.](match(OrElse)?|isAnyOf|\$is|\$match)\(|[.](is|guards)[.]|\b(is|has|same)[A-Z]|(Equivalence|Equal|Eq|Order|Match)[.]' -- 'apps/**/*.ts' 'apps/**/*.tsx'
git grep -nE '(initial|empty|blank|default|preset|restored|proposing|nothing)|satisfies |[.]make(Option)?\(' -- 'apps/**/*.ts' 'apps/**/*.tsx'
```

For the syntax counts, parse each tracked file as a TypeScript source file with the parser bundled by
`@ts-morph/common`. Walk each node once. Resolve namespace or named imports from `effect/Schema`,
`effect/SchemaParser` and `effect/Arbitrary`, following simple top-level alias initializers, and count
`CallExpression` nodes whose callee resolves to a factory above. Include the `asserts`/generation/formatter names.
Count a factory as immediately applied when the parent call's callee is the factory call. Otherwise count it as
bound when directly in a variable initializer, or other for the remainder. Classify the first argument as a
named import, top-level variable, other identifier, property access or call expression. For the separate scan,
count candidate dispatch calls outside namespace imports from `effect/*` and `node:*`, member accesses named
`is` or `guards` that are the receiver of a following property access, and `TypePredicateNode` nodes. Count a
strict equality/inequality when either side is a property access ending in `_tag`, `kind`, `type`, `status`,
`state`, `mode`, `variant`, `step` or `outcome` and the opposite side is a string literal. Paths with a
`test/` or `fixtures/` segment go in the test column.

The syntax pass resolves factory aliases, then the ownership review follows the schema operand through local
declarations, package exports and member accesses. Cross-package semantic resolution matters for enforcement.
For example, `JobStatus` names a field of `JobReview`, while `ExpiryCandidates` names a local array codec.
A symbol search for `JobStatus` alone cannot tell those apart. Comparisons and preset searches are review
queues because structural types, imported aliases, test assertions and app policy use the same syntax.

## Codec and guard candidates

| Form | App evidence | Candidate owner and migration constraint |
| --- | --- | --- |
| Immediate application with an imported schema | [Model.route.ts:48](../../apps/model/src/Model.route.ts#L48) applies `S.decodeOption(ModelAddress)` to a pathname. [AppSidebar.component.tsx:150](../../apps/inventory/src/web/Shell/AppSidebar.component.tsx#L150) derives initials from a name. | `ModelAddress` in [HostedModel.schema.ts](../../apps/model/src/HostedModel.schema.ts#L141) and `Initials` in [Initials.value.ts](../../apps/inventory/src/web/Shell/values/Initials.value.ts#L25). Preserve normalization and Option refusal. `Initials` is a codec name. |
| Same factory passed as a callback and applied directly | [Model.route.ts:100](../../apps/inventory/src/server/Model.route.ts#L100) and line 101 use `MemberId` both ways. [Model.route.ts:121](../../apps/inventory/src/server/Model.route.ts#L121) and [Observability.layer.ts:58](../../apps/inventory/src/server/Observability.layer.ts#L58) pass the `HostedModel` decoder to an Option combinator. | `MemberId` in [Ids.id.ts](../../packages/kernel/src/Ids.id.ts#L61), `HostedModel` in [HostedModel.schema.ts](../../apps/model/src/HostedModel.schema.ts#L30). Keep the conflicting address check, HTTP result and telemetry fallback at their callers. |
| Stored derived function with a transformed operand | [JobsReview.atoms.ts:77](../../apps/inventory/src/web/Gallery/JobsReview.atoms.ts#L77) uses `readJobQuestion = S.decodeUnknownOption(S.toType(JobQuestion))`. | `JobQuestion` in [JobQuestion.value.ts](../../apps/inventory/src/web/Gallery/values/JobQuestion.value.ts#L22) owns its decoded-side validation or projection. Preserve that projection. Applying the original wire decoder to an already decoded review row can change what it accepts. |
| Co-located helper wrapping local schema | [GridKeys.rules.ts:151](../../apps/inventory/cli/src/commands/Journey/GridKeys.rules.ts#L151) wraps `NamedKey`. [Security.rules.ts:188](../../apps/inventory/src/server/Security.rules.ts#L188) wraps `SafeRedirectPath`. [ReachableSources.service.ts:174](../../apps/inventory/src/build/ReachableSources.service.ts#L174) binds the `PatternKey` decoder. | Each schema already sits in the helper's file. An owner member would change discovery, with no schema move needed. Preserve the public wrappers' only-used modes and check their callers. |
| Same guard repeated in several consumers | [JobsReview.component.tsx:93](../../apps/inventory/src/web/Gallery/JobsReview.component.tsx#L93) and line 111 call whole-set guards on `JobView` and `JobFilter`. [ActivityPage.screen.tsx:58](../../apps/inventory/src/web/Activity/ActivityPage.screen.tsx#L58) passes the `ActivityView` guard as a callback. [SignedIn.component.tsx:116](../../apps/inventory/src/web/Shell/SignedIn.component.tsx#L116) and [Workspace.component.tsx:166](../../apps/inventory/src/web/Shell/Workspace.component.tsx#L166) validate `ChunkNotLoaded`. | The named literal kits already expose `.is.Case`, and the named error lives in [Chunk.browser.ts](../../packages/client/src/Chunk.browser.ts#L22). A whole-set predicate needs a name and type compatible with existing case guards. Keep the input event handling and recovery policy in the caller. |
| Imported guards and repeated typed decoder | [Failures.layer.ts:76](../../apps/inventory/src/web/Telemetry/Failures.layer.ts#L76) binds `LogKey` and `SpanValue` guards, then line 104 uses `TraceId`. Other consumers use the `TraceId` decoder in [Failures.browser.ts:54](../../apps/inventory/src/web/Telemetry/Failures.browser.ts#L54) and [Telemetry.layer.ts:280](../../apps/inventory/src/server/Telemetry.layer.ts#L280). | [Keys.vocab.ts](../../packages/foundation/primitive/observability/src/Keys.vocab.ts#L133) and [Ids.id.ts](../../packages/kernel/src/Ids.id.ts#L175). Filtering exportable log fields and extracting a current span remain telemetry policy. |
| Repeated encode across sources and tests | [Models.service.ts:546](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/apps/inventory/src/server/Models.service.ts#L546), [session.test.ts:1236](../../apps/inventory/test/web/Shell/session.test.ts#L1236) and [support/scim/review.ts:37](../../apps/inventory/test/server/support/scim/review.ts#L37) derive `encodeEffect(ColumnsText)`. [stack/Stack.slow.test.ts:488](../../apps/inventory/test/stack/Stack.slow.test.ts#L488) encodes a stored decision with `FlagsText`. | [FieldColumns.value.ts](../../packages/catalog/domain/src/Import/values/FieldColumns.value.ts#L178) and [FlagsText.value.ts](../../packages/catalog/domain/src/values/FlagsText.value.ts#L23) own their wire codecs. Keep seed inputs and error routing at the respective callers. |
| Aliased field codec vs named composition | [ConfirmPlanSweep.host.ts:33](../../apps/model/src/ConfirmPlanSweep.host.ts#L33) aliases `ConfirmPlanExpiryPage.fields.before` and names `S.Array(ExpiringConfirmPlan)`. Lines 98, 103, 118 and 126 pass the respective codecs to `Effect.flatMap`. | The journaled cutoff and journaled candidate array are separate wire subjects. A canonical cutoff vocabulary or array codec needs its exact owner agreed. Preserve replay of recorded step values and existing handling for an unreadable result. |
| Repeated inline wire projection in tests | [DraftStore.slow.test.ts:287](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/apps/inventory/test/server/DraftStore.slow.test.ts#L287), lines 395 and 460 all encode `StagedRow.pipe(S.Array, S.fromJsonString)`. [sessionStoredKeys.test.ts:295](../../apps/inventory/test/web/Shell/sessionStoredKeys.test.ts#L295) wraps `StoredReviewQueue` in JSON. [Auth.slow.test.ts:583](../../apps/inventory/test/server/Auth.slow.test.ts#L583) uses `S.toCodecJson(NotSignedIn)`. | Follow the actual stored and HTTP codec owners. A repeated array serialization is a candidate for a named wire codec. Verify that a test's independent reproduction of the wire remains independent when that is the behavior it proves. JSON text, JSON-compatible value and original schema modes have distinct contracts. |
| Field alias with Option codecs | `AiCheck.test.ts:66` (removed with `POST /system/ai-check` on 2026-12-15) aliases `AiCheck.fields.millis` then uses Effect encode, Option encode and Option decode. Both Option encode calls in the census are here. | `AiCheck` defined the field. The test checks the field codec's rounding and rejection independently of the handler. |
| Result and Exit test surfaces | [People.slow.test.ts:95](../../apps/inventory/test/server/People.slow.test.ts#L95) and [support/page.ts:279](../../apps/inventory/test/web/support/page.ts#L279) decode `AccountEmail` with Result. [Settings.property.test.ts:32](../../apps/inventory/test/server/Settings.property.test.ts#L32) checks an `OptionalUrl` error with Exit. | [AccountEmail.value.ts](../../packages/access/contract/src/values/AccountEmail.value.ts#L18) and [Settings.schema.ts](../../apps/inventory/src/api/Settings.schema.ts#L18). Keep the expected failure-channel checks and library API proof deliberate. |

## Single-subject behavior, matchers and starting values

- [Document.rules.ts:124](../../apps/inventory/src/api/v1/Document.rules.ts#L124) defines a recursive JSON
  schema with `sameJson = S.toEquivalence(DocumentPart)` and `isDocumentPart = S.is(DocumentPart)` at
  lines 133–134. Co-locate both operations under that local schema if the rule includes private owners.
  `sameShape` breaks out to strict equality for values outside that JSON domain. The implementation
  rewrites document objects in place and requires comparison to see those changes, so replacing the plain
  structural equivalence with a cached `Equal.equals` could change behavior.
- [Graph.rules.ts:18](../../apps/taxonomy/src/Graph.rules.ts#L18) selects three `RelationKind` members,
  then lines 20 and 27 bind a whole-subset guard and lift it into a handwritten type guard on `Relation`.
  [Taxonomy.schema.ts:59](../../packages/foundation/modeling/vocabulary/src/Taxonomy.schema.ts#L59) already
  provides schema-derived `Relation` dispatch. Consider `Relation.isAnyOf` if semantic scope and narrowing
  match. Keep the graph-specific subset local when the relationship kinds mean something different outside
  the explorer. `isHierarchy` at line 74 is a type guard over the UI's local `Edge`, a different owner.
- [Suggestions.test.ts:120](../../apps/inventory/test/server/Suggestions.test.ts#L120) hand-branches on
  the returned `Suggestion.kind`. Line 268 compares `SuggestionBy.kind`. Both named unions support
  schema-derived guards in [Suggestion.value.ts](../../packages/catalog/contract/src/Suggestion/values/Suggestion.value.ts#L91)
  and [SuggestionBy.value.ts](../../packages/catalog/contract/src/Suggestion/values/SuggestionBy.value.ts#L49).
  Review filtering and narrowing occurrences independently of assertions that inspect a stored or returned
  discriminator as data. [ImportBatchStore.slow.test.ts:271](../../apps/inventory/test/server/ImportBatchStore.slow.test.ts#L271)
  filters [`BatchOutcome`](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/packages/catalog/domain/src/Draft/values/BatchOutcome.value.ts#L31) by its
  [`OutcomeKind`](../../packages/catalog/contract/src/Import/values/OutcomeKind.value.ts) field.
- [JobsReview.rules.ts:16](../../apps/inventory/src/web/Gallery/JobsReview.rules.ts#L16) aliases
  `JobReview.fields.status`, then stores two data-last matchers. `statusLabel` reads this page's words and
  `statusTone` chooses its pill presentation. [ReviewGallery.data.ts:25](../../apps/inventory/src/web/Gallery/ReviewGallery.data.ts#L25)
  maps `GalleryState` to example labels. [Explorer.rules.ts:18](../../apps/taxonomy/src/Explorer.rules.ts#L18)
  maps `TermKind` to display words. These show why the law must distinguish deriving a schema's operation
  from providing case callbacks with presentation policy.
- [Explorer.rules.ts:28](../../apps/taxonomy/src/Explorer.rules.ts#L28) derives `TermOrder.byLabel` with a
  stable identifier tie-breaker. The pure single-subject operation is an ownership candidate if that order is
  canonical. The adjacent multi-term search, exact-match precedence and graph geometry apply explorer-specific
  policy. [HostedModel.schema.ts:104](../../apps/model/src/HostedModel.schema.ts#L104) already co-locates two
  reusable URL renderers for `HostedModel` and `ApiSegment`. They are candidates if co-located helpers must
  become owner members. The canonical member route and legacy suffix handled by the caller must keep working.
  [Shell.atoms.ts:82](../../apps/inventory/src/web/Shell/Shell.atoms.ts#L82), lines 102 and 104 use
  `Eq.equals` on session email projections. Compare the actual Option-of-email semantics before adding any
  account member. The timing of the comparison prevents a delayed sign-out from acting on the wrong session.
- [JobsReview.atoms.ts:26](../../apps/inventory/src/web/Gallery/JobsReview.atoms.ts#L26) and line 32 seed
  `Atom.make<JobView>("Jobs")` and `Atom.make<JobFilter>("Waiting")`. These are literal-member uses and
  possible named opening presets for their app-local owners. A distinct preset earns its name only if the
  opening state is canonical independently of the widget. Line 40's `restored({})` reads the empty
  `ReviewState` through an existing initializer. [ReviewGallery.atoms.ts:159](../../apps/inventory/src/web/Gallery/ReviewGallery.atoms.ts#L159)
  uses provided rows to produce starting decisions. Retain per-input construction and undo state freshness.
- [GallerySelection.value.ts:26](../../apps/inventory/src/web/Gallery/values/GallerySelection.value.ts#L26)
  already owns the gallery's default. The browser omits the state on an absent or unrecognized URL token so the
  constructor applies its default. [MonthCheck.value.ts:25](../../apps/inventory/src/web/Gallery/values/MonthCheck.value.ts#L25)
  already owns the empty-cell defaults. [ReviewGallery.rules.ts:52](../../apps/inventory/src/web/Gallery/ReviewGallery.rules.ts#L52)
  separately turns a negative count into a review problem and includes the original spelling in the reason.
  Only the pure comparison belongs to the month comparison value if that behavior is promoted.
  [TraceSampling.config.ts:19](../../apps/model/src/TraceSampling.config.ts#L19)
  shares one rate between empty-string decoding and missing configuration in the same module. Those are two
  input paths that must retain the same rate. [Models.test.ts:144](../../apps/model/test/Models.test.ts#L144)
  constructs a local fixture's starting count from its field default through `TrialCount.make({})`.
  [Retention.data.ts:15](../../apps/model/src/Retention.data.ts#L15) instead supplies a deployment's retention
  policy constrained by an external type. [Tree.component.ts:124](../../apps/taxonomy/src/Tree.component.ts#L124)
  starts a particular widget with the Classes tree expanded.

## Enforcement controls

| Observed syntax | Why it needs different treatment |
| --- | --- |
| [support/app.ts:723](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/apps/inventory/test/server/support/app.ts#L723) decodes `S.toEncoded(schema)`. | A generic reader accepts the schema as a parameter and deliberately returns its wire representation. There is no fixed owner at that call. |
| [ItemEditor.command.ts:80](../../apps/inventory/cli/src/commands/Journey/ItemEditor.command.ts#L80) encodes `HttpApiError.BadRequestProblem`. [SignInCodeDelivery.layer.ts:105](../../apps/inventory/src/server/SignInCodeDelivery.layer.ts#L105) derives `S.is(S.NonEmptyString)`. | These are Effect-owned codecs. The app can use them directly. A separately named local subject would need a domain reason. |
| [support/app.ts:604](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/apps/inventory/test/server/support/app.ts#L604) binds generic `S.fromJsonString(S.Unknown)` in both directions. [Lighthouse.rules.ts:92](../../apps/inventory/cli/src/commands/Lighthouse/Lighthouse.rules.ts#L92) decodes an inline projection of a provider's report. | The former is generic serialization. The latter is a specific boundary shape with no existing named owner. Automatic migration would invent a type and ownership decision. |
| [AuthTrial.command.ts:216](../../apps/inventory/cli/src/commands/Auth/AuthTrial.command.ts#L216) checks a Cloudflare binding discriminator. [TrialWidget.rules.ts:60](../../apps/inventory/cli/src/commands/Auth/TrialWidget.rules.ts#L60) checks the provider's widget mode. | String tags are externally owned. Raw boundary verification can be intentional. The shape and spelling alone are insufficient. |
| [Model.layer.ts:53](../../apps/inventory/src/server/Model.layer.ts#L53) maps a driver's `ModelStatus` to a distinct HTTP `AiStatus` with endpoint wording. [JobsReview.component.tsx:124](../../apps/inventory/src/web/Gallery/JobsReview.component.tsx#L124) uses a `JobView.match` callback to choose rendering from viewport state. | Both already use the owner's dispatch function. Moving the caller's case map would couple the schema to endpoint or React policy. |
| [Translation.rules.ts:86](../../apps/inventory/cli/src/commands/I18n/Translation.rules.ts#L86) compares variables, declarations and selectors across paired messages. [Publish.task.ts:51](../../apps/inventory/cli/src/commands/I18n/Publish.task.ts#L51) checks byte equality before writing a file. | The first compares selected projections under a translation rule. The second is a stale-file safety check over bytes. Neither establishes a general equivalence for a named semantic subject. |
| [ReviewGallery.data.ts:46](../../apps/inventory/src/web/Gallery/ReviewGallery.data.ts#L46) builds demonstration rows. [ConfirmPlanStore.slow.test.ts:39](../../apps/inventory/test/server/ConfirmPlanStore.slow.test.ts#L39) gives an empty-plan case a valid fixed identifier. | A checked constructor with reproducible inputs can be a fixture. The product schema gains no canonical row or identity from these values. |

A deterministic first pass can key on a resolved factory and a fixed, repository-owned schema operand.
The fixture set should cover direct calls, variable bindings, passed callbacks, proper field/schema alias
resolution, inline composition, and owner-derived method reads. Include quiet controls for library schemas,
generic type parameters, app-owned UI and service policy, test fixtures, and deliberate independent wire
assertions. Use review judgment for the meaning of a preset, the right owner of a composed wire schema,
and equality of projected values. Preserve failure modes, type narrowing, parse options and freshly
constructed state during any migration.

## Migration reconciliation

Before the shared JSON and collection decisions, the second pass used the same 343 tracked files, following class static initializers and `withStatics` installer
callbacks as owner attachment sites. It found 129 factory calls after migration. Of those, 63 are owner
attachments, 15 are deliberate `Arbitrary.schema` generation calls in tests, and 51 are boundary or test controls.
No remaining codec, guard or equivalence factory outside owner attachment takes a fixed named app or package
schema directly. The 17 source and 34 test controls have Effect-owned schemas, anonymous boundary shapes,
generic JSON values, or a schema supplied by the caller. At that point the anonymous compositions included the independent
staging response witness, two separately typed migration-ledger projections, a selected model-ID array and a
test-only membership-seed array. The alias search found zero variable initializers that merely copy a schema's
decode, encode, whole-schema guard or equivalence operation.

The migrated views keep their input and output contracts. `JobQuestion.Decoded`, `TraceSamplingSetting.Decoded`
and the local log test's `InfoLine.Decoded` read the decoded shape. `ItemFields.FromJson`,
`SessionState.FromJson`, `StoredReviewQueue.FromJson`, `Taxonomy.FromJson` and `StagedRow.Collection.FromJson` read
or write JSON text. `NotSignedIn.JsonValue` and `ViewOutcome.JsonValue` expose the JSON-compatible value codec
the HTTP tests exercised. `ConfirmPlanExpiryPage.Cutoff` retains the exact original field codec used by the
workflow journal, and the candidate array codec keeps its own workflow-local owner.

The job gallery now reads `JobView.initial` and `JobFilter.initial`, and the trace sampler reads
`TraceSamplingSetting.initial` when its configuration is absent. The gallery's URL-default field still owns its
starting value. Fresh review/undo state is built with the existing operation on each input. The model's route
renderers are now `HostedModel.memberPath` and `HostedModel.serverPath`. The month-comparison value owns its
minus-prefix check while the gallery still constructs the refusal and retains the original cell spelling.
Document comparison uses `DocumentPart.equivalence` with its original structural semantics.

Tests now dispatch through `ProposedSuggestion`, `Suggestion`, `SuggestionBy` and `RowOutcome` where they
narrow those values. Their raw discriminator assertions still inspect the recorded values. The filter-only tests
over stored `BatchOutcome` use the `OutcomeKind` field's case guards. Screen labels, pill tones, viewport
choices, the explorer sort and graph geometry, sign-out race checks, retention policy, and anonymous fixture data
remain where their consumers determine them.

The subsequent sweeps moved arbitrary JSON readers and writers to `UnknownValue.FromJson` and named arrays to
their row schema's `Collection` view. That includes both independent ledger-row test schemas and the SQLite
planner's result rows. The repository-wide ownership law, with both collection shapes enabled, reported zero
app findings. Targeted fast runs passed 146 Inventory tests, 83 Model tests and the Taxonomy test. All three app package type
checks passed, as did the changed app files' format, lint and whitespace checks.

The [collection decision](../../explorations/ideal-architecture/decisions/2026-12-05-collection-is-the-ordinary-sequence-view.md) moved both independent migration-ledger projections onto their respective `LedgerRow.Collection` schemas. The Wrangler envelope uses `StatementRows.Collection.FromJson`. The [arbitrary JSON decision](../../explorations/ideal-architecture/decisions/2026-12-05-one-shared-unknown-json-view.md) replaced generic JSON bindings across the app.

### Edit hook timing

The production `beep hook idioms` entry point was invoked three times per file using Claude Code's edit payload for
the existing source. Each run used a fresh CLI process and stayed within the configured 20-second timeout.
[JobsReview.component.tsx](../../apps/inventory/src/web/Gallery/JobsReview.component.tsx) took 2.31–2.50 seconds and
[Models.service.ts](../../apps/inventory/src/server/Models.service.ts) took 4.29–4.55 seconds. All six runs exited
zero without output on these migrated files. The policy fixture separately verifies that a violation emits an
advisory and still lets the edit succeed. The [proof syntax controls](INVENTORY.md#patch-proof-syntax-controls)
are confined to the upstream prover's patch fixtures.

### Trait review

The worktree trait report flagged six app chunks and one ownership-law test chunk. Reading the
findings against the migration diff produced these dispositions.

| Finding | Disposition |
| --- | --- |
| Lighthouse decoded scores carried `null` into the summary | The summary keeps the upstream nullable score representation and formatting. The migration moves the report and audit item decode operations to their schemas. |
| Migration snapshot entity key reads a nullable field | `Migrations.service.ts` compares dynamic JSON DDL records from the Drizzle snapshot and declaration sources. The pre-existing `table ?? name` key is part of that DDL comparison. The migration moves only the snapshot codec operations and the error guard. |
| Request log dispatch uses `Match.valueTags` | `Observability.layer.ts` dispatches over Effect's upstream `HttpServerErrorReason` union. Effect exports the type and its constituent errors without an owning matcher. |
| Server and browser log exporters map and compact | The OTLP metrics aggregate loop in `Telemetry.layer.ts` and the browser logger's `exportablePart` collection in `Failures.layer.ts` use pre-existing collection patterns. The migration moved the trace decoder and field guards to their owners. |
| Slow stack fixture temporal values | The relevant fixture keeps its interpreted time as `DateTime.Utc` and its elapsed wait as `Duration.Duration`. The changed schemas decode HTTP and persistence payloads and the changed guards inspect their result variants. |
| Law test parses a named view beside its schema | `SchemaOperations.test.ts` embeds source that the checker must reject. The collection examples and patch witness controls intentionally retain raw expressions in fixture text, and the test verifies that adjacent ordinary calls fail. |

The Lighthouse command suite and Inventory test typecheck passed.

### Pure error translations

The app census began with 76 explicit `Effect.mapError` calls. It also reviewed `Effect.mapBoth`
failure handlers, `Effect.try` and `Effect.tryPromise` catch functions, and their bound factories.
Pure translations that already had a stable error contract moved as follows.

| Error schema | Translation and callers |
| --- | --- |
| `CommandFailed` | The reset path uses `mapRemoveError`. Lighthouse and HTTPS share `mapMakeDirectoryError` and `mapReadError`. The schema audit and parity fixture read use the same read translation and preserve their diagnostic path. Parity snapshot encoding and writing share `mapWriteError`. SQLite migration and PostgreSQL schema code use the same operation-and-cause diagnostic, including its raw catch adapter. |
| `ToolUnstarted` | The app's spawn, capture and attach translate their error with the tool name. Capture still accepts the previously translated spawn error and uses its message as before. |
| `StepThrew` and `JourneyFailed` | Browser journeys preserve the original thrown value through `StepThrew.fromCause` or `StepThrew.mapError`. The two-reviewer journey copies the source message through `JourneyFailed.mapError`. |
| `SourcesUnreachable` | The source walk maps file-read and invalid-manifest errors on their schema. Import selection and the decision that an absent export should stop the build remain in the walk. |
| `BetterAuthError` | The model's auth adapter uses the driver schema's translation for session lookup and response decoding, retaining the operation and cause. |

The HTTP server request redaction rewrites an upstream union and passes through other errors.
Auth trial diagnostics deliberately discard provider details, and catalog publication chooses its
own recovery instructions and whether to clean up a private recovery directory. The migration
folder and Studio workflows still decide whether to preserve an existing `CommandFailed`.
Those decisions stay beside their workflows. Test fixtures that substitute sign-in refusals
continue to supply the scenario's refusal directly.

The reset translation fixture tests both mapper call forms with a typed platform failure.
It checks the rendered checkout-relative path in both the command's text and the embedded platform
message, and confirms that successful values pass through. The Inventory fast suite passed 343 tests.
The focused Model session suites passed all seven tests. Both app package checks passed, including
the Inventory CLI project. The focused trait rerun identified the
previously reviewed snapshot DDL key and returned an inconclusive result on the source walk. The walk's
two pure translations are now schema members, while traversal still requires filesystem and path
services.
