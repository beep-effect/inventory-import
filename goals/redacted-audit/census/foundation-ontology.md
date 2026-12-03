---
type: Reference
title: "Sensitive values: foundation and ontology"
description: "What the 2026-12-03 census read in foundation and ontology: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: foundation and ontology

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: packages/foundation (browser, modeling: csv, identity, schema, utils, vocabulary, xlsx; primitive: observability, types; testing/test-throw; typing/unsafe-assert; ui-system: form, ui) and packages/ontology. Finding up front: no value schema in this area declares an email, a person name, a password, a token or an API key. AccountEmail and SignUpEmail live in packages/access, outside this area. What this area owns is the machinery those values pass through: the server's log reporter and span vocabulary, the error and diagnostic helpers, the CSV and XLSX cell and diagnostic schemas, the form codec, the list-table and search value readers, browser storage, and the ontology CLI, whose errors carry OS paths.

Counts: 28 sites. By kind: os-path 7 (FileSystem toPlatformError, Path/NodeUrl, HOME/XDG/JAVA_HOME, JavaNotPinned.found, MachineNotRead/WorkFileNotWritten.cause, Stopped.reason, RunRefused.output). file-content 6 (CsvCell/CsvHeaderRow, CsvParseError DuplicateHeader, Xlsx diagnostics, Xlsx cellText, FileUpload logWarning, BrowserStorage). other 9 (logReporter Cause.pretty, SpanValue, ErrorReporter attributes, defectDiagnostics, mapCauseError, ListTable value, SearchText, Stepper logDebug, ontology endingText, Designation hook; counted as 10 'other' entries in the list, one of which is a hook, not a sink). typed-text 4 (Span.line message, fieldCodec, ErrorMessage, table search in URL). person-id 2 (refusedLine pathname, actor.id/organization.id). password 1 (FormTextField). email, name, token, api-key and secret: 0 declared in this area; those schemas live in access, drivers and apps. Already Redacted in src: 0. Config.redacted: 0. Demonstrated leak today: 1 (JavaNotPinned.found prints absolute home-directory paths to stderr by design). The most consequential possible leak: Logging.ts's defect line prints a SchemaError's 'got <input>' value, contrary to its own doc comment.

## Already redacted

- packages/foundation/primitive/observability/src/Logging.ts:193-196 logReporter (doc comment): relies on Redacted rather than wrapping anything. It says 'a secret is a `Redacted` that prints as "<redacted>"'. That holds for Effect 4.2.0's Formatter, which loggers and formatJson use (node_modules/effect/src/Formatter.ts:162,319 call getRedacted). It is the only Redacted mention in src of this area.
- packages/ontology/test/ReasonMachine.test.ts:123 Operation.Spawn: test only. The fake subprocess records `args: S.Array(S.Union([S.String, S.Redacted(S.String)]))`, mirroring a spawn argument type that accepts a Redacted. No src code in the area passes a Redacted argument.
- No Config.redacted anywhere in the area. The only Config reads are LOG_LEVEL and LOG_FORMAT (Logging.ts:74-75, not sensitive) and HOME, XDG_CACHE_HOME and JAVA_HOME (ReasonMachine.service.ts:84-85,168, all Config.schema(S.String, ...)).
- Design-level guards that are not Redacted. Keys.vocab.ts:27-95 SpanKey is a closed LiteralKit of attribute keys ('never a name or an email'). Span.rules.ts:163-170 errorType reads only the last part of an error's name, never its message. Logging.ts:145-153 refusedLine writes the method and pathname, never the query. Logging.ts:215 writes a typed failure as its tag only, never its reason.

## Sites

### 1. logReporter (defect branch: Cause.pretty)

- Kind: other
- Declared at: packages/foundation/primitive/observability/src/Logging.ts:208-214
- Held as: Cause<unknown> printed with Cause.pretty
- Consumers: Installed by Logging.layer (Logging.ts:253). @beep/observability/Logging is imported by 6 files across packages/apps (rg -l). It covers every defect in both Workers.
- Needs the clear value: A defect line needs the error's tag and stack to be useful.
- Sinks: An Error-level log line at Logging.ts:211, also a span event through Logger.tracerLogger (Logging.ts:251). In Effect 4.2.0, Cause.pretty prints the error's message (node_modules/effect/src/internal/effect.ts:407-421, causePrettyMessage), not only its tag. A SchemaError's message is SchemaIssue.defaultFormatter (Schema.ts:1232-1233), which writes 'Expected <x>, got <input>' (SchemaIssue.ts:1318-1329). So any decode that is orDie'd prints the offending input value: an email, typed text or a file cell. The doc claim at Logging.ts:195, 'schema errors name the field and the rule but never the value', is not true of Effect's default formatter.
- Reader's suggestion: Make the sensitive schemas S.Redacted / S.RedactedFromValue at their declaration (outside this area), so the formatter's `got <input>` prints <redacted>. Alternatively or additionally, give the reporter a defect printer that formats SchemaError issues with a leafHook that drops `input`. Correct the doc comment at line 195 either way. A test: orDie a decode of a bad email and assert the line holds no '@'.
- Cost: small: one reporter function, one test and one doc fix. The Redacted declarations themselves belong to other areas.

### 2. refusedLine / requestOf (url.pathname)

- Kind: person-id
- Declared at: packages/foundation/primitive/observability/src/Logging.ts:145-166
- Held as: { method: string; path: string } (plain pathname)
- Consumers: 1 caller (logReporter, Logging.ts:215). It covers every typed failure inside a request.
- Needs the clear value: The method and route let an operator find the failing endpoint.
- Sinks: The Info or Warn log line and its span event (Logging.ts:215). The path holds path parameters, such as the member id in the doc example '/api/v1/people/mem_tom/role' (Logging.ts:140-141). This is an id, not a name; ids are allowed on spans by design (Keys.vocab.ts:28-30).
- Reader's suggestion: Write the route template (the http.route key already exists in SpanKey) instead of the concrete pathname, so no id or other path segment reaches the line. This is a decision for Benjamin only if he counts member ids as sensitive.
- Cost: small: the router already knows the route; one function changes.

### 3. SpanValue

- Kind: other
- Declared at: packages/foundation/primitive/observability/src/Keys.vocab.ts:117-119
- Held as: S.Union([S.String, S.Finite, S.Boolean]): any string
- Consumers: Every Span.before/note/under/onRequest/after/line call: 56 non-test call sites (rg). @beep/observability/Span is imported by 19 files.
- Needs the clear value: Ids, counts and words from fixed sets, which the SpanKey doc promises.
- Sinks: Span attributes (Span.rules.ts:42,56,66,97-104,146) and log annotations (Span.rules.ts:129). The key is closed, but the value is any string. Nothing at the type level stops `{ "import.id": someEmail }`, or a free-text value under 'app.ai.prompt' (today it is request.name at catalog/host/src/Answerer.adapter.ts:72) or 'db.query.summary'.
- Reader's suggestion: Make SpanAttributes refuse Redacted at the type level (`Exclude<..., Redacted.Redacted<any>>`), so a Redacted value cannot be put on a span. Optionally type the string-valued keys by brand (an id brand, a LiteralKit word). Pair this with a law that fails a `Redacted.value(...)` call inside a Span.* argument.
- Cost: medium: a type change in Keys.vocab.ts plus whatever call sites the type check then flags.

### 4. SpanKey 'actor.id', 'organization.id'

- Kind: person-id
- Declared at: packages/foundation/primitive/observability/src/Keys.vocab.ts:29-30
- Held as: LiteralKit key; value is a plain string id
- Consumers: 'actor.id' appears 15 times across packages/apps (rg -c). It is written on every span and every log line of a request by the identity middleware (Span.under), outside this area.
- Needs the clear value: Tracing a request to the member and organization; recorded as Benjamin's span vocabulary of 2026-11-29.
- Sinks: Every span and log annotation of a request (json/logfmt lines, OTLP export).
- Reader's suggestion: Keep these in the clear, since this is a recorded decision. Record in the goal that ids are not in scope for Redacted unless Benjamin says otherwise.
- Cost: none, or large if reversed (every span).

### 5. Span.line (message)

- Kind: typed-text
- Declared at: packages/foundation/primitive/observability/src/Span.rules.ts:125-130
- Held as: message: string
- Consumers: 6 non-test callers (apps/inventory Models.service.ts:412, drivers/openrouter plan.ts:208,237, better-auth BetterAuth.service.ts:238, catalog importTakeBack.ts:195, importConfirm.ts:302). All pass fixed sentences today.
- Needs the clear value: None: the message is a fixed sentence.
- Sinks: An Info log line and a span event. A template literal built with a person's value would land here, and only a Redacted value would print as <redacted>.
- Reader's suggestion: Narrow `message` to a literal type, or to a LiteralKit of sentences, so a template string with a value does not type-check.
- Cost: small

### 6. ErrorReporter attributes spread into the log line

- Kind: other
- Declared at: packages/foundation/primitive/observability/src/Logging.ts:213,216
- Held as: Record<string, unknown> from ErrorReporter.attributes
- Consumers: Every error class in the repository that declares reporter attributes (out of this area; not counted).
- Needs the clear value: Whatever each error chooses to report.
- Sinks: Log annotations on defect and failure lines. Formatter redacts a Redacted attribute; a plain string is printed as is.
- Reader's suggestion: Have the census of the other areas list each error's attributes. Here, type the reporter's annotation input as SpanAttributes so attributes are bound to the registry.
- Cost: small here; not checked elsewhere.

### 7. toPlatformError (pathOrDescriptor)

- Kind: os-path
- Declared at: packages/foundation/modeling/utils/src/FileSystem.ts:211-225
- Held as: string | number, put on PlatformError.SystemError
- Consumers: @beep/utils/FileSystem is used by tests only: 3 test files plus index.ts and its own file (rg -l, 5 files). No src consumer.
- Needs the clear value: A local tool's error must say which file failed.
- Sinks: PlatformError's message renders '(<pathOrDescriptor>)' (node_modules/effect/src/PlatformError.ts:135), so the absolute path appears wherever the error is printed or orDie'd (Cause.pretty).
- Reader's suggestion: No change while there is no runtime consumer. If one appears in a Worker, map PlatformError to a tagged error that holds the path as Redacted, or a path relative to the repository.
- Cost: small

### 8. Path / NodeUrl helpers (join, resolve, fromFileUrl, toFileUrl ...)

- Kind: os-path
- Declared at: packages/foundation/modeling/utils/src/Path.ts:131-297; packages/foundation/modeling/utils/src/NodeUrl.ts:125,170,188
- Held as: plain string in, plain string out
- Consumers: 3 and 2 files (tests, index.ts, each other). No src consumer outside utils.
- Needs the clear value: Path arithmetic needs the clear text.
- Sinks: None found. NodeUrl wraps failures in PlatformError.BadArgument with a fixed description (NodeUrl.ts:171), and the path is not in its message.
- Reader's suggestion: Keep these as plain strings. A Redacted path type would fight every Node and Effect path API. Redact at the error boundary instead.
- Cost: none

### 9. defectDiagnostics / DefectDiagnostics.message

- Kind: other
- Declared at: packages/foundation/modeling/schema/src/SchemaUtils/defectDiagnostics.ts:69-82,118-122
- Held as: message: S.Option(S.NonEmptyString) copied from Error.message; cause: S.Option(S.Unknown)
- Consumers: 7 files reference defectDiagnostics, optionalDefectMessage or mapCauseError (rg -l, packages and apps).
- Needs the clear value: Diagnosing a defect.
- Sinks: Whatever error carries these fields: the message text is copied verbatim from a thrown Error (it can be a SchemaError's 'got <input>' or a library message containing a path or an email), then printed by Cause.pretty or a Console.error.
- Reader's suggestion: This file is vendored from beep-effect ('Do not edit', checked by bun run beep vendor check). Any change, for example an optional Redacted message, goes upstream to beep-effect first.
- Cost: medium: an upstream change and a vendor sync.

### 10. mapCauseError / mapToError

- Kind: other
- Declared at: packages/foundation/modeling/utils/src/Errors.ts:110-121,164-183
- Held as: cause: unknown kept as is
- Consumers: Counted with defectDiagnostics above (7 files in total).
- Needs the clear value: Keeping provenance.
- Sinks: The kept cause is printed in full wherever the target error is printed.
- Reader's suggestion: Vendored; no local change. Note it as a pass-through in the goal.
- Cost: none locally

### 11. CsvCell / CsvHeaderRow

- Kind: file-content
- Declared at: packages/foundation/modeling/csv/src/CsvTable.schema.ts:31,109
- Held as: S.String (max length) / S.Record(S.String, S.String)
- Consumers: The whole import path (catalog reader, review, staging). Not counted; it is the core data type of the import.
- Needs the clear value: Every cell is shown on screen, compared, normalized, matched and stored in D1. That is the product.
- Sinks: None in the CSV package itself: no log or console call in modeling/csv/src (rg). Downstream sinks: SchemaError 'got <input>' when a staged row fails to decode, and localStorage saved progress (review/SavedFile.browser.ts, outside this area).
- Reader's suggestion: Do not wrap cells in Redacted: it would fight every comparison, normalization and table render. Instead, guarantee that decode failures over rows are formatted without the input (a leafHook as in catalog/web Reader.main.ts:59-60) and never logged raw.
- Cost: large if wrapped; small for the formatter route.

### 12. CsvParseError.message / describeFinding (DuplicateHeader)

- Kind: file-content
- Declared at: packages/foundation/modeling/csv/src/CsvError.errors.ts (message getter); packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:518
- Held as: message string built from the finding; DuplicateHeader.name is a plain string
- Consumers: The CSV reader's callers (catalog reader). Not counted.
- Needs the clear value: Shown to the person so they can fix their file.
- Sinks: The error message quotes a heading from the file ('heading N repeats "<name>"'). If the error is orDie'd or printed it reaches Cause.pretty or the console. Other findings print only positions.
- Reader's suggestion: Leave as is. A heading is low-sensitivity, and the person needs it. Note it in the goal as file content inside an error message.
- Cost: none

### 13. XlsxDiagnostic sheet / raw / code / reason, and describe text

- Kind: file-content
- Declared at: packages/foundation/modeling/xlsx/src/XlsxDiagnostic.schema.ts:19-22,360,414,636-672
- Held as: S.String (max length) for sheet names, raw references, format codes and archive part paths
- Consumers: The XLSX reader's callers. Not counted.
- Needs the clear value: Shown to the person to locate the problem in the workbook.
- Sinks: Sentences quote the sheet name, a raw reference and a format code (lines 667,670); XlsxError.message (XlsxError.errors.ts:36,64). Archive part paths are paths inside the zip, not OS paths.
- Reader's suggestion: Keep them in the clear. A sheet name could be a client name, so note it as a question for Benjamin rather than wrapping it.
- Cost: none

### 14. XLSX cell text (cellText) / FormulaText

- Kind: file-content
- Declared at: packages/foundation/modeling/xlsx/src/XlsxCell.schema.ts:275,451
- Held as: S.String (max length)
- Consumers: The whole XLSX import path.
- Needs the clear value: Same as CSV cells.
- Sinks: None in package src (no log calls in modeling/xlsx/src).
- Reader's suggestion: The same as CsvCell: do not wrap; control how decode failures are formatted.
- Cost: large if wrapped

### 15. FormTextField type 'password' | 'email' (form values)

- Kind: password
- Declared at: packages/foundation/ui-system/form/src/Form.component.tsx:52
- Held as: value held as a plain string in the form's atoms
- Consumers: 4 FormTextField uses in non-test tsx. Password boxes are at access/web/src/SignIn/SignIn.screen.tsx:153,201.
- Needs the clear value: Sent to Better Auth on sign-in, which needs the clear value. It is never shown.
- Sinks: None found in ui-system/form/src: no log, console or storage call (rg). Possible sinks: a SchemaError of the sign-in form schema (outside this area) printing 'got <input>', and a 'kept' or saved-progress mechanism if one were ever applied to a form (none found).
- Reader's suggestion: Declare the sign-in password field as S.RedactedFromValue(S.String) (access area), so a decode failure prints <redacted>. That requires the form codec to read text into a Redacted (see fieldCodec).
- Cost: small in this area; the field itself is in access/web.

### 16. fieldCodec (InvalidValue keeps the typed text as actual)

- Kind: typed-text
- Declared at: packages/foundation/ui-system/form/src/Form.rules.ts:248-267 (line 262)
- Held as: S.String -> To; a refusal is `new SchemaIssue.InvalidValue({ message }, O.some(text))`
- Consumers: 11 fieldCodec( call sites (rg, packages and apps).
- Needs the clear value: The reader needs the text to parse it. The message shown on screen is the reader's sentence.
- Sinks: The issue carries the raw typed text as its input. If formatted with Effect's default formatter (SchemaError.message, toString, toJSON) it prints 'got <text>'. Today the form shows the reader's own sentence. Not checked whether any caller logs the SchemaError.
- Reader's suggestion: Pass O.none() as the actual where the field is sensitive, or let fieldCodec take a `sensitive` flag or a Redacted target so the issue holds Redacted.make(text).
- Cost: small

### 17. ErrorMessage (reads any error's .message for the screen)

- Kind: typed-text
- Declared at: packages/foundation/ui-system/form/src/values/ErrorMessage.value.ts:19-37
- Held as: S.String | { message: string } -> string
- Consumers: Used inside the form package to turn a failure into a box or form sentence. Uses outside the package were not counted.
- Needs the clear value: Shown to the same person who typed the value.
- Sinks: On screen only (the DOM). If a SchemaError reached it, its 'got <input>' would be displayed back to the person, which is not a leak to others.
- Reader's suggestion: No change for Redacted. Note that a Redacted value inside such a message would show '<redacted>' on screen.
- Cost: none

### 18. table search and filters in the address (urlState: search)

- Kind: typed-text
- Declared at: packages/foundation/ui-system/ui/src/hooks/use-data-table.ts:177,345,505-508 (Route.browser.ts:17,36-37)
- Held as: plain string in URLSearchParams
- Consumers: Every list built on useDataTable or ListTable: catalog/web ImportDecisions, UploadStep, PastImports; access/web PeoplePage, AuditEvents (rg -l ListTable).
- Needs the clear value: The query must reach the server to search, and the address keeps the view across a refresh (a recorded product rule).
- Sinks: Browser history, the Referer header and any request log that records the full URL. Our refusedLine omits the query on purpose (Logging.ts:137-138). Cloudflare's own request logs: not checked. On the People page, the words searched may be a name or an email.
- Reader's suggestion: This is a product question, not a Redacted wrap: should a person's search stay out of the address (in atoms only) on screens that list people? Ask Benjamin.
- Cost: medium: it changes the restore-on-refresh behaviour.

### 19. ListTable column value (String(value(row)))

- Kind: other
- Declared at: packages/foundation/ui-system/ui/src/ListTable.runtime.ts:76-90,151-154
- Held as: value: (row) => string | number
- Consumers: 5 screens (PeoplePage, AuditEvents, ImportDecisions, UploadStep, PastImports).
- Needs the clear value: A cell, its quick-filter option and its sort need the clear text: names and emails on PeoplePage are shown to the person.
- Sinks: None. This is a rendering site, not a sink.
- Reader's suggestion: No change. The column type (string | number) already forces a screen to unwrap a Redacted with Redacted.value at the column, which is the right place. Document it as the one sanctioned unwrap for display.
- Cost: small (docs)

### 20. searchTextOf / SearchText

- Kind: other
- Declared at: packages/foundation/ui-system/ui/src/values/SearchText.value.ts:15-42
- Held as: unknown -> string; anything not a string or number becomes ""
- Consumers: The held list's cells and the table search (ui package).
- Needs the clear value: Searching on names and emails on the People list.
- Sinks: None.
- Reader's suggestion: Write down the tension: a Redacted cell silently becomes no text, so the search would stop finding people by email without any error. Either unwrap at the column, or teach SearchText to unwrap Redacted deliberately.
- Cost: small

### 21. FileUpload onUpload threw -> Effect.logWarning(notUploaded, threw)

- Kind: file-content
- Declared at: packages/foundation/ui-system/ui/src/components/file-upload.tsx:259-262,538-546
- Held as: UploadThrew { cause } (whatever the screen's upload threw)
- Consumers: Each screen that passes onUpload to FileUpload (catalog/web UploadStep; not counted further).
- Needs the clear value: Debugging a failed upload.
- Sinks: A browser log line through the page runtime's logger, printing the thrown cause. That cause may include the file name or contents. Whether the page runtime ships browser logs to the server: not checked.
- Reader's suggestion: Log the tag only, or Redacted.make(cause). File names (file.name, shown at lines 1220 and 1282) are shown on screen legitimately.
- Cost: small

### 22. Stepper validation failed -> Effect.logDebug(..., failure)

- Kind: other
- Declared at: packages/foundation/ui-system/ui/src/components/stepper.tsx:454
- Held as: Cause.UnknownError wrapping what a step validator threw
- Consumers: Screens that use Stepper with onValidate (not counted).
- Needs the clear value: Debugging.
- Sinks: A Debug browser log of the full failure. A validator over a step's typed values could throw with a value in its message.
- Reader's suggestion: Log the tag only.
- Cost: small

### 23. BrowserStorage.write(text) / sharedStorage / tabStorage / localStore

- Kind: file-content
- Declared at: packages/foundation/browser/browser/src/Storage.browser.ts:23-41,62-89
- Held as: plain string
- Consumers: 10 files (rg -l). They include review/SavedProgress/SavedFile.browser.ts and review/Kept (saved progress: the person's file and decisions), catalog/web reviewActStorage and Notices, access/web Session.browser.ts (flags and a random uuid only, lines 60-92) and Theme.atoms.
- Needs the clear value: Saved progress must survive a refresh (useSavedProgress, a CLAUDE.md rule).
- Sinks: localStorage and sessionStorage, readable by any script on the origin and kept after sign-out unless erased. File rows are stored there by review (outside this area).
- Reader's suggestion: Not a Redacted case: Redacted cannot cross into storage text. Instead, ask whether saved progress is erased on sign-out. Not checked here.
- Cost: n/a

### 24. cache folder from XDG_CACHE_HOME / HOME; JAVA_HOME

- Kind: os-path
- Declared at: packages/ontology/src/ReasonMachine.service.ts:84-93,168-183
- Held as: Config.schema(S.String, ...) plain string, then path.resolve
- Consumers: The jar path, the fetch staging folder and the Java probes in ReasonMachine.service.ts (about 10 uses).
- Needs the clear value: Spawning java and writing the jar need real paths.
- Sinks: They flow into JavaNotPinned.found, MachineNotRead.cause and WorkFileNotWritten.cause (Formatter.format of a PlatformError containing the path) and Stopped.reason. All are printed to stderr by Reason.command.ts:31,51 and Ending.rules.ts:51. A home directory therefore appears in a local terminal or a CI log.
- Reader's suggestion: Keep the clear value for the spawn. Print paths relative to $HOME ('~/.cache/...') or to the repository at the error-sentence boundary (Reason.service.ts:873-887). Wrapping the Config in Config.redacted would make the sentences say <redacted> where the person needs to act.
- Cost: small

### 25. JavaNotPinned.found

- Kind: os-path; traced leak
- Declared at: packages/ontology/src/Reason.service.ts:270-279
- Held as: S.Array(S.String): each probed java path with what answered
- Consumers: refusalSentence (Reason.service.ts:873-874), 1 consumer.
- Needs the clear value: The developer must see where the tool looked in order to install Java or set JAVA_HOME.
- Sinks: Console.error in Reason.command.ts:31,51. This prints absolute paths such as JAVA_HOME and the vendor folder under the home directory.
- Reader's suggestion: Shorten the home prefix to '~' in the sentence. Do not wrap: the clear text is the error's purpose.
- Cost: small

### 26. MachineNotRead.cause / WorkFileNotWritten.cause (S.Defect)

- Kind: os-path
- Declared at: packages/ontology/src/Reason.service.ts:418-460 (cause: S.Defect({ includeStack: false }))
- Held as: S.Defect holding a PlatformError
- Consumers: refusalSentence lines 882-885.
- Needs the clear value: Saying which file could not be read or written.
- Sinks: Formatter.format(refusal.cause) at Reason.service.ts:883,885, then Console.error. PlatformError renders pathOrDescriptor, an absolute path under the temporary folder or the cache folder.
- Reader's suggestion: Same as above: make the path relative or use '~' when building the sentence.
- Cost: small

### 27. ProcessResult Stopped.reason (String(refused) / String(error))

- Kind: os-path
- Declared at: packages/ontology/src/ReasonMachine.service.ts:117,133
- Held as: plain string from String(platform error)
- Consumers: RunRefused or the Stopped handling in Reason.service.ts; printed through refusalSentence.
- Needs the clear value: Saying why java did not start.
- Sinks: stderr. A spawn PlatformError carries the command path and the cwd.
- Reader's suggestion: Make the paths relative when building the sentence.
- Cost: small

### 28. RunRefused.output

- Kind: os-path
- Declared at: packages/ontology/src/Reason.service.ts:359-365
- Held as: S.String: what ROBOT printed
- Consumers: refusalSentence line 879.
- Needs the clear value: ROBOT's own diagnosis.
- Sinks: stderr. ROBOT echoes the paths of the temporary work files (run.ttl, profile.txt under the work folder, ReasonMachine.service.ts:250-251).
- Reader's suggestion: Leave it. Optionally replace the work-folder prefix with '<work>'.
- Cost: small

### 29. endingText (Cause.pretty to stderr)

- Kind: other
- Declared at: packages/ontology/src/Ending.rules.ts:37-51
- Held as: Cause<unknown> printed with Cause.pretty
- Consumers: The ontology CLI's bin.main.ts (1).
- Needs the clear value: A developer CLI's last word on a bug.
- Sinks: Console.error of the whole cause, including messages (paths, a SchemaError's 'got <input>' over robot.lock.json, Reason.service.ts:887 String(refusal)).
- Reader's suggestion: No Redacted change. This is a local developer tool; note it as accepted.
- Cost: none

### 30. Designation ('name' | 'email') in the vocabulary model

- Kind: other
- Declared at: packages/foundation/modeling/vocabulary/src/Model.schema.ts:545-553,595-598
- Held as: LiteralKit(['name','email']) on a datatype property
- Consumers: 7 kernel terms declare designation email or name (packages/kernel/src/Terms.vocab.ts:693,702,710,767,783,791,799).
- Needs the clear value: n/a. This is metadata, not a value.
- Sinks: none
- Reader's suggestion: A ready hook for the goal: a law or test that every record field whose vocabulary term has designation 'email' or 'name' is declared with S.Redacted or S.RedactedFromValue (or is listed as an exception), so the vocabulary, not memory, says what is sensitive.
- Cost: medium: a new check over the term-to-field mapping.

## Tensions

- Logging.ts:195 states that schema errors never print the value. Effect 4.2.0's SchemaError.message (Schema.ts:1232) uses the default formatter, which appends ', got <input>' (SchemaIssue.ts:1329). The repository's recorded claim is therefore false today. Redacted schemas fix it only for the fields that are wrapped; a leafHook formatter in the reporter would fix it for all of them.
- Benjamin's span vocabulary (2026-11-29, Keys.vocab.ts:17-30) puts actor.id and organization.id on every span and log line, and refusedLine writes path parameters such as member ids. Treating person ids as sensitive would reverse that recorded decision, so it is his call.
- CLAUDE.md product rules need the clear value of every file cell: before/after normalization shown on screen, keys normalised and compared, totals, and saved progress in localStorage ('a refresh loses nothing'). Wrapping CsvCell or XLSX cell text in Redacted fights all of that, and Redacted cannot be written to storage text. File content has to be protected at the formatter and log boundary, not by type.
- The table search lives in the address (use-data-table.ts, urlState) so a refresh restores the view, which is a product behaviour. Keeping a person's typed search, for example an email on the People page, out of URLs and request logs conflicts with it.
- ListTable column values are typed string | number, and searchTextOf turns anything else into "". A Redacted email would show as '<redacted>' if String()'d, and silently drop out of search if passed through. Screens must unwrap at the column, so the goal needs a sanctioned-unwrap rule rather than a law that bans Redacted.value.
- defectDiagnostics.ts and Errors.ts are vendored from beep-effect with a hash check ('Do not edit'). Any redaction change there goes upstream first.
- Ontology CLI errors exist to tell the developer which path failed (JAVA_HOME, cache folder, temporary folder). Config.redacted or Redacted paths would print '<redacted>' where the person must act. Shortening to '~' or making paths relative at the sentence is the workable form.
- S.Redacted(S.String) does not encode to a JSON string the way S.String does; S.RedactedFromValue decodes plain text into a Redacted. How either behaves over the HTTP contract to the browser, where emails must be shown, was not checked here. Better Auth also needs the clear password and email.

## Not checked

- packages/foundation/ui-system/ui: 160 files. I searched it by keyword (console, Effect.log*, JSON.stringify, String(), password, email, search, storage) and read only the hits. Its other components were not read one by one.
- Whether the page runtime (browser) ships Effect log lines or spans to the server. If it does, the file-upload and stepper log sites become server sinks.
- Cloudflare Workers' own request and invocation logs: whether they record full URLs, which would include the ?search= query.
- Which error classes outside this area declare ErrorReporter attributes, and what those attributes hold.
- Whether any caller of fieldCodec, or any form submit path, logs a SchemaError raw.
- The encoding of S.Redacted and S.RedactedFromValue through HttpApi JSON and Drizzle/D1. Left to the contract, host and driver areas.
- packages/foundation/modeling/identity (Id.ts, Iri.ts, Term.ts, Vocab.ts): read only by export list. They are schema identifiers and IRIs, not person ids. Not read in depth.
- packages/foundation/primitive/types, typing/unsafe-assert and testing/test-throw: read. They print nothing; the console.log calls in types/index.ts and utils/thunk.ts are doc-comment examples only.
- packages/ontology fixtures, generated and ledgers: not read for content. They are the published sample and generated Turtle.
- Test snapshots: none in this area (no toMatchSnapshot or toMatchInlineSnapshot).
- Nothing was dropped against the 45-site cap. Sites left out as not sensitive: Logging LOG_LEVEL/LOG_FORMAT config, use-data-table.ts:266,275 dev warnings that print column ids, browser Window.platform (only feeds a Mac shortcut check), ontology Write.command.ts:43 (a relative output path), and LiftRefused, WriteRefused and TurtleRefused reasons (vocabulary text, not personal data).
