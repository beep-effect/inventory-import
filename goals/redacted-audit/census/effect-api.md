---
type: Reference
title: "What effect/Redacted does, read in the source"
description: What Redacted and the redacted schemas hide, encode and compare in effect 4.2.0, each claim with the line it was read at, and four ways to hold an email.
about: goals/redacted-audit
---

# What effect/Redacted does, read in the source

Read on 2026-12-03 in the installed effect 4.2.0 and the reference checkout.

## Facts

- Paths: 'effect/src/...' below means node_modules/effect/src (effect 4.2.0). The reference checkout ~/YeeBois/references/effect/effect is also 4.2.0 (HEAD 07c9262e73, 2026-12-03), and its Redacted.ts and the Schema.ts 'Redacted schemas' section are byte-identical to the installed ones (diff run).
  Evidence: node_modules/effect/package.json "version": "4.2.0"; references/effect/effect/packages/effect/package.json "version": "4.2.0"
- The clear value is never a property of the wrapper. Redacted.make keeps it in a module-level WeakMap, so spreading, Object.keys, structuredClone, devtools property views and Reflect.ownKeys cannot reach it. Only `label` is an own property, and only when it is truthy.
  Evidence: effect/src/internal/redacted.ts:4 `export const redactedRegistry = new WeakMap<Redacted.Redacted<any>, any>()`; Redacted.ts:195-199 `if (options?.label) { self.label = options.label } redacted.redactedRegistry.set(self, value)`
- toString, template literals and String() give `<redacted>` or `<redacted:LABEL>`. JSON.stringify gives the same placeholder as a JSON string, because toJSON returns toString(). Node util.inspect (console.log in Node and workerd) calls NodeInspectSymbol, which returns this.toJSON(), so it also prints the placeholder.
  Evidence: Redacted.ts:209-214 `toJSON() { return this.toString() }, toString() { return `<redacted${isString(this.label) ? ":" + this.label : ""}>` }`; internal/core.ts:77-79 PipeInspectableProto `[NodeInspectSymbol]() { return this.toJSON() }`
- Effect's logging never opens a Redacted. defaultLogger hands the message objects to console.log, where Node inspect applies. formatSimple and formatLogFmt use Formatter.format, which calls a custom toString. formatJson and structured output use structuredMessage, then Inspectable.toJson, then toJSON. Effect has no field-name or pattern redaction in Logger: an email held as a plain string is printed as is.
  Evidence: internal/effect.ts:7098-7116 defaultLogger `log(`[...]`, ...message_)`; Formatter.ts:169-176 calls `safeToString(v)` when toString is not Object.prototype's; internal/effect.ts:6826-6834 structuredMessage -> toJson; Inspectable.ts:158-166 toJson calls input.toJSON(); `rg -i redact Logger.ts` = no hits
- Span attributes: OTLP turns any non-primitive attribute value into a string with Formatter.format, so a Redacted attribute is exported as `<redacted:LABEL>`. A plain-string attribute is exported verbatim.
  Evidence: observability/OtlpResource.ts:198-236 unknownToAttributeValue: `case "string": return { stringValue: value }` ... `default: return { stringValue: format(value) }`
- Effect.fn and Effect.fnUntraced do not record function arguments on spans: a search for argument capture in effect.ts and Effect.ts found nothing. effect/sql spans carry db.query.text, the compiled SQL with placeholders, never the bound params.
  Evidence: sql/Statement.ts:1545 `span.attribute(ATTR_DB_QUERY_TEXT, sql)`; :1743 `compiled.map(([sql]) => sql).join("; ")`; rg captureArgs|code.function.args = no hits
- HttpMiddleware's server tracer records the raw user agent and the client IP on every sampled span. Effect redacts only these header names by default: authorization, cookie, set-cookie and x-api-key. The default query-parameter redaction list covers only cloud signature names, nothing for emails.
  Evidence: http/HttpMiddleware.ts:369 `span.attribute("user_agent.original", request.headers["user-agent"])`, :373 `span.attribute("client.address", request.remoteAddress.value)`; http/Headers.ts:724-733 CurrentRedactedNames default ["authorization","cookie","set-cookie","x-api-key"]; http/UrlParams.ts:884-895 default ["X-Amz-Signature","X-Amz-Credential","X-Amz-Security-Token","AWSAccessKeyId","Signature","sig","X-Goog-Signature"]
- HttpApi redacts path params, query fields and headers whose schema holds a Redacted automatically, in server spans and in HttpMiddleware.logger route logs, without listing them. The HttpApi.RedactedNames annotation adds names that are only sometimes secret. Request and response bodies are not span attributes. The docs say user_agent.original and span error messages are recorded as they are.
  Evidence: http-api/HttpApi.ts:605 `// Fields whose schema holds a `Redacted` are redacted without being listed.`; http-api/internal/redactedKeys.ts:26 `?.id === "effect/schema/Redacted"`; HttpApi.ts:490-546 RedactedNames docs incl. :515 'user_agent.original and the messages of span errors are recorded as is'; reference test packages/effect/test/httpapi/HttpApiBuilder.test.ts:2253 'redacts Redacted path, query and header fields in server spans and route logs without listing them'
- A failed decode does NOT put the rejected input into the issue by default. IssueNode keeps `input` only when the ParseOptions set reportInput: true (default false). SchemaError.message (defaultFormatter) prints `Expected X, got <input>` only when the input was kept. Custom `message` annotations are not sanitized. Running rg reportInput over this repo's *.ts and *.tsx finds 0 uses.
  Evidence: SchemaIssue.ts:171-175 `if (options?.reportInput === true && input !== InternalParser.missing) { this.input = input }`; SchemaAST.ts:497 and :590-598 `reportInput ... @default false`; SchemaIssue.ts:1318-1330 getExpectedMessage; Schema.ts:1232-1234 SchemaError `get message() { return SchemaIssue.defaultFormatter(this.issue) }`
- When the inner schema of S.Redacted rejects the value, the issue it builds names only the wrapper: InvalidValue(undefined, input), where input is the Redacted, so even reportInput prints `<redacted>`. S.RedactedFromValue(X) is different: it runs X on the RAW encoded value before wrapping, so with reportInput: true a failed email check reports the clear string.
  Evidence: Schema.ts:16844-16853 onFailure -> `new SchemaIssue.InvalidValue(undefined, input, poptions)` under Pointer(["value"]); Schema.ts:16911-16925 RedactedFromValue = decodeTo(Redacted(toType(value)), {...})(value), so `value` decodes first
- A Cause pretty-print shows error.message, otherwise toString, otherwise formatJson, and copies the error's own keys onto the printed Error. A Redacted field therefore prints as the placeholder, but any message or reason string that already holds the clear value is printed. TaggedError.toJSON spreads its fields, so a Redacted field survives as a Redacted and JSON.stringify prints the placeholder.
  Evidence: internal/effect.ts:375 `new globalThis.Error(causePrettyMessage(original)...)`, :392-395 copies own keys, :407-421 causePrettyMessage; internal/core.ts:731-733 Error toJSON `{ ...plainArgs, ...this }`; Schema.ts:17676-17677 Class toString `${identifier}(${format({ ...this })})`
- Equality and hashing go by the inner value. Equal.equals(a, b) is true when both are Redacted and their inner values are Equal.equals. Hash.symbol hashes the inner value. The label is ignored by both. A Redacted<AccountEmail> therefore works as a key in HashMap, HashSet, MutableHashMap and MutableHashSet, and two Redacted emails compare without opening at the call site. Comparison is strict on the inner value, so a case-insensitive match needs a normalized inner value or Redacted.makeEquivalence with a case-folding Equivalence.
  Evidence: Redacted.ts:215-226 `[Hash.symbol]() { return Hash.hash(redactedRegistry.get(this)) }`, `[Equal.symbol](that) { return isRedacted(that) && Equal.equals(registry.get(this), registry.get(that)) }`; Redacted.ts:321-322 makeEquivalence
- S.Redacted gives an Equivalence: toEquivalence is Redacted.makeEquivalence over the inner schema's Equivalence. Schema.toEquivalence(AccountEmailRedacted) therefore compares by the inner schema.
  Evidence: Schema.ts:16882 `toEquivalence: ([value]) => Redacted_.makeEquivalence(value)`; Schema.ts:18034 `export function toEquivalence<T>(schema: Schema<T>)`
- What label does. Redacted.make({label}) stores it as an own property and shows it in toString as `<redacted:LABEL>`; Redacted.value's 'Unable to get redacted value with label: "L"' error names it. S.Redacted(X, {label}) also VALIDATES the label on decode, as Literal(label), so a Redacted made without that label (or with another one) fails to decode or construct. The JSON codec and the Arbitrary wrap new values with the label. S.RedactedFromValue(X, {label}) wraps decoded values with the label.
  Evidence: Redacted.ts:192-213; internal/redacted.ts:11-14; Schema.ts:16822-16836 decodeLabel = decodeUnknownEffect(Literal(label)) applied to input.label under Pointer(["label"]); :16873 `Redacted_.make(e, { label })`; :16917 RedactedFromValue decode `Redacted_.make(t, { label: options?.label })`
- Type and Encoded. S.Redacted(X) is a declaration whose Type is Redacted<X.Type> and whose Encoded is Redacted<X.Encoded>, so it expects a Redacted as input and S.encode returns a Redacted. S.RedactedFromValue(X) is decodeTo(Redacted(toType(X)))(X): its Type is Redacted<X.Type> and its Encoded is X.Encoded (the raw string). Under toCodecJson both put X's JSON encoding, the CLEAR value, on the wire, unless S.Redacted's disallowJsonEncode or RedactedFromValue's disallowEncode is set. disallowJsonEncode blocks only the JSON codec. disallowEncode blocks every encode of RedactedFromValue, and it also passes disallowJsonEncode to the inner Redacted.
  Evidence: Schema.ts:16778-16786 interface Redacted extends declareConstructor<Redacted_<S[Type]>, Redacted_<S[Encoded]>>; :16869-16881 toCodecJson link encode `disallowJsonEncode ? SchemaGetter.forbidden(...'Cannot serialize Redacted') : SchemaGetter.transform(Redacted_.value)`; :16894 `RedactedFromValue<S> extends decodeTo<Redacted<toType<S>>, S>`; :16911-16925 encode `disallowEncode ? forbidden('Cannot encode Redacted') : transform(Redacted_.value)`
- (a) HttpApi bodies, success and error values are encoded and decoded through Schema.toCodecJson. A Redacted field in the contract therefore travels as the clear string, and the typed client in the browser decodes it back into a Redacted, which the UI must open to show. With disallowJsonEncode or disallowEncode, the server cannot encode that response at all.
  Evidence: http/HttpBody.ts:381 `SchemaParser.encodeUnknownEffect(Schema.toCodecJson(schema))`; http/HttpIncomingMessage.ts:84-87 decode via toCodecJson; http-api/HttpApiEndpoint.ts:1731,1745 `Schema.toCodecJson(schema)`; HttpApiClient.ts:1551
- (b) D1 through effect/sql: SqlSchema runs Schema.encodeEffect(Request), the plain codec and not the JSON one, before `execute`. With Request = S.RedactedFromValue(AccountEmail), execute receives the clear string. With Request = S.Redacted(AccountEmail), execute receives a Redacted object. effect/sql's Statement has no Redacted handling, so the object would be bound as a parameter. Result rows decoded with RedactedFromValue come back wrapped. This repo's PeopleStore adapter already uses SqlSchema with `Request: AccountEmail`.
  Evidence: sql/SqlSchema.ts:42,95,130,164 `Schema.encodeEffect(options.Request)`; `rg -i redact sql/Statement.ts` = no hits; packages/access/host/src/PeopleStore.adapter.ts:16-17,78-80 `Request: AccountEmail, execute: (email) => sql`... lower(email) = ${email}``
- (c) Forms. Effect's own guidance (effect/ui, not used by this React app) keeps secrets as Schema.Redacted in the model, messages and command args, and compares two Redacted with Equal.equals without unwrapping. effect/ui treats a Redacted anywhere in component state as a reason to keep that state out of history and hydration. React and the atom form code in this repo were not checked.
  Evidence: effect/ai-docs/src/90_ui/06_forms/30_secret-fields.ts:1-38; effect/src/ui/internal/schemaRedact.ts:17; effect/src/ui/Validation.ts:19-41
- (d) Arbitrary. A Redacted declaration has no built-in Arbitrary link, so it falls back to its toCodecJson link: it generates the inner value and wraps it with the label. Property tests over S.Redacted or S.RedactedFromValue therefore work.
  Evidence: internal/arbitrary/schema.ts:1715-1763 compileDeclaration: no toCodecArbitrary, no builtInDeclarationLink -> `const getJson = ast.annotations?.toCodecJson ... link = jsonLink`
- Composition. S.RedactedFromValue(AccountEmail) has Type Redacted<string & Brand<"AccountEmail">> and Encoded string, because it is built on toType(value). A transformation inside the inner schema, such as SignUpEmail's Trim plus toLowerCase, runs on decode before wrapping and is undone on encode after Redacted.value. The result is an ordinary schema, so .annotate, S.annotateKey and pipe-able annotators apply to it, and custom annotation keys are allowed. beep-effect does exactly this: `S.RedactedFromValue(EmailString, { label: "Email" }).pipe($I.annoteSchema(...))`. That `$I.annoteSchema` from this repo's identity package accepts it was not compiled here.
  Evidence: Schema.ts:16911-16925; Schema.ts:19097 Annotations `readonly [x: string]: unknown`; Schema.ts:5370 brand; beep-effect packages/foundation/modeling/schema/src/internal/email.ts:119-121
- The Redacted module exports only isRedacted, make, value, wipeUnsafe and makeEquivalence. It has NO map, flatMap or other combinator, so mapping without opening means opening and re-wrapping (`Redacted.make(f(Redacted.value(r)), { label: r.label })`). wipeUnsafe deletes the WeakMap entry, after which Redacted.value throws a plain Error ('Unable to get redacted value[ with label: "L"]'). It does not zero memory and does not touch other references to the original value. There is no `wipe` or `unsafeWipe`.
  Evidence: Redacted.ts:163,192,251,290,321 (entire module read, 322 lines); Redacted.ts:264-266 'does not zero memory and does not affect other references'; internal/redacted.ts:7-16
- Settings: v4 names it Config.Redacted(name) (capital R; there is no Config.redacted). It is shorthand for Config.schema(Schema.Redacted(Schema.String), name) and has no label. To get a label or a branded inner value, use Config.schema(S.Redacted(X, { label }), name). Config.schema decodes through toCodecStringTree, so the environment string becomes a Redacted.
  Evidence: Config.ts:1884 'Shortcut for `Config.schema(Schema.Redacted(Schema.String), name)`', :1910-1911 `export function Redacted(name?: string) { return schema(Schema.Redacted(Schema.String), name) }`; Config.ts:1274-1275 `Schema.toCodecStringTree(codec)`
- Redactable (effect/Redactable) is a second, context-aware mechanism, distinct from Redacted. Formatter.format, formatJson and Inspectable.toJson all call `redact` first. Headers and UrlParams implement it, and that is how CurrentRedactedNames takes effect. A domain value could implement symbolRedactable to choose its own logged shape.
  Evidence: Redactable.ts:53,91-93,136-139; Formatter.ts:161-162 `if (symbolRedactable in v) output = recur(getRedacted(v), d)`; http/Headers.ts:89 `redact(this, Context.get(context, CurrentRedactedNames))`; http/UrlParams.ts:133-141
- Effect has no facility for redacting paths. PlatformError.SystemError.message embeds pathOrDescriptor, Node's FileSystem layer fills it with the path it was given, and the underlying ErrnoException kept as `cause` carries Node's own message with the path. effect/cli's Path primitive resolves every path flag or argument to ABSOLUTE (against cwd) and puts that absolute path into its failure strings.
  Evidence: PlatformError.ts:133-136 `${this._tag}: ${module}.${method}${pathOrDescriptor !== undefined ? ` (${pathOrDescriptor})` : ""}`; @effect/platform-node-shared/src/internal/utils.ts:48-55 `pathOrDescriptor: path ... cause: err`; effect/src/cli/Primitive.ts:516 `path.resolve(value)`, :526 `Path does not exist: ${absolutePath}`, :537,:540; cli/Prompt.ts:2356
- Test assertions are a trap. @effect/vitest's addEqualityTesters registers NO testers in 4.2.0, and assertSome and deepStrictEqual use node assert.deepStrictEqual. Both compare own enumerable properties, and a Redacted has none apart from label. As read from source (not run), expect(Redacted.make("a")).toEqual(Redacted.make("b")) and assertSome(o, Redacted.make("anything")) would pass vacuously. Use assertEquals (Equal.equals) or compare Redacted.value. Snapshots and pretty-format would show the placeholder or {label}, never the value.
  Evidence: @effect/vitest/src/internal/internal.ts:71-73 `V.expect.addEqualityTesters([])`; @effect/vitest/src/utils.ts:44-49 deepStrictEqual -> assert.deepStrictEqual; :283-288 assertSome; :89-92 assertEquals uses Equal.equals; repo example packages/infra/test/DeploymentConfig.test.ts:107-108 pairs assertSome(..., Redacted.make(...)) with an explicit Redacted.value check
- Repo baseline: 42 *.ts files mention Redacted, all of them secrets or keys (OpenRouter key, deploy secrets, sign-in secret, preview access emails). None of them covers an email, name, path or session value in the access packages. AccountEmail: 25 files, 83 references. SignUpEmail: 5 files, 31 references. Both are clear branded strings.
  Evidence: packages/drivers/openrouter/src/OpenRouter.schema.ts:151 `apiKey: S.Redacted(S.String)`; packages/infra/src/internal/deployment.ts:38-55 Config.Redacted; packages/infra/src/StagePlan.rules.ts:443-459 givenPreviewAccess (opens once, returns the Redacted, error carries no value); packages/access/contract/src/values/AccountEmail.value.ts:19-22; packages/access/domain/src/Session/values/SignUpEmail.value.ts:16-21

## Traps

- S.Redacted versus S.RedactedFromValue: S.Redacted(X)'s Encoded is Redacted<X.Encoded>, not a string. Used as a SqlSchema Request (which runs Schema.encodeEffect, SqlSchema.ts:42), it hands `execute` a Redacted object, and effect/sql binds it as the parameter because it never unwraps a Redacted. For D1 rows and form values use S.RedactedFromValue (Encoded = X.Encoded).
- Label validation: S.Redacted(X, { label: "L" }) rejects any Redacted whose .label is not exactly "L" (Schema.ts:16822-16836). Hand-made Redacted.make(x) values without the label fail construction and decoding. Labels are also ignored by Equal and Hash, so two values with different labels still compare equal.
- The JSON codec opens the value: under toCodecJson both redacted schemas encode the CLEAR value (Schema.ts:16879, :16923). Redacted protects against logging, not against the HTTP wire, localStorage persisted through a JSON codec, or an Activity row written through a JSON column.
- disallowJsonEncode and disallowEncode turn every attempt to encode into a hard failure ('Cannot serialize Redacted' or 'Cannot encode Redacted'). An HttpApi success or error schema with such a field cannot be sent at all.
- JSON.stringify of a struct holding a Redacted silently writes the string "<redacted:L>": anything persisted or round-tripped that way loses data instead of leaking it.
- reportInput: true (0 uses today) makes SchemaError.message print the rejected input. With S.RedactedFromValue(AccountEmail) the inner check runs on the RAW string, so a malformed email would appear in clear. Custom `message` annotations are never sanitized (SchemaAST.ts:590-596).
- Vacuous tests: node deepStrictEqual (assertSome, deepStrictEqual) and vitest toEqual compare own enumerable properties, and the value sits in a WeakMap, so two Redacted values holding different text compare equal. @effect/vitest 4.2.0's addEqualityTesters registers nothing. Use assertEquals (Equal.equals) or compare Redacted.value.
- There is no Redacted.map: each transformation opens and re-wraps, and forgetting `{ label: r.label }` drops the label, which then fails S.Redacted's label check downstream.
- Equality is strict on the inner value. AccountEmail is 'compared whatever its case', so a HashSet or Equal.equals of Redacted<AccountEmail> treats Ben@x and ben@x as different unless the inner value is normalized first (as SignUpEmail and EmailToFind do) or a case-folding Redacted.makeEquivalence is used.
- Redacted.value on a wiped value throws a plain global Error (internal/redacted.ts:11), which the repo's no-global-Error rule cannot see because it lives inside the library.
- Not covered by Effect at all: user_agent.original and client.address on server spans (HttpMiddleware.ts:369,373); absolute paths in PlatformError.SystemError.message and in effect/cli Path errors (PlatformError.ts:133-136, cli/Primitive.ts:516-540); any plain-string email or name in a message or reason field.
- HttpApi auto-redaction covers only path params, query fields and headers whose schema holds a Redacted. An email in a query string modelled as a plain string (for example a find-by-email GET) appears in url.full and url.query span attributes and in the HttpMiddleware.logger line.

## Ways to hold an email

### A. Redacted end to end, opened only at the screen and the SQL adapter (beep-effect's shape)

```ts
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
// clear brand stays, renamed, for the few places that must hold the text
export const AccountEmailText = S.String.check(S.isMaxLength(254), S.isPattern(/^[^\s@]+@[^\s@]+$/)).pipe(S.brand("AccountEmail"))
export const AccountEmail = S.RedactedFromValue(AccountEmailText, { label: "AccountEmail" }).pipe(
  $I.annoteSchema("AccountEmail", { description: "The email an account signs in with" }))
// Type: Redacted.Redacted<string & Brand<"AccountEmail">>; Encoded: string (wire + D1 column unchanged)
// SQL: SqlSchema.findOne({ Request: AccountEmail, Result, execute: (email /* clear string */) => sql`... lower(email) = ${email}` })
// screen: Redacted.value(person.email)   compare: Equal.equals(a, b) / S.toEquivalence(AccountEmail)
```

Gives: Every log, span, Cause, toString, JSON.stringify and snapshot shows <redacted:AccountEmail> by construction. HttpApi redacts the field automatically if it ever sits in a query, path or header. Encoded stays a string, so the HTTP wire format, the D1 columns and SqlSchema adapters are unchanged. Equal, Hash, HashSet and HashMap keys still work. Arbitrary still works.

Costs: All 83 AccountEmail references change type. Every display, comparison by hand and string operation must call Redacted.value, and the browser gets a Redacted out of the typed client too, so React must open it before rendering. The email still travels in clear JSON, so this guards against logging, not against the network. Any hand-made value must carry the exact label or S.Redacted's label check rejects it (beep-effect CogneeClient.ts:60-61 shows the extra ceremony). Tests that use toEqual, deepStrictEqual or assertSome on Redacted become vacuous. Never use S.Redacted in place of RedactedFromValue in a SqlSchema Request, or a Redacted object gets bound as the parameter.

### B. Redacted on the server side only; the contract and browser stay clear

```ts
// contract (shared with the browser): unchanged, clear brand
export const AccountEmail = S.String.check(...).pipe(S.brand("AccountEmail"), $I.annoteSchema(...))
// domain/host only
export const HeldEmail = S.RedactedFromValue(AccountEmail, { label: "AccountEmail" })
export type HeldEmail = typeof HeldEmail.Type
const hold = (email: AccountEmail): HeldEmail => Redacted.make(email, { label: "AccountEmail" })
// handler boundary: handlers.handle("add", ({ payload }) => people.add({ ...payload, email: hold(payload.email) }))
// ports, errors, Activity, logs take HeldEmail; SqlSchema Request: HeldEmail -> clear string at execute
```

Gives: The screen code and the atoms need no change. Server logs, spans, Causes and errors cannot print the email. The server is where telemetry and D1 live, so that is where the risk is. Opening happens in two named places: the SQL adapter, by encoding, and the response mapper.

Costs: Two types for one concept, with a conversion at every handler, plus a reverse Redacted.value wherever a server result goes back to the browser in the contract's clear type. Errors declared in the contract and sent to the browser still carry the email in clear, so they need their own rule. Browser-side logging and telemetry stay unprotected. The boundary is a habit, not a type: a handler that forgets hold() still compiles if the port accepts AccountEmail.

### C. Clear brand plus a 'sensitive' annotation and a law that keeps it out of sinks

```ts
export const AccountEmail = S.String.check(...).pipe(
  S.brand("AccountEmail"),
  S.annotate({ "~inventory/sensitive": "pii" }),   // custom keys allowed: Schema.ts:19097
  $I.annoteSchema("AccountEmail", { description: "..." }))
// law (an effect/cli check command): walk every S.TaggedError / Activity / log-annotation schema AST;
// refuse a field whose Schema.resolveAnnotations(field)?.["~inventory/sensitive"] is set unless wrapped in S.Redacted;
// refuse reportInput: true; refuse Effect.log*/annotateCurrentSpan args typed with a sensitive brand (type-aware lint)
```

Gives: No change to types at the 83 call sites, the browser or the SQL adapters. One annotation then marks every sensitive kind the census finds (emails, names, paths, typed text), and the check names each sink that holds one. Errors that need the value can declare S.Redacted fields one at a time.

Costs: Protection is only as good as the law's coverage. Template literals, String() and message strings built with an email are hard to catch statically and need a type-aware lint. A missed sink leaks silently, where option A would print <redacted>. It means new tooling to build and keep current, and the annotation does not survive into a plain `string` once a value is widened.

### D. Hybrid: clear in values and on screen, Redacted in every shape that reaches a sink

```ts
// values, ports, contract payloads: clear AccountEmail (unchanged)
// shapes that are logged, traced or recorded hold it redacted:
export class PersonNotFound extends S.TaggedError<PersonNotFound>()("PersonNotFound", {
  email: S.RedactedFromValue(AccountEmail, { label: "AccountEmail" })   // JSON wire: clear string; in Cause/log: <redacted>
}) {}
// log annotations and span attributes: Effect.annotateLogs({ email: Redacted.make(email, { label: "AccountEmail" }) })
// paths in tooling errors: S.RedactedFromValue(S.String, { label: "path" }) on the error field; never in message text
```

Gives: Most of the safety of option A where leaks actually happen (errors, Cause pretty-prints, logs, spans, Activity), with no change to the screens, the atoms or the SQL adapters. It is easy to state as a law: every TaggedError or Activity field typed with a sensitive brand must be redacted. That is checkable with the same AST walk as option C.

Costs: A value is redacted in some places and clear in others, so reviewers must know which shapes count as sinks. Hand-built `message` and `reason` strings and template literals can still embed the clear value. If such an error is part of the HttpApi contract, the browser still receives the clear value unless disallowEncode is set, and setting it makes the server unable to encode that error at all. A Redacted error field built without the label fails construction.

## How beep-effect and Effect use it

- beep-effect checkout: ~/YeeBois/projects/beep-effect (HEAD 4a5f45aff3e, branch chore/deps-update-12-3-26). The path ~/YeeBois/beep-effect does not exist.
- beep-effect email: packages/foundation/modeling/schema/src/internal/email.ts:37-40 NormalizedString (NonEmptyString + trim + toLowerCase), :44-50 filter group with fixed messages that do not echo the input, :74-78 `EmailString` = clear brand "Email", :119-121 `Email = S.RedactedFromValue(EmailString, { label: "Email" }).pipe($I.annoteSchema("Email", ...))`. Both are re-exported from packages/foundation/modeling/schema/src/Email.ts:33,76.
- beep-effect usage: about 20 files import the CLEAR EmailString (law-practice MailTagging, technical-drawing, cli Drawings), and only one source file uses the redacted Email: packages/tooling/tool/cli/src/commands/Research/internal/CogneeClient.ts:19,60-61 (`Email.make(Redacted.make(EmailString.make(...), { label: "Email" }))`, where the label is passed by hand), :198,:237,:255 (`Config.schema(Email, ...)`). So in practice beep-effect keeps emails clear almost everywhere.
- beep-effect secrets: S.Redacted(S.String) for credentials (packages/drivers/pacer/src/Pacer.config.ts:109 password, opened at PacerAuth.service.ts:81; drivers/github/src/GitHubApp.ts:134 privateKey; drivers/github-actions/src/BlobStore.ts:231 secretAccessKey; foundation/modeling/npm-spec/src/RegistryCredential.ts:66 token). S.RedactedFromValue with labels on wire tokens (tooling/tool/cli/src/commands/Accounts/Accounts.wire.schemas.ts:58,61,110,971). Config.Redacted for API keys (drivers/openai/src/OpenAi.service.ts:48; drivers/firecrawl/src/Firecrawl.service.ts:200). A database URL goes through Config.Redacted (epistemic/server/scripts/retention-report.ts:24). In total 114 non-test S.Redacted, S.RedactedFromValue or Config.Redacted sites.
- beep-effect paths: no Redacted path type was found. Paths are kept out of telemetry by catalog policy instead: documents/server/src/aggregates/Sync/VaultSync.instruments.ts:10 'D17 redaction rules: no key carries a path, a name, evidence, a digest or a cursor', and the tiers come from foundation/capability/observability/src/catalog/Catalog.literals.ts:39 `TelemetryTier = LiteralKit(["shape-only", "standard", "dev-verbose"])`. tooling/infra/ci-runners/src/CheckedDeploy.ts:385-392 deliberately opens every Redacted under a declared value, as `<path>=<value>`, for a deploy digest.
- Effect itself: HttpClientRequest bearer and basic auth accept a Redacted, 'sent unwrapped and stays redacted in inspection, errors and spans' (http/HttpClientRequest.ts:954-1058). UrlParams values may be Redacted (http/UrlParams.ts:38-51). HttpApi auto-redacts Redacted path, query and header fields (http-api/HttpApi.ts:605). The effect/ui forms guide keeps passwords as Schema.Redacted and compares them with Equal.equals (ai-docs/src/90_ui/06_forms/30_secret-fields.ts:11-37). The migration guide says v3 Schema.Redacted is now RedactedFromValue and v4 Schema.Redacted is the former RedactedFromSelf (references/effect/effect/migration/v3-to-v4.md:14916-14918; migration/schema.md:32,140).
- This repo already follows the pattern for secrets: packages/drivers/openrouter/src/OpenRouter.schema.ts:151 and OpenRouter.config.ts:59-62 (S.Redacted around a key-text check); packages/infra/src/internal/deployment.ts:38-55 (Config.Redacted plus a non-blank filter that opens once); packages/infra/src/StagePlan.rules.ts:443-459 (opens the preview-access emails once to validate them and returns the Redacted; the error MissingPreviewAccess at :362-375 carries stage, variable and reason, never the value).

## Not checked

- How React renders a Redacted placed directly as a child (likely a throw or the placeholder), and whether the app's atoms and useSavedProgress persist state through a JSON codec, which would write the clear value or the placeholder.
- Whether this repo installs Effect's HttpMiddleware tracer or logger, an OTLP exporter, or its own telemetry layer. Which of the span and log sinks above are live in production was therefore not checked.
- Whether @effect/sql-d1 throws, stringifies or binds "<redacted>" when handed a Redacted parameter. Only effect/sql's Statement was read, and it has no Redacted handling.
- That `$I.annoteSchema(...)` from this repo's identity package type-checks on a RedactedFromValue or decodeTo schema. The sketches were checked against effect's signatures only; nothing was compiled.
- Whether Schema class constructors (`new X(...)` / `X.make`) run the S.Redacted label check by default in 4.2.0. The label check in the declaration parser was read, but the constructor validation path was not traced.
- The vacuous-equality behaviour of node assert.deepStrictEqual and vitest toEqual on Redacted values was inferred from the source; no test was run.
- Better Auth's own logging of emails, tokens, cookies and IP addresses, and Cloudflare Workers' default request logs.
- The full per-site repo census (every email, name, token, path, IP, free text and row-content site with its sinks). Only AccountEmail and SignUpEmail counts and the existing Redacted uses were taken here.
- Schema.toFormatter output for Redacted (its docs say it 'will return the label'), and JSON Schema / OpenAPI output for Redacted fields.
