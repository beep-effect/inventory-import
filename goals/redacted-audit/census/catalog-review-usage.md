---
type: Reference
title: "Sensitive values: catalog, review, usage and client"
description: "What the 2026-12-03 census read in catalog, review, usage and client: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: catalog, review, usage and client

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: packages/catalog (contract, domain, host, web), packages/review, packages/usage, packages/client: items, imports, the review, Activity records, who did what, file names, imported rows, search text, the table assistant

Counts: 18 sites. By kind: name 5 (Actor.name, the personName contract fields, the decidedByName family, domain event/value name copies, Activity actorName inserts); file-content 5 (Activity detail, the suggestion prompt, staged rows and cells, review fault messages, browser-kept progress); typed-text 2 (search and filters, the assistant prompt); other 2 (file name, ReasonForPerson / organization name, counted together with the next item); person-id 1; os-path 1 (tests only); api-key 1 (name mention only). Not found in the area: email (only a test comment at catalog/web/test/support/session.ts:34 and a SayError example at client/src/SayError.rules.ts:146), password and password hash (only the 'protected workbook' sentence, FileProblem.value.ts:170-176), session token, cookie and CSRF token (cookie appears only in test stubs; planToken at domain/src/Import/values/ConfirmPlanHistory.value.ts:40 frames plan ids and is not a secret), IP address and user agent (0 hits), signing secrets (0), database URLs (0), OAuth codes (0). Actual leaks today: 0 confirmed. Possible sinks: storage.ts:28 (raw D1/SQL error logged), Upload.atoms.ts:345 (reader crash cause logged in the browser), browser request spans for search (not verified).

## Already redacted

- packages/catalog/contract/src/Catalog.contract.ts:338 typedItemQueryParams (["search","filters"]): the server's apps/inventory/src/server/Observability.layer.ts:20 RedactedParams adds them to UrlParams.CurrentRedactedNames, so the HTTP server span writes REDACTED for search and filter values (decision explorations/observability/decisions/2026-11-29-spans-redact-search.md). This is the only redaction in the area, and it is a span-level name list, not a Redacted type.
- No effect/Redacted, S.Redacted, S.RedactedFromValue or Config.redacted appears anywhere in the four packages (rg 'Redacted' finds only the comment at Catalog.contract.ts:336).
- Kept out of sinks by construction, with no Redacted type involved: packages/foundation/primitive/observability/src/Logging.ts:193-218 logReporter prints a refusal's tag only, never its `reason` (so the file names inside ReasonForPerson are not logged); packages/catalog/host/src/ItemStore.adapter.ts:653-663 search spans and logs carry word counts only; packages/catalog/host/src/Answerer.adapter.ts:57-74 the model span carries the fixed prompt name (`app.ai.prompt`: view/suggest) and never the text; packages/catalog/domain/src/Assistant/Assistant.handler.ts:162-175 the assistant's Activity line leaves out the person's words; the confirm and take-back Span.line calls (packages/catalog/host/src/internal/importConfirm.ts:288-306, importTakeBack.ts:189-203) carry ids and counts only; packages/catalog/domain/src/Import/Imports.handler.ts:1463,1558,1624,1671 and Item/TakeBackItems.saga.ts:354 log warnings with ids and counts only.

## Sites

### 1. Actor.name (catalog's CurrentActor)

- Kind: name
- Declared at: packages/catalog/domain/src/Actor/Actor.context.ts:36
- Held as: plain S.String (not even the kernel's DisplayName brand)
- Consumers: actor.name: 19 source refs (Assistant.handler.ts:173, Suggestions.handler.ts:212, Catalog.memory.ts:448, internal/memoryUploads.ts:103,209, memoryDrafts.ts:225,275,322), 3 in tests. It is the source of every actorName/byName copy below
- Needs the clear value: copied into Activity.actorName and into domain events and D1 rows so the screen can say who did what (decisions/2026-11-30-every-press-carries-the-pressers-name.md requires it on every press)
- Sinks: Activity records (by design). No Effect.log*, span attribute or error message reads it (rg found none). The domain store's persistence of the request context was not checked
- Reader's suggestion: This is the chokepoint for display names on the server. Option A: make it DisplayName piped through S.RedactedFromValue so it arrives in memory as Redacted, and call Redacted.value only where an Activity line or event is built. Option B: leave it clear, since names are meant for audit display, and rely on the rule that logs use ids. Ask Benjamin (see tensions about the prover and the event store)
- Cost: medium: about 20 direct readers, but each one feeds an event or row field that would also need to change, or would unwrap there

### 2. personName() helper -> PastImport.confirmedByName, Import.read startedBy, MatchTakeBack.by, StoredItem.createdBy, ImportResult.importedBy, ImportEvent.by (confirmed / taken back)

- Kind: name
- Declared at: packages/catalog/contract/src/internal/described.ts:31 (uses: Import/values/PastImport.value.ts:29, Import/Import.read.ts:47, Import/values/MatchTakeBack.value.ts:63, Item/values/StoredItem.value.ts:27, Import/values/ImportResult.value.ts:37, Import/values/ImportEvent.value.ts:24,35)
- Held as: plain S.String with a key annotation only ('for the screen. Not an id'); no check, so that old stored values still decode
- Consumers: confirmedByName 20 src / 5 test, createdBy 28 / 17, importedBy 28 / 8, startedBy 5 / 1, plus MatchTakeBack.by and ImportEvent.by (leftOver.ts:381-421 builds sentences such as takeBackWords({ by: "Marcus" }))
- Needs the clear value: sent over the HTTP contract to the browser and shown on the Past imports, Result, Items and take-back screens; stored in D1 (createdBy, confirmedByName)
- Sinks: HTTP response body (intended); interpolated into sentences shown on screen (catalog/web/src/internal/leftOver.ts:389-421). No log, span or error sink found
- Reader's suggestion: One helper declares all seven fields. If names are to be Redacted, change personName to DisplayName.pipe(S.RedactedFromValue): the wire stays a string, while decoded values on both server and client become Redacted, and the screens unwrap them at render time. This is the cheapest single move in the area
- Cost: medium: one schema helper, but about 130 source references in screens, rules and memory stores must unwrap, and about 50 test expectations compare the strings

### 3. DecidedBy.person.name / ChangeRecord.decidedByName / PlannedRow.decidedByName / BatchChange.decidedByName

- Kind: name
- Declared at: packages/catalog/contract/src/Import/values/DecidedBy.value.ts:31 (kernel DisplayName, optional key); packages/catalog/contract/src/Import/values/ChangeRecord.value.ts:35 (S.String or null); packages/catalog/domain/src/values/PlannedRow.value.ts:27 and packages/catalog/domain/src/Draft/values/BatchChange.value.ts:35 (S.Option(S.String))
- Held as: DisplayName brand (kernel Text.schema.ts:21) in one field, plain S.String / Option<string> in the others
- Consumers: decidedByName: 56 src / 23 test refs (memoryConfirms.ts:329, memorySteps.ts:242, DraftStore.adapter.ts:443 memberName(r.by) subquery)
- Needs the clear value: shown on the Result step for each row left out ('who left it out'); stored in D1
- Sinks: HTTP body and screen (intended); D1. None in logs or spans
- Reader's suggestion: Change it together with personName, using the same RedactedFromValue(DisplayName) schema, so that every 'who' name on the contract has one type
- Cost: small-medium: 4 declarations, about 60 references

### 4. Domain event and value name copies: ColumnMatched.byName, ActCounted.actorName, BatchLine.byName, BatchWalked.byName, BatchConfirmed.byName, Draft.actorName, DraftStamp.by (a name), StoreSuggestions.actorName, memoryState actorName

- Kind: name
- Declared at: packages/catalog/domain/src/Import/events/ColumnMatched.event.ts:33; Import/events/ActCounted.event.ts:40; Draft/values/BatchLine.value.ts:52; Draft/values/BatchWalked.value.ts:34; Draft/values/BatchConfirmed.value.ts:34; Import/values/Draft.value.ts:66; Import/values/DraftStamp.value.ts:21; Suggestion/values/StoreSuggestions.value.ts:32; internal/memoryState.ts:47
- Held as: plain S.String (BatchLine, BatchWalked and BatchConfirmed check isMinLength(1))
- Consumers: actorName 58 src / 18 test; byName 65 src / 37 test (ImportBatchStore.adapter.ts:324-506, DraftStore.adapter.ts:372-443, memorySteps.ts:257-444)
- Needs the clear value: persisted in the event-sourced model and written to D1 activity, importDraft and importUpload rows (actorName columns), then read back for the screen
- Sinks: Event payloads stored by @alchemy.run/domain (not checked whether that library logs or traces event payloads); D1 rows; Activity. No Effect.log or span in the area reads them
- Reader's suggestion: Decide this after the contract fields. Events must serialize, so they would use RedactedFromValue (clear in storage, Redacted in memory). Alternatively drop the name copies from events and resolve them from member ids at read time; that is a product decision, because names are copied deliberately so that a line still reads right after a rename
- Cost: large: about 10 schemas, the event-store codecs, the D1 adapters' SQL parameter binding (Redacted values must be unwrapped before binding), and the in-memory stores

### 5. Activity audit line (host Line.name / actorName column inserts)

- Kind: name
- Declared at: packages/catalog/host/src/internal/auditLine.ts:26 (Line.name S.String; maps to kernel Activity.actorName at :55,:69). Inserts: internal/importUploads.ts:103,314,335; DraftStore.adapter.ts:388-443; ImportBatchStore.adapter.ts:324,364-370,464-474; internal/importTakeBack.ts:121,215; internal/importRemoving.ts:54; internal/importLists.ts:447; AssistantLog.adapter.ts:29
- Held as: plain S.String; the record schema is the kernel's Activity (packages/kernel/src/Activity.schema.ts, outside this area)
- Consumers: about 12 INSERT sites plus the reads in importReads.ts:31
- Needs the clear value: the Activity screen shows who did what; this is the audit trail
- Sinks: Activity record (by design), with D1 as the store
- Reader's suggestion: Treat this as an intentional clear-text sink. If the kernel Activity.actorName becomes RedactedFromValue, these adapters only change where they bind SQL parameters. Ask Benjamin whether the audit trail counts as a sink
- Cost: medium: the kernel schema is in another area; about 12 SQL sites here

### 6. Activity.detail free text that embeds the file name and the file's column labels

- Kind: file-content
- Declared at: Built in packages/catalog/domain/src/Draft/ImportActivity.rules.ts:36-37,56,169-170; Draft/ImportBatches.rules.ts:191,222; Staging/UploadActivity.rules.ts:15; Suggestion/Suggestions.handler.ts:214; internal/memorySteps.ts:268,475; packages/catalog/host/src/internal/importUploads.ts:369, importTakeBack.ts:123 (SQL concatenation), importRemoving.ts:90, importLists.ts:466-467, importConfirm.ts:266 (SQL concatenation). The field is kernel Activity.detail (max 4000)
- Held as: plain string built with template literals
- Consumers: about 14 builders
- Needs the clear value: shown on the Activity screen
- Sinks: Activity record, and the template literals that build it. A header label from the file reaches Activity at ImportActivity.rules.ts:170 (`reads column X "<label>" in <file>`). docs/standards/config-and-logs.md:52 forbids a file's name in log lines but says nothing about Activity
- Reader's suggestion: Do not wrap the detail itself. Either accept that Activity carries file names and labels, or make detail structured (action, file, counts) so the screen composes the sentence and the stored text has no file content. Ask Benjamin
- Cost: medium: about 14 builders; two of them concatenate in SQL

### 7. File name: Staged.read fileName / StagedFileName / Import.read fileName / PastImport.fileName / FileProblem.fileName / Upload, Draft, ConfirmWrite, TakeBackWrite, SpreadsheetTable fileName / StageImport and ImportStaged fileName

- Kind: other
- Declared at: packages/catalog/contract/src/Staging/Staged.read.ts:38 (bounded 255); contract/src/Import/Import.read.ts:40; contract/src/Import/values/PastImport.value.ts:23; contract/src/Staging/values/FileProblem.value.ts:45,123,133; domain/src/Import/values/StagedFileName.value.ts:19; domain/src/Import/commands/StageImport.command.ts:52; domain/src/Import/events/ImportStaged.event.ts:28; domain/src/Import/values/Upload.value.ts:15; domain/src/Import/values/Draft.value.ts:62; domain/src/Import/values/ConfirmWrite.value.ts:29; domain/src/Import/values/TakeBackWrite.value.ts:18; domain/src/values/SpreadsheetTable.value.ts:36
- Held as: plain S.String; StagedFileName is a trimmed NonEmptyString; the contract's is bounded to 255
- Consumers: fileName: 385 refs in 70 source files, 307 refs in 120 test files
- Needs the clear value: shown on every import screen and in toasts; stored in D1 (importUpload, importDraft); sent to the model provider inside the suggestion prompt (Suggestions.handler.ts:136)
- Sinks: Refusal reasons: Imports.handler.ts:1087,1137,1259,1570,1576,1686 interpolate draft.fileName into ReasonForPerson, which goes in the HTTP body; logReporter does not print reason (Logging.ts:193), so it is not logged today. FileProblem.problem sentences (FileProblem.value.ts:158-276) reach the client's SayError (packages/client/src/SayError.rules.ts:75) and the screen. Activity detail (site above). The OpenRouter prompt (Suggestions.handler.ts:136). No Effect.log or span found
- Reader's suggestion: A browser gives a basename only, never a path, so this is sensitive only if file names count as personal data (a person's name can appear in one). Probably keep it clear and guard the sinks instead: forbid fileName in Span and log keys (already the rule) and in Invariant messages. Wrapping it would touch about 70 files
- Cost: large: about 385 source refs and many sentences

### 8. ReasonForPerson sentences that quote sensitive values (file name, SKU, organization name)

- Kind: other
- Declared at: packages/catalog/contract/src/values/ReasonForPerson.value.ts (the schema); interpolations at packages/catalog/domain/src/Import/Imports.handler.ts:1087,1137,1259,1396 (actor.organizationName),1570,1576,1686 and Item/Items.handler.ts:81 (item.sku)
- Held as: plain string schema (ReasonForPerson)
- Consumers: 7 interpolating sites; every S.TaggedError in the contract carries `reason`
- Needs the clear value: the sentence the person reads
- Sinks: HTTP body (intended). Logged: no, because logReporter names only the tag (Logging.ts:193-218). If such an error is ever turned into a defect (Effect.orDie: 53 orDie/die sites in the area), Cause.pretty prints it; whether an S.TaggedError's message or pretty print includes the `reason` field was not checked
- Reader's suggestion: Keep it clear (it exists to be read). Add a test or law that no refusal carrying a reason is orDie'd, or check that Cause.pretty of an S.TaggedError omits fields
- Cost: small

### 9. Item search and filter values: ItemSearchText, ItemQuery.search, ItemFilter values

- Kind: typed-text
- Declared at: packages/catalog/contract/src/Item/values/ItemSearchText.value.ts:40; contract/src/Catalog.contract.ts:314 (ItemQueryParams.search), :338 (typedItemQueryParams); contract/src/Item/values/ItemFilter.value.ts
- Held as: plain S.String max 200; filters are JSON text on the wire. Already redacted by name on HTTP server spans
- Consumers: 'search' 247 src / 181 test refs (most are the word 'search', not this field); ItemSearchText 11 src
- Needs the clear value: the D1 full-text query (ItemStore.adapter.ts:640-664 searchPlan / asTyped) and echoing the search box on the Items screen
- Sinks: Server HTTP span query string: redacted (RedactedParams). ItemStore spans and logs: counts only. Browser outgoing request spans: packages/client/src/Http.browser.ts:143 sets HttpClient.TracerDisabledWhen for the fetch path; whether every browser call goes through it, and whether the web Telemetry/TraceContext layers (apps/inventory/src/web/lib) set CurrentRedactedNames, was not checked. Schema errors on a bad search name the field, not the value (Logging.ts:195)
- Reader's suggestion: The existing name-list redaction already covers the main sink. Optionally decode search into S.RedactedFromValue(ItemSearchText) so that the handler and adapter hold a Redacted until SQL binding. Low priority. Do verify the browser-side span
- Cost: small: about 11 consumers of ItemSearchText

### 10. Table assistant prompt: ViewRequest.prompt -> ModelQuestion.prompt; Conversation Entry.prompt

- Kind: typed-text
- Declared at: packages/catalog/contract/src/Assistant/View.payload.ts:23 (S.Trim, nonEmpty, max); packages/catalog/domain/src/Answer/values/ModelQuestion.value.ts:20 (S.String max maxModelPrompt); packages/catalog/web/src/Conversation.state.ts:50 (Entry.prompt S.String)
- Held as: plain strings
- Consumers: .prompt: 7 src / 2 test refs; ModelQuestion is built at Assistant.handler.ts:142-148 and Suggestions.handler.ts:133-138 and read by the Answerer adapter and the OpenRouter driver
- Needs the clear value: sent to the model provider (OpenRouter); the conversation is shown back to the person and kept in localStorage (Conversation.state.ts:196-197) under a key scoped to the member
- Sinks: Model span: name only (Answerer.adapter.ts:72). Activity line: words left out (Assistant.handler.ts:161). The provider's error text, which can quote the prompt, is logged in development only (config-and-logs.md:55-58; drivers/openrouter, outside this area). localStorage holds it per viewer (by design)
- Reader's suggestion: This is the strongest candidate in the area. Make ModelQuestion.prompt a Redacted (S.RedactedFromValue or S.Redacted, since it never goes over the wire as JSON), built once in the two handlers and unwrapped only inside the driver at the HTTP call. ViewRequest.prompt can stay a string on the wire and become Redacted on decode
- Cost: small: 2 builders, 1 adapter and the driver; about 9 refs

### 11. ModelQuestion.prompt for suggestions: the file's open rows plus the file name, sent to the provider

- Kind: file-content
- Declared at: packages/catalog/domain/src/Suggestion/Suggestions.handler.ts:131-136 (sent = toJson(asked); prompt includes input.fileName)
- Held as: plain string (the same ModelQuestion.prompt)
- Consumers: 1 builder
- Needs the clear value: the provider has to read it (a hosted provider is allowed under the product direction)
- Sinks: OpenRouter request (intended); provider error text in development logs (outside this area)
- Reader's suggestion: Covered by wrapping ModelQuestion.prompt in Redacted (previous site)
- Cost: small

### 12. Imported rows and cells: StagedRow, StagedCell, UploadHead/StagedHead notes, StagedNote.message, StagedColumn labels

- Kind: file-content
- Declared at: packages/catalog/contract/src/Staging/values/StagedRow.value.ts, StagedCell.value.ts, StagedNote.value.ts:20, UploadHead.value.ts:79-95, contract/src/values/StagedColumn.value.ts; domain/src/values/SpreadsheetTable.value.ts
- Held as: plain strings and numbers
- Consumers: the whole review pipeline (catalog/domain Review/*, catalog/web Review/*, packages/review); hundreds of refs, not counted exactly
- Needs the clear value: the review screen shows every cell; rules compare and normalise them; stored in D1; reasons must name the column and the value (CLAUDE.md import rules); the left-out rows download (packages/review/src/Region/HeldDownload.browser.ts)
- Sinks: Possible: packages/catalog/host/src/internal/storage.ts:28 logs the raw SqlError/D1Error object at Warn (whether D1's error text can quote a bound value was not checked). Browser: packages/catalog/web/src/Upload.atoms.ts:345 logs the reader crash cause, whose message comes from a worker exception (Reader.browser.ts:36-47); a parser exception could quote cell text. Whether browser Warn/Error lines are shipped to the server (/api/otlp, apps/inventory/src/web/lib/Failures.layer.ts) was not checked
- Reader's suggestion: Do not wrap cell values: it fights the review, the rules and the 'reason names the value' rule. Guard the two sinks instead: log storage failures by tag/code only (storage.ts:28) and the reader crash by tag only (Upload.atoms.ts:345)
- Cost: large to wrap; small to guard the 2 sinks

### 13. Review fault messages that quote cell values (row reasons)

- Kind: file-content
- Declared at: packages/catalog/domain/src/Review/internal/faults.ts:64-207 (`SKU ${said(text)} ...`, `Name ${said(text)} ...`, `Category ...`); packages/catalog/domain/src/Review/Review.rules.ts:640,944
- Held as: plain message strings
- Consumers: about 15 builders; read by the review screens, the held-rows download and the Result step
- Needs the clear value: required by the import rules: each left-out row's reason names the column and the value, and can be downloaded
- Sinks: Screen and the download (intended). Not logged (rg found no log of these)
- Reader's suggestion: Keep them clear by rule. List them as a deliberate exception in the goal
- Cost: n/a

### 14. Browser-kept review progress and the chosen file: Kept store (localStorage), SavedFile (IndexedDB Blob), StoredFile.name and sheet

- Kind: file-content
- Declared at: packages/review/src/Kept/Kept.runtime.ts:32; packages/review/src/SavedProgress/SavedFile.browser.ts:21; packages/review/src/SavedProgress/values/StoredFile.value.ts:30-36
- Held as: plain S.String name and sheet; raw Blob
- Consumers: StoredFile 9 src / 8 test
- Needs the clear value: so a refresh loses nothing (useSavedProgress); the screen names the kept file
- Sinks: Browser storage per viewer (by design). Logs carry fixed sentences only (Kept.runtime.ts:78,86; SavedFile.browser.ts:141,150); SavedProgress.hook.ts:46 logs the `refused` error object (a browser storage refusal, not file content)
- Reader's suggestion: No change; browser storage is not a sink the goal covers. Optionally note that the storage keys include member scope
- Cost: n/a

### 15. Member and organization ids: Actor.memberId/organizationId (catalog and usage), event `by` fields, CallTaken.by, Level.by, Undone.by, DecisionRow.by

- Kind: person-id
- Declared at: packages/catalog/domain/src/Actor/Actor.context.ts:33-35 (IdText max 64); packages/usage/domain/src/Actor/Actor.context.ts:26-27; packages/usage/domain/src/Allowance/events/CallTaken.event.ts:34; catalog/domain/src/values/Level.value.ts:26; Row/values/Undone.value.ts:25; Import/events/*.event.ts `by: S.String` (ImportConfirmed:37, ImportStaged:31, ImportTakenBack:40, ColumnMatched:32, ActCounted:38, GroupCounted:32, SuggestionRecorded:29, RowDecided:36, StepUndone:29); Item/events/ItemReplaced.event.ts:37
- Held as: plain S.String / IdText (the kernel has MemberId and OrganizationId brands, but the model holds plain text)
- Consumers: memberId 73 src / 151 test refs; about 20 `by` fields
- Needs the clear value: permission and ownership comparisons, event attribution, D1 actorId columns, the actor id on every log line
- Sinks: Log lines by design: the identity middleware puts the actor and organization ids on every line inside a request (config-and-logs.md:40-46, Logging.ts:190); Activity actorId; localStorage key scope (Conversation.state.ts:187-193)
- Reader's suggestion: Keep them clear: the recorded rule says logs name who acted by id. Opaque ids are the intended substitute for names and emails in sinks
- Cost: n/a (would contradict a recorded rule)

### 16. Organization name in a refusal reason

- Kind: other
- Declared at: packages/catalog/domain/src/Import/Imports.handler.ts:1396 (`Your role does not allow this in ${actor.organizationName}`)
- Held as: plain string from the kernel actor
- Consumers: 1
- Needs the clear value: shown to the refused person
- Sinks: HTTP body only; the reason is not logged
- Reader's suggestion: No change
- Cost: n/a

### 17. OS file-system paths

- Kind: os-path
- Declared at: None in runtime sources of the area. Tests only: packages/catalog/host/test/support/database.ts:14-15, packages/catalog/domain/test/*.prove.test.ts and Catalog.verify.test.ts:85, packages/usage/domain/test/Usage.verify.test.ts:102, packages/catalog/web/test/support/fixture.ts:22,43 (new URL(..., import.meta.url)). Runtime: packages/catalog/web/src/Reading/Reader.browser.ts:36 reads the worker's event.filename (a script URL, not an OS path) into a crash cause
- Held as: URL / string
- Consumers: about 32 refs, all in tests except Reader.browser.ts
- Needs the clear value: tests load fixtures and migrations
- Sinks: Test output only. Reader.browser.ts:47 puts the script URL and line into the crash cause, which Upload.atoms.ts:345 logs in the browser
- Reader's suggestion: Nothing to wrap in this area; OS paths live in tooling CLIs (another area)
- Cost: n/a

### 18. OPENROUTER_API_KEY (mentioned only)

- Kind: api-key
- Declared at: packages/catalog/contract/src/Answer/values/AiProvider.value.ts:11 (description text naming the variable)
- Held as: no value held in this area; the key lives in the drivers/openrouter package and the app config
- Consumers: 0 in the area
- Needs the clear value: n/a
- Sinks: none found
- Reader's suggestion: Out of this area: check that drivers/openrouter uses Config.redacted
- Cost: n/a

## Tensions

- docs/standards/config-and-logs.md:40-46 (and Logging.ts:190) says a log line names who acted by actor and organization id, so member ids must stay clear in logs. Redaction applies to names and emails, not to ids.
- contract/src/internal/described.ts:24-27 and decisions/2026-11-30-every-press-carries-the-pressers-name.md: display names are copied into events, rows and Activity on purpose so a line still reads right after a rename. The Activity trail exists to show the name, so whether Activity counts as a sink is Benjamin's call.
- HTTP contract and event store: S.Redacted has no plain-JSON encoding, so wire and stored fields would have to use S.RedactedFromValue, which still writes clear text. Redaction then protects only the in-memory values on each side (logs, String(), JSON.stringify of decoded values), not D1 or the wire. I did not check against effect 4.2.0 whether S.Redacted can be JSON-encoded or how Redacted values compare for Equal.
- React screens: names, file names and cells are rendered in about 100+ places. With Redacted, every render site must call Redacted.value, which spreads unwrap calls through the UI layer (docs/ui.md), and test expectations that compare strings (about 50 for names) change.
- Import rules in CLAUDE.md: every left-out row's reason must name the column and the value, and the rows can be downloaded with their reasons. Wrapping cell values or fault messages contradicts this, so file content should be protected by guarding sinks, not by type.
- D1 full-text search and SQL parameter binding need clear text. A Redacted search or name must be unwrapped at every sql`...` parameter (about 12 activity inserts, ItemStore.adapter.ts:640-664).
- Prover: Actor.context.ts:1-30 says the @alchemy.run/domain prover reads the request context by relative path and that the Actor is serialized with each command. Whether the prover and the event-store codecs accept a Redacted field was not checked.

## Not checked

- packages/kernel (DisplayName at Text.schema.ts:21, Member.name, the Activity record schema, MemberId): these are outside the area but are the declarations behind most name sites here
- Whether @alchemy.run/domain or the event store logs, traces or exports command and event payloads (which carry names and file names)
- The content of D1Error/SqlError text logged at packages/catalog/host/src/internal/storage.ts:28: whether a constraint or driver message can quote a bound value
- The browser telemetry path (apps/inventory/src/web/lib/Telemetry.layer.ts, TraceContext.layer.ts, Failures.layer.ts): whether outgoing request spans record the query string with search and filter values, and whether browser Warn/Error log lines (such as Upload.atoms.ts:345 and HeldDownload.browser.ts:82) are shipped to /api/otlp
- Whether Cause.pretty or the message of an S.TaggedError includes its `reason` field when the error becomes a defect (53 orDie/die sites in the area were not inspected one by one)
- Effect 4.2.0 S.Redacted / S.RedactedFromValue JSON encoding and Equal behaviour (not read in node_modules/effect)
- Each of the 66 JSON.stringify / toJson / String() sites in area sources: only the two model-prompt toJson sites and the Invariant template literals were read (ItemRowStore.adapter.ts:166 interpolates an ItemInstance, which is an id string, so it is not sensitive)
- Test files beyond grep: no snapshot files or toMatchSnapshot calls exist in the area; fixture names such as Marcus and Dana look fictional, but fixture spreadsheets under packages/catalog/web/test/fixtures were not opened
- packages/review/mutants (generated) was excluded from every search
- Dropped from the list as low value: vendor names, SKUs and item names (business catalogue data, not personal); ConsistencyTimeout, Locks and Receipt strings in packages/client (internal stream and lock names); AnsweredBy model names; ProgressScope storage keys beyond the one noted
