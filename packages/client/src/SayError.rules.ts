/**
 * The one place a failure becomes words for the person: what went wrong and what to do next. The rule this file
 * protects: the screen never shows a status code, a stack, a URL or a provider's own text. Those go to the console,
 * once per failure, for whoever is debugging; the person reads a sentence. Every screen calls `sayError`, so a new
 * kind of failure needs wording in only one place. The app installs its reporter and model sentences at startup.
 * `toastError` presents the same wording in a toast.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Headers from "effect/http/Headers"
import * as HttpClientError from "effect/http/HttpClientError"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as Socket from "effect/socket/Socket"

import * as English from "@beep/locale/English"
import { RequestRejected } from "@beep/locale/RequestValidation"
import type { WordsShape } from "@beep/locale/Words"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { AccessReason, Forbidden, NotSignedIn, NotSignedInCause, accessReasons } from "@inventory/kernel/AccessError"
import { TraceId, referenceHeader } from "@inventory/kernel/Ids"
import { StorageUnavailable, storageSteps } from "@inventory/kernel/Storage"

import { ChunkNotLoaded } from "./Chunk.browser.ts"
import { ConsistencyTimeout } from "./ConsistencyTimeout.schema.ts"
import { FailureText, failures } from "./Failure.catalog.ts"
import { FileMoved } from "./File.browser.ts"
import { additionalIssues, locatedIssueFor, moreRequestIssues, sayLocatedIssue } from "./RequestIssue.catalog.ts"
import type { RefusalWords } from "./SayError.runtime.ts"
import { installedRefusals, installedReporting, installedTroubles } from "./SayError.runtime.ts"
import { HttpStatusKind, ReadableFieldKey, ServerStatus, TooManyStatus } from "./SayError.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A failure as the person reads it: a short title, an explanation, and the separate problems when there are several.
 *
 * @category models
 */
export type Said = {
  readonly title: string
  readonly sentence: string
  /** One sentence per problem, all at once, when a request or a file had several. */
  readonly problems: ReadonlyArray<string>
  /**
   * The reference of a failure on our side, the trace id a person can quote (decision "the reference is the trace
   * id"): shown on a line of its own under the sentence (`referenceLine`). None for every other failure.
   */
  readonly reference: O.Option<TraceId>
}

/**
 * Field labels and reader-specific wording supplied by the screen reporting a failure.
 *
 * @category models
 */
export type FailureOptions = {
  readonly fields: R.ReadonlyRecord<string, string>
  readonly reader?: WordsShape | undefined
  readonly refusal?: ((error: unknown) => O.Option<RefusalWords>) | undefined
}

/**
 * Render with the reader supplied by the screen, using English for existing callers without reader settings.
 *
 * @category combinators
 */
export const renderForReader =
  <A>(render: (reader: WordsShape) => A) =>
  (options: Pick<FailureOptions, "reader">): A =>
    O.match(O.fromUndefinedOr(options.reader), { onNone: () => render(English.words), onSome: render })

/**
 * The line a failure's reference is shown on, under its sentence: the word and the whole id, as the Activity page
 * prints it. None for a failure that has no reference.
 *
 * **Example** (Showing a reference the person can quote)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { referenceLine } from "@inventory/client/SayError.rules"
 * import { TraceId } from "@inventory/kernel/Ids"
 *
 * const id = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
 * O.getOrNull(referenceLine({ title: "Request failed", sentence: "Quote this reference.", problems: [], reference: O.some(id) }))
 * // => "Reference 7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c"
 * ```
 *
 * @category formatting
 */
export const readerReferenceLine =
  (reader: WordsShape) =>
  (said: Said): O.Option<string> =>
    O.map(said.reference, (id) => reader.say(FailureText.cases.Reference.make({ id }), failures))

/**
 * The English reference line for callers without reader settings.
 *
 * @category formatting
 */
export const referenceLine = readerReferenceLine(English.words)

/**
 * The title of a refusal for a role that is too low, in the reader's language. A context that says such a refusal in
 * its own sentence gives it this title, so every screen names it alike.
 *
 * **Example** (Titling a refusal of a role)
 *
 * ```ts
 * import * as English from "@beep/locale/English"
 * import { roleRefusedTitle } from "@inventory/client/SayError.rules"
 *
 * roleRefusedTitle(English.words)
 * // => "Your role does not allow this"
 * ```
 *
 * @category formatting
 */
export const roleRefusedTitle = (reader: WordsShape): string =>
  reader.say(FailureText.cases.RoleTitle.make({}), failures)

const troubleSentence =
  (reader: WordsShape) =>
  (kind: string): string => {
    const sentences = installedTroubles(reader)
    return R.get(sentences, kind).pipe(
      O.orElse(() => R.get(sentences, "down")),
      O.match({
        onNone: () => reader.say(FailureText.cases.ModelDown.make({}), failures),
        onSome: (sentence) => sentence
      })
    )
  }

// The failures of other packages said here by their shape: this package holds no contract, so each is its schema's
// shape, checked whole (its tag and every field read from it), never a tag looked at alone. The API's own problem
// documents are Effect's classes, checked by class.
class ModelTrouble extends S.Opaque<ModelTrouble, { readonly brand: unique symbol }>()(
  S.TaggedStruct("AiUnavailable", { kind: S.String }).pipe(
    $I.annotate("ModelTrouble", { description: "A model refusal with the kind of trouble it encountered." })
  )
) {}
class DraftBusy extends S.Opaque<DraftBusy, { readonly brand: unique symbol }>()(
  S.TaggedStruct("DraftBusy", {}).pipe(
    $I.annotate("DraftBusy", { description: "A request refused because the draft is busy." })
  )
) {}
class FileProblem extends S.Opaque<FileProblem, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileProblem", { problem: S.String, todo: S.String }).pipe(
    $I.annotate("FileProblem", { description: "A file problem with the action the reader can take." })
  )
) {}
class ReadFailed extends S.Opaque<ReadFailed, { readonly brand: unique symbol }>()(
  S.TaggedStruct("ReadFailed", { message: S.String }).pipe(
    $I.annotate("ReadFailed", { description: "A failed read with the message that explains it." })
  )
) {}
/**
 * A defect as it travels to `sayError`: the whole cause, kept for the console, under a tag of its own so it is said
 * in the server error's words and never mistaken for a refusal. Made only by `failureOf`.
 */
class Unexpected extends S.Opaque<Unexpected, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Unexpected", {
    // Page-internal, never sent: the stack is kept (decision "stack inside, none to the browser").
    cause: S.Cause(S.Unknown, S.Defect({ includeStack: true })).annotateKey({
      description: "The whole cause the defect came in"
    })
  }).pipe($I.annotate("Unexpected", { description: "A defect met in the browser, with the cause it came in." }))
) {
  static readonly is = S.is(this)
}
class FileNotKept extends S.Opaque<FileNotKept, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileNotKept", {}).pipe(
    $I.annotate("FileNotKept", { description: "The browser could not keep or read the chosen file." })
  )
) {}

/**
 * The failures said first, each by its tag: the kernel's refusals and the page's own failures that have words of their
 * own. The API's problem documents are said beside them, by class (`problemSaid`), and a model's refusal after both,
 * in its web package's words.
 */
const KnownFailure = S.Union([
  NotSignedIn,
  Forbidden,
  StorageUnavailable,
  ModelTrouble,
  DraftBusy,
  ConsistencyTimeout,
  ChunkNotLoaded,
  FileMoved
]).pipe(
  S.annotate({ description: "A failure said first, by its tag." }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The page's own failures said last, each by its tag: a defect met in the browser, and the reader's failures. */
const PageFailure = S.Union([Unexpected, FileProblem, ReadFailed, FileNotKept]).pipe(
  S.annotate({ description: "A failure of the page's own, said by its tag." }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const NonblankReason = S.String.check(S.isPattern(/\S/))
  .annotate({
    description: "A failure's sentence for the person, preserving its original whitespace when nonblank."
  })
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )
// Read by `hasProperty`, not a struct: an array or a function can carry a reason too, and a struct refuses both.
const reasonOf =
  (reader: WordsShape) =>
  (error: unknown): O.Option<string> =>
    P.hasProperty(error, "detail") && AccessReason.is(error.detail)
      ? O.some(reader.say(error.detail, accessReasons))
      : P.hasProperty(error, "reason")
        ? FailureText.guards.MissingImport(error.reason)
          ? O.some(reader.say(error.reason, failures))
          : O.liftPredicate(error.reason, NonblankReason.is)
        : O.none()

const ProblemLabel = S.String.pipe(
  S.decode(SchemaTransformation.capitalize()),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The sentence of one problem of a refused request, by the path the server gave it: `fields` names the screen's
 * fields in its own words (`{ action: "Action" }`), and a field it does not name is said from its key. It says the
 * problem only: the failure is said, and logged, once, by `sayError`. A form says each of its boxes with it.
 *
 * @category formatting
 */
export const sayRequestIssue: {
  /**
   * Data-last. Using the field label shown on the form.
   *
   * **Example** (Using the field label shown on the form)
   *
   * ```ts
   * import { sayRequestIssue } from "@inventory/client/SayError.rules"
   *
   * sayRequestIssue({ fields: { email: "Contact email" } })(["payload", "email"]) // => "Contact email was not accepted. Check it and try again."
   * ```
   */
  (options: FailureOptions): (path: ReadonlyArray<unknown>) => string
  /**
   * Data-first. Naming the rejected email field.
   *
   * **Example** (Naming the rejected email field)
   *
   * ```ts
   * import { sayRequestIssue } from "@inventory/client/SayError.rules"
   *
   * sayRequestIssue(["payload", "email"], { fields: {} }) // => "Email was not accepted. Check it and try again."
   * ```
   */
  (path: ReadonlyArray<unknown>, options: FailureOptions): string
} = dual(2, (path: ReadonlyArray<unknown>, options: FailureOptions): string => {
  const key = A.findLast(path, P.isString)
  const label = key.pipe(
    O.match({ onNone: () => R.get(options.fields, ""), onSome: (key) => R.get(options.fields, key) }),
    O.orElse(() => O.flatMap(key, ReadableFieldKey.decodeOption))
  )
  const sayFailure = renderForReader((reader) => reader.say(failures))(options)
  return label.pipe(
    O.flatMap(ProblemLabel.decodeOption),
    O.match({
      onNone: () => sayFailure(FailureText.cases.ValueRefused.make({})),
      onSome: (label) => sayFailure(FailureText.cases.FieldRefused.make({ label }))
    })
  )
})

/** A refused request's issues, as its problem document lists them. */
class RequestIssues extends S.Opaque<RequestIssues, { readonly brand: unique symbol }>()(
  S.Struct({ errors: S.Array(S.Unknown) }).pipe(
    $I.annotate("RequestIssues", {
      description: "The issues a refused request's problem document lists."
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
/** One issue of a refused request, by the path to the value refused. */
class IssuePath extends S.Opaque<IssuePath, { readonly brand: unique symbol }>()(
  S.Struct({ path: S.Array(S.Union([S.String, S.Int])) }).pipe(
    $I.annotate("IssuePath", {
      description: "The path to the value one issue of a refused request names."
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

// Effect's legacy problem can carry entries without a path. Only its located issues are shown.
const legacyRequestPaths = (error: unknown): ReadonlyArray<ReadonlyArray<string | number>> =>
  A.flatMap(A.fromOption(RequestIssues.decodeUnknownOption(error)), (problem) =>
    A.filterMap(
      problem.errors,
      Filter.fromPredicateOption((issue) => O.map(IssuePath.decodeUnknownOption(issue), (one) => one.path))
    )
  )

/**
 * Every problem of a refused request, one sentence each, all at once. `fields` names the screen's fields in its own
 * words (`{ action: "Action" }`); a field it does not name is said from its key.
 */
const requestProblems =
  (options: FailureOptions) =>
  (error: unknown): ReadonlyArray<string> =>
    A.dedupe(A.map(legacyRequestPaths(error), sayRequestIssue(options)))

/**
 * Place typed request issues on their payload fields, with request-wide problems on the form.
 *
 * @category converting
 */
export const formIssuesOfRequest = (
  error: unknown
): O.Option<ReadonlyArray<{ readonly path: ReadonlyArray<string | number>; readonly message: string }>> => {
  const pathOf = (path: ReadonlyArray<string | number>) =>
    O.match(A.head(path), {
      onNone: A.empty,
      onSome: (slot) => (slot === "payload" ? A.drop(path, 1) : A.empty())
    })
  const problem = httpReason(error).pipe(
    O.filter((reason) => reason instanceof HttpClientError.StatusCodeError),
    O.map((reason) => reason.cause),
    O.filter(S.is(HttpApiError.BadRequestProblem)),
    O.orElse(() => O.liftPredicate(error, S.is(HttpApiError.BadRequestProblem)))
  )
  const typed = RequestRejected.is(error)
  const issues = typed
    ? A.map(error.errors, (issue) => ({ path: pathOf(issue.path), message: sayLocatedIssue(issue, {}) }))
    : A.map(A.flatMap(A.fromOption(problem), legacyRequestPaths), (path) => ({
        path: pathOf(path),
        message: sayRequestIssue(path, { fields: {} })
      }))
  if (typed && error.more) {
    const first = A.findFirst(issues, (issue) => A.isReadonlyArrayEmpty(issue.path))
    const message = O.match(first, {
      onNone: () => moreRequestIssues,
      onSome: ({ message }) => `${message} ${moreRequestIssues}`
    })
    sayError(error, { fields: {} })
    return O.some(
      A.append(
        A.filter(issues, (issue) => A.isReadonlyArrayNonEmpty(issue.path)),
        { path: A.empty(), message }
      )
    )
  }
  if (A.isReadonlyArrayEmpty(issues)) return O.none()
  sayError(error, { fields: {} })
  return O.some(issues)
}

// Weak, so a failure already reported is let go with it; Effect has no weak collection to use instead.
const reported = new WeakMap<object, O.Option<TraceId>>()
// One `Unexpected` per cause, weak for the same reason: a cause read twice (a toast, then an alert) is one failure,
// reported once, under one reference.
const unexpectedOf = new WeakMap<Cause.Cause<unknown>, Unexpected>()

/** The reason of an HTTP client's error that holds an answer: its headers, read by their own guard. */
class ReasonWithHeaders extends S.Opaque<ReasonWithHeaders, { readonly brand: unique symbol }>()(
  S.Struct({
    response: S.Struct({
      headers: S.declare(Headers.isHeaders).annotate({ description: "An answer's headers" })
    })
  }).pipe(
    $I.annotate("ReasonWithHeaders", {
      description: "The reason of an HTTP client's error, holding the answer's headers."
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** The reference a 5xx answer carries in `referenceHeader`, read from the reason of an HTTP client's error. */
const referenceOfReason = (reason: unknown): O.Option<TraceId> =>
  O.flatMap(ReasonWithHeaders.decodeUnknownOption(reason), (answered) =>
    O.flatMap(Headers.get(answered.response.headers, referenceHeader), TraceId.decodeOption)
  )

/** The original reason of an HTTP error, including a missing cause on an RPC wrapper. */
const httpReason = (error: unknown): O.Option<unknown> => {
  if (HttpClientError.isHttpClientError(error)) return O.some(error.reason)
  if (S.is(RpcClientError.RpcClientError)(error) && S.is(HttpClientError.HttpClientErrorSchema)(error.reason))
    return O.some(error.reason.cause)
  return O.none()
}

/** The reference the server gave with its answer: the app's own request's, or the request a model's call was sent in. */
const answeredReference = (error: unknown): O.Option<TraceId> => O.flatMap(httpReason(error), referenceOfReason)

/**
 * Hands a failure to the app (`installFailureReporting`) and answers its reference. A defect met in the browser, or
 * the one a model's server sends for a failure of its own, is reported as a defect under a trace opened for it, and
 * that trace's id is the reference; any other failure is logged, and its reference is the one the server's answer
 * carried, if any.
 */
const report = (error: unknown): O.Option<TraceId> => {
  const reporting = installedReporting()
  if (Unexpected.is(error)) return reporting.defect(error.cause)
  if (isUndeclared(error)) return reporting.defect(Cause.die(error))
  reporting.failure(error)
  return answeredReference(error)
}

/** `report`, once per failure: a failure said twice (a toast, then an alert) is one line and one reference. */
const reportOnce = (error: unknown): O.Option<TraceId> => {
  if (!P.isObjectOrArray(error)) return report(error)
  const before = O.fromUndefinedOr(reported.get(error))
  if (O.isSome(before)) return before.value
  const reference = report(error)
  reported.set(error, reference)
  return reference
}

/**
 * Says any failure the browser can meet: a typed API error, a refused request, the network, a server error or an
 * answer that could not be read. `fields` gives the screen's own names for a form's fields. The failure goes to the
 * app's log once (`installFailureReporting`), and a failure on our side comes back with its reference.
 *
 * @category formatting
 */
export const sayError: {
  /**
   * Data-last: choose field labels before receiving the failure.
   *
   * **Example** (Explaining a refused write)
   *
   * ```ts
   * import { sayError } from "@inventory/client/SayError.rules"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   *
   * const explain = sayError({ fields: {} })
   * explain(StorageUnavailable.make({ during: "Write" })).sentence
   * // => "Nothing was saved. Try again in a moment."
   * ```
   */
  (options: FailureOptions): (error: unknown) => Said
  /**
   * Data-first: explain the failure with the supplied field labels.
   *
   * **Example** (Explaining a failed read)
   *
   * ```ts
   * import { sayError } from "@inventory/client/SayError.rules"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   *
   * sayError(StorageUnavailable.make({ during: "Read" }), { fields: {} }).sentence
   * // => "Nothing could be loaded just now. Try again in a moment."
   * ```
   */
  (error: unknown, options: FailureOptions): Said
} = dual(2, (error: unknown, options: FailureOptions): Said => {
  const reference = reportOnce(error)
  return renderForReader((reader) => {
    const sayFailure = reader.say(failures)
    return O.match(worded({ ...options, reader, reference })(error), {
      onNone: () =>
        said(sayFailure(FailureText.cases.Unhandled.make({})), sayFailure(FailureText.cases.RetryReload.make({}))),
      // Only a failure on our side has a reference: a refusal is the app working, and reads as it did.
      onSome: (words) => words
    })
  })(options)
})

const said: {
  (sentence: string): (title: string) => Said
  (title: string, sentence: string): Said
} = dual(2, (title: string, sentence: string): Said => ({ title, sentence, problems: [], reference: O.none() }))

const rejectedRequest = ({
  rejected,
  reader,
  fields
}: {
  readonly reader: WordsShape
  readonly rejected: RequestRejected
  readonly fields: R.ReadonlyRecord<string, string>
}): Said => {
  const sayFailure = reader.say(failures)
  const moreRequestIssues = additionalIssues(reader)
  const problems = A.map(rejected.errors, (issue) => locatedIssueFor(reader)(Struct.assign(issue, { fields })))
  const title = sayFailure(FailureText.cases.RequestTitle.make({}))
  if (!A.isReadonlyArrayNonEmpty(problems))
    return said(title, rejected.more ? moreRequestIssues : sayFailure(FailureText.cases.ReloadRequest.make({})))
  const all = rejected.more ? A.append(problems, moreRequestIssues) : problems
  return {
    ...said(title, A.join(all, " ")),
    problems: all.length > 1 ? all : []
  }
}

/**
 * The words of the API's own problem documents, Effect's classes told apart by class: a refused request says each of
 * its problems, and a server error says it may not have gone through.
 */
type WordingOptions = FailureOptions & { readonly reader: WordsShape; readonly reference: O.Option<TraceId> }

const problemSaid =
  (options: WordingOptions) =>
  (error: unknown): O.Option<Said> => {
    const { reader, fields } = options
    const sayFailure = reader.say(failures)
    return S.is(HttpApiError.InternalServerErrorProblem)(error)
      ? O.some({ ...serverFailure(reader), reference: options.reference })
      : RequestRejected.is(error)
        ? O.some(rejectedRequest({ rejected: error, reader, fields }))
        : O.map(O.liftPredicate(error, S.is(HttpApiError.BadRequestProblem)), (refused) =>
            refused.pipe(
              requestProblems(options),
              A.match({
                onEmpty: () =>
                  said(
                    sayFailure(FailureText.cases.RequestTitle.make({})),
                    sayFailure(FailureText.cases.ReloadRequest.make({}))
                  ),
                onNonEmpty: (problems): Said => ({
                  title: sayFailure(FailureText.cases.RequestTitle.make({})),
                  sentence:
                    problems.length === 1
                      ? A.headNonEmpty(problems)
                      : sayFailure(FailureText.cases.SeveralProblems.make({ count: problems.length })),
                  problems: problems.length > 1 ? problems : [],
                  reference: O.none()
                })
              })
            )
          )
  }

/** The words a failure has of its own, and none for one that would read “Something went wrong”. */
const worded =
  (options: WordingOptions) =>
  (error: unknown): O.Option<Said> => {
    const { reader } = options
    const sayFailure = reader.say(failures)
    return Match.value(error).pipe(
      Match.whenFilter(
        Filter.fromPredicateOption((error) => O.flatMap(O.fromUndefinedOr(options.refusal), (render) => render(error))),
        ({ title, sentence }) => O.some(said(title, sentence))
      ),
      Match.when(KnownFailure.is, (known) =>
        O.some(
          KnownFailure.match(known, {
            // The cause determines what the person can do next. The reason describes the request for diagnostics.
            NotSignedIn: (refused) =>
              said(
                sayFailure(FailureText.cases.SessionTitle.make({})),
                NotSignedInCause.match(refused.cause, {
                  AnotherMember: () => sayFailure(FailureText.cases.AnotherMember.make({})),
                  NoSession: () => sayFailure(FailureText.cases.NoSession.make({}))
                })
              ),
            Forbidden: (error) =>
              error.pipe(
                reasonOf(reader),
                O.match({
                  onNone: () => said(roleRefusedTitle(reader), sayFailure(FailureText.cases.AskEditor.make({}))),
                  onSome: (reason) => said(roleRefusedTitle(reader), reason)
                })
              ),
            // The records could not be reached: whether nothing was loaded or nothing was saved, by the step that failed.
            StorageUnavailable: (unreached) =>
              said(sayFailure(FailureText.cases.StorageTitle.make({})), reader.say(unreached.during, storageSteps)),
            // Said by its kind, from the sentences the app installed (the contract's `modelSentences`), never by the error's
            // own text: a provider's words never reach the screen.
            AiUnavailable: (trouble) =>
              said(sayFailure(FailureText.cases.ModelTitle.make({})), troubleSentence(reader)(trouble.kind)),
            // What a save, a confirm or a match was worked out against kept changing: the import, the items it would change,
            // or both. Its reason says which, so the title says neither; nothing was written, and the reason says to try
            // again.
            DraftBusy: (error) =>
              O.match(reasonOf(reader)(error), {
                onNone: () =>
                  said(
                    sayFailure(FailureText.cases.BusyTitle.make({})),
                    sayFailure(FailureText.cases.BusyRetry.make({}))
                  ),
                onSome: (reason) => said(sayFailure(FailureText.cases.BusyTitle.make({})), reason)
              }),
            // A command may already have stored its events. Ask the person to check the result before a second press.
            ConsistencyTimeout: () => behind(reader),
            // The page is older than the server: a chunk of its code is no longer served. Reloading is the fix, and the
            // person presses it (`reloadAction`); the page never reloads by itself.
            ChunkNotLoaded: () => newerVersionFor(reader),
            // The chosen file changed on disk after it was chosen: only choosing it again reads it.
            FileMoved: () => fileMoved(reader)
          })
        )
      ),
      Match.whenFilter(Filter.fromPredicateOption(problemSaid(options)), (problem) => O.some(problem)),
      // A model's refusal, in the words its web package gave (`installRejectionSentences`).
      Match.whenFilter(
        Filter.fromPredicateOption((error) => A.findFirst(installedRefusals(), (sayOne) => sayOne(error))),
        (refused) => O.some({ ...refused, problems: A.empty<string>(), reference: O.none<TraceId>() })
      ),
      // The app's own request or a model's call before any handler answered, both in today's words.
      Match.whenFilter(Filter.fromPredicateOption(metOf), (met) => O.some(metDecision(met).words(options))),
      // The model's server failed with an error its Api does not declare: the library sends one defect in its place.
      Match.when(isUndeclared, () => O.some({ ...serverFailure(reader), reference: options.reference })),
      Match.when(PageFailure.is, (failure) =>
        O.some(
          PageFailure.match(failure, {
            // A defect met in the browser (`failureOf`): it may not have gone through, so it is said as a server error is.
            Unexpected: () => ({ ...serverFailure(reader), reference: options.reference }),
            // A file's own problem is written for the person: what is wrong, then what to do.
            FileProblem: (problem) =>
              said(sayFailure(FailureText.cases.FileTitle.make({})), `${problem.problem} ${problem.todo}`),
            // The reader itself failed: its sentence says what to do.
            ReadFailed: (failed) => said(sayFailure(FailureText.cases.FileTitle.make({})), failed.message),
            FileNotKept: () => fileNotKeptFor(reader)
          })
        )
      ),
      // Any other typed error of this app's API: its `reason` is written for the person, by the contract's rule.
      Match.orElse((error) =>
        O.map(reasonOf(reader)(error), (reason) => said(sayFailure(FailureText.cases.RefusalTitle.make({})), reason))
      )
    )
  }

/**
 * What a cause holds to say, and nothing for an interrupt: the person cancelled or left, and that is not a failure.
 * A typed failure is itself. A defect that has words of its own stays itself; any other
 * travels as one value `sayError` says in the server error's words, since the action may not have gone through.
 * Every screen reads a cause through this, never through `Cause.squash`, which turns an interrupt into an error.
 *
 * **Example** (Keeping interruptions out of error messages)
 *
 * ```ts
 * import * as Cause from "effect/Cause"
 * import * as O from "effect/Option"
 * import { failureOf } from "@inventory/client/SayError.rules"
 *
 * const interrupted = Cause.interrupt()
 * failureOf(interrupted) // => O.none()
 * ```
 *
 * @category getters
 */
export const failureOf = <E>(cause: Cause.Cause<E>): O.Option<unknown> => {
  if (Cause.hasInterruptsOnly(cause)) return O.none()
  const failed = Cause.findErrorOption(cause)
  if (O.isSome(failed)) return failed
  const defect = Cause.findDefect(cause)
  return Result.isSuccess(defect) &&
    O.isSome(worded({ fields: {}, reader: English.words, reference: O.none() })(defect.success))
    ? O.some(defect.success)
    : unexpectedFor(cause)
}

/** The one `Unexpected` a cause travels as, made the first time it is read and the same every time after. */
const unexpectedFor = <E>(cause: Cause.Cause<E>): O.Option<Unexpected> =>
  O.orElse(O.fromUndefinedOr(unexpectedOf.get(cause)), () => {
    const made = Unexpected.make({ cause })
    unexpectedOf.set(cause, made)
    return O.some(made)
  })

/**
 * Says a cause: `sayError`'s words for what it holds, and nothing for an interrupt.
 *
 * @category formatting
 */
export const sayCause: {
  /**
   * Data-last: choose the labels before handling a cause.
   *
   * **Example** (Suppressing the message for a cancelled request)
   *
   * ```ts
   * import * as Cause from "effect/Cause"
   * import * as O from "effect/Option"
   * import { sayCause } from "@inventory/client/SayError.rules"
   *
   * const explain = sayCause({ fields: {} })
   * const explanation = explain(Cause.interrupt())
   * O.isNone(explanation)
   * // => true
   * ```
   */
  (options: FailureOptions): <E>(cause: Cause.Cause<E>) => O.Option<Said>
  /**
   * Data-first: explain this cause with the supplied field labels.
   *
   * **Example** (Preserving the reason for a failed write)
   *
   * ```ts
   * import * as Cause from "effect/Cause"
   * import * as O from "effect/Option"
   * import { sayCause } from "@inventory/client/SayError.rules"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   *
   * const cause = Cause.fail(StorageUnavailable.make({ during: "Write" }))
   * const said = sayCause(cause, { fields: {} })
   * O.getOrThrow(said).sentence
   * // => "Nothing was saved. Try again in a moment."
   * ```
   */
  <E>(cause: Cause.Cause<E>, options: FailureOptions): O.Option<Said>
} = dual(2, <E>(cause: Cause.Cause<E>, options: FailureOptions): O.Option<Said> =>
  cause.pipe(failureOf, O.map(sayError(options)))
)

/** A failure said in two of the catalog's sentences: its title, then what to do. */
const saidIn =
  (words: { readonly title: FailureText; readonly sentence: FailureText }) =>
  (reader: WordsShape): Said =>
    said(reader.say(words.title, failures), reader.say(words.sentence, failures))

// The words a request's failure is said in, today's for the app's own HTTP requests, and the same for a model's call.
const unreached = saidIn({
  title: FailureText.cases.ConnectionTitle.make({}),
  sentence: FailureText.cases.ConnectionRetry.make({})
})
// A server error does not say whether the request was applied: a command can be stored and its answer lost on the way
// back, and a second press is a new command. So the sentence never says "nothing was changed"; it says to look first.
const serverFailure = saidIn({
  title: FailureText.cases.ServerTitle.make({}),
  sentence: FailureText.cases.CheckBeforeRetry.make({})
})
// A read or a write that waited for its view and ran out of time (`ConsistencyTimeout`): from a command it was stored
// and only the view is behind, from a read nothing was sent, and the error does not say which. So the words are its
// own and, as a server error's, never say to press again before looking.
const behind = saidIn({
  title: FailureText.cases.BehindTitle.make({}),
  sentence: FailureText.cases.WaitForRead.make({})
})
/**
 * The words for a chosen file the browser would not keep, as the Upload step shows them beside the file's name for
 * as long as they are true: the one wording, here and in `sayError`.
 */
const fileNotKeptFor = saidIn({
  title: FailureText.cases.FileNotKeptTitle.make({}),
  sentence: FailureText.cases.FinishHere.make({})
})
/**
 * The words for a chunk of the page's code that did not load (`ChunkNotLoaded`): after a deploy the page is older than
 * the server, and a reload carries on. Shown with a Reload button (`reloadAction`), which the
 * person presses: the page never reloads by itself, so nothing unsaved goes without a word.
 */
const newerVersionFor = saidIn({
  title: FailureText.cases.ReloadTitle.make({}),
  sentence: FailureText.cases.Reload.make({})
})
// The chosen file changed on disk after it was chosen (`FileMoved`). Ask the person to choose it again.
const fileMoved = saidIn({
  title: FailureText.cases.FileTitle.make({}),
  sentence: FailureText.cases.ChooseAgain.make({})
})
const tooMany = saidIn({ title: FailureText.cases.TooManyTitle.make({}), sentence: FailureText.cases.Wait.make({}) })
const unreadable = saidIn({
  title: FailureText.cases.UnreadableTitle.make({}),
  sentence: FailureText.cases.ReloadRetry.make({})
})

/**
 * English wording for an unavailable file on the Upload screen.
 *
 * @category formatting
 */
export const fileNotKept = fileNotKeptFor(English.words)

/**
 * English wording shown when the application chunk has changed.
 *
 * @category formatting
 */
export const newerVersion = newerVersionFor(English.words)

/**
 * What a request met before any handler answered it: no answer at all (the network, a socket), a live read that
 * could not reconnect, an answer with a status, or nothing that could be read (a request that could not be made, an
 * answer that could not be decoded). Read from the app's own HTTP request and from a model's call alike (`metOf`),
 * then said and asked again by its case alone.
 */
const Met = S.TaggedUnion({
  Unreached: {},
  LiveReadLost: {},
  Answered: { status: S.Int.annotateKey({ description: "The answer's HTTP status" }) },
  Unreadable: {}
}).annotate({ description: "What a request met before any handler answered it." })
type Met = typeof Met.Type

/**
 * What an HTTP status says: too many requests (429), a server's failure of its own (from 500), or any other.
 *
 * @category getters
 */
export const httpStatusKind = (status: number): HttpStatusKind =>
  TooManyStatus.is(status)
    ? HttpStatusKind.Enum.TooMany
    : ServerStatus.is(status)
      ? HttpStatusKind.Enum.ServerFailed
      : HttpStatusKind.Enum.Other

/**
 * Whether an HTTP response status can pass on a later attempt: too many requests, or a server's failure.
 *
 * @category predicates
 */
export const statusMayPass = (status: number): boolean =>
  HttpStatusKind.match(httpStatusKind(status), {
    TooMany: () => true,
    ServerFailed: () => true,
    Other: () => false
  })

/** What to say and whether to retry. A lost live read reconnects through its own atom. */
const metDecision = Met.match({
  Unreached: () => ({ words: ({ reader }: WordingOptions) => unreached(reader), retry: true }),
  LiveReadLost: () => ({ words: ({ reader }: WordingOptions) => unreached(reader), retry: false }),
  Answered: ({ status }) =>
    HttpStatusKind.match(httpStatusKind(status), {
      TooMany: () => ({ words: ({ reader }: WordingOptions) => tooMany(reader), retry: true }),
      ServerFailed: () => ({
        words: ({ reader, reference }: WordingOptions) => ({ ...serverFailure(reader), reference }),
        retry: true
      }),
      Other: () => ({ words: ({ reader }: WordingOptions) => unreadable(reader), retry: false })
    }),
  Unreadable: () => ({ words: ({ reader }: WordingOptions) => unreadable(reader), retry: false })
})

/** The message of the defect a live read fails with once it could not reconnect. */
const LostLiveRead = S.String.check(S.isPattern(/^Live read \S+ lost its connection$/))
  .annotate({
    description: "The message of the defect a live read fails with once it could not reconnect."
  })
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )

/** What Effect's RPC client says of a body that ended, with no error, before the answer was whole. */
// literal-case: the messages Effect's RPC client writes
const EndedEarly = LiteralKit([
  "Received empty HTTP response from RPC server",
  "HTTP response ended before RPC request completed"
]).annotate({
  description: "The messages of the defects a call fails with when its answer's body ended before the answer was whole."
})

/** The reason of an HTTP client's error that holds an answer: its status. */
class ReasonWithStatus extends S.Opaque<ReasonWithStatus, { readonly brand: unique symbol }>()(
  S.Struct({ response: S.Struct({ status: S.Int }) }).pipe(
    $I.annotate("ReasonWithStatus", {
      description: "The reason of an HTTP client's error, holding the answer's status."
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** A status that says the request was handled: its answer is in the body. */
const HandledStatus = S.Int.check(S.isBetween({ minimum: 200, maximum: 299 }))
  .annotate({ description: "A status that says the request was handled." })
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )

/** Whether the server handled the request and the body of its answer did not come whole, or could not be decoded. */
const bodyUnread = (reason: unknown): boolean =>
  (reason instanceof HttpClientError.DecodeError || reason instanceof HttpClientError.EmptyBodyError) &&
  HandledStatus.is(reason.response.status)

/**
 * What an HTTP client's reason met: no answer for a transport's failure, none that could be read when a handled
 * request's body did not come, else the status of an answer it holds.
 */
const metOfReason = (reason: unknown): Met =>
  reason instanceof HttpClientError.TransportError
    ? Met.cases.Unreached.make({})
    : bodyUnread(reason)
      ? Met.cases.Unreadable.make({})
      : O.match(ReasonWithStatus.decodeUnknownOption(reason), {
          onNone: () => Met.cases.Unreadable.make({}),
          onSome: (answered) => Met.cases.Answered.make({ status: answered.response.status })
        })

/** A model call's failure that is not its HTTP request's: a socket's, or the protocol's own defect. */
const RpcReason = S.Union([Socket.SocketErrorReason, RpcClientError.RpcClientDefect]).pipe(
  S.annotate({
    description: "A model call's failure that is not its HTTP request's: a socket's, or a protocol defect."
  }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * What a failure says its request met, when it is a request's: the app's own (`HttpClientError`), or a model's call
 * (`@alchemy.run/domain`'s Api client, over Effect RPC), which fails before its handler answers with the RPC client's
 * error, whose reason says what failed: the HTTP request it was sent
 * in, kept whole as `cause`; a socket; or the protocol itself (`RpcClientDefect`). A live read that lost its connection
 * for good is a protocol defect too, told from a decoding failure only by its message
 * (`protocolWebSocket`: "Live read <tag> lost its connection"). A
 * worker's failure is none of these.
 */
const metOf = (error: unknown): O.Option<Met> => {
  const http = httpReason(error)
  if (O.isSome(http)) return O.map(http, metOfReason)
  if (!S.is(RpcClientError.RpcClientError)(error)) return O.none()
  return error.reason.pipe(
    O.liftPredicate(RpcReason.is),
    O.map(
      RpcReason.matchOrElse(
        {
          RpcClientDefect: (defect): Met =>
            LostLiveRead.is(defect.message) ? Met.cases.LiveReadLost.make({}) : Met.cases.Unreadable.make({})
        },
        (): Met => Met.cases.Unreached.make({})
      )
    )
  )
}

/**
 * Whether an answer came that could not be read: cut off on its way, over the client's limit, or of a form the client
 * does not know. A body the connection broke off is the HTTP client's own error, on an answer whose status is a
 * success. One that ended too early, one over the limit and one that could not be decoded are all the RPC client's
 * protocol defect, which only its message tells apart.
 *
 * @category predicates
 */
export const isUnreadable = (error: unknown): boolean => O.exists(metOf(error), Met.guards.Unreadable)

/**
 * Whether an answer looks broken off on its way: of the answers that cannot be read (`isUnreadable`), the ones another
 * try can bring whole. The body may end in the connection's error, or just end: the RPC client then says so in a
 * protocol defect of its own. One over the client's limit and one it could not decode are such defects too, and are not
 * among them: they never arrive.
 *
 * **Gotchas**
 *
 * It says how the answer looks, not that the connection was the cause. An answer of the HTTP client with a success
 * status the endpoint does not declare counts too, and so does an answer of the model that holds no whole line.
 *
 * @category predicates
 */
export const isBrokenOff = (error: unknown): boolean =>
  O.exists(httpReason(error), bodyUnread) ||
  (S.is(RpcClientError.RpcClientError)(error) &&
    S.is(RpcClientError.RpcClientDefect)(error.reason) &&
    EndedEarly.is(error.reason.message))

/**
 * The one defect the model's server sends in place of any failure its Api does not declare (a defect, an undeclared
 * error). The client recognizes the exact message from `internalError`.
 */
class Undeclared extends S.Opaque<Undeclared, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the message returned by Alchemy's internalError
    message: S.tag("Internal server error")
  }).pipe(
    $I.annotate("Undeclared", {
      description: "The defect a model's server sends for a failure its Api does not declare."
    })
  )
) {
  static readonly is = S.is(this)
}
const isUndeclared = (error: unknown): boolean => error instanceof Error && Undeclared.is(error)

/**
 * True for a failure that asking again may fix: the network, a server error, "too many requests". A typed refusal
 * (a role, a bad request, a missing record) gets the same answer every time, so it is never asked again. A model's
 * call is read the same way through its RPC error (`metOf`): its HTTP request by the same rule, and a socket's failure
 * as one that may pass. A protocol defect is not asked again here: a live read that lost its connection and an answer
 * that could not be decoded differ only in their message, and a live read is asked again by its own atom.
 *
 * @category predicates
 */
export const isTransient = (error: unknown): boolean =>
  // The server's own 500, as the API's problem document: the request was fine, so another try may pass.
  S.is(HttpApiError.InternalServerErrorProblem)(error) || O.exists(metOf(error), (met) => metDecision(met).retry)
