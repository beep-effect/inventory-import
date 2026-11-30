/**
 * The one place a failure becomes words for the person: what went wrong and what to do next. The rule this file
 * protects: the screen never shows a status code, a stack, a URL or a provider's own text. Those go to the console,
 * once per failure, for whoever is debugging; the person reads a sentence. Every screen calls `sayError`, so a new
 * kind of failure is worded here once, not in each component.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import { constVoid, dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Headers from "effect/http/Headers"
import * as HttpClientError from "effect/http/HttpClientError"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as Socket from "effect/socket/Socket"

import { toast } from "sonner"

import { Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { TraceId, referenceHeader } from "@inventory/kernel/Ids"

import { ChunkNotLoaded } from "./Chunk.browser.ts"
import { FileMoved } from "./File.browser.ts"
import { ConsistencyTimeout } from "./internal/consistencyTimeout.schema.ts"
import { UnknownError } from "./internal/unknownError.adapter.ts"

/** A failure as the person reads it: a short title, one or two sentences, and every problem when there are several. */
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
 * The line a failure's reference is shown on, under its sentence: the word and the whole id, as the Activity page
 * prints it. None for a failure that has no reference.
 *
 * @example referenceLine(sayError(serverError, { fields: {} })) // O.some("Reference 7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
 */
export const referenceLine = (said: Said): O.Option<string> => O.map(said.reference, (id) => `Reference ${id}`)

/**
 * What the app does with a failure once it is said, given once at start (the app's web.main.tsx) because this
 * package holds no runtime to log on: `failure` writes the line of a failure that is not a bug, and `defect` reports
 * a bug under a trace it opens and answers that trace's id, the reference the person reads (decision "a defect in the
 * browser opens a trace for its report"). Until it is given, nothing is logged and no defect has a reference.
 */
export type FailureReporting = {
  readonly failure: (error: unknown) => void
  readonly defect: (cause: Cause.Cause<unknown>) => O.Option<TraceId>
}

let reporting: FailureReporting = { failure: constVoid, defect: () => O.none() }

/** Gives `sayError` the app's way to log a failure and report a defect, as `installTroubleSentences` gives words. */
export const installFailureReporting = (next: FailureReporting): void => {
  reporting = next
}

let troubles: Readonly<Record<string, string>> = {}

/**
 * The sentences a model failure is said in, by kind (the app passes the contract's `modelSentences` at start). An
 * unknown kind reads as the `down` sentence.
 */
export const installTroubleSentences = (sentences: Readonly<Record<string, string>>): void => {
  troubles = sentences
}

const troubleSentence = (kind: string): string =>
  O.match(
    O.orElse(R.get(troubles, kind), () => R.get(troubles, "down")),
    {
      onNone: () => "The model is not answering right now. Try again later.",
      onSome: (sentence) => sentence
    }
  )

/** A model's refusal in words: a short title and the sentence under it, worked out from the refusal itself. */
export type RefusalWords = { readonly title: string; readonly sentence: string }

/** A refusal: a tagged failure a model declares. */
type Refusal = { readonly _tag: string }

/**
 * The words for every refusal of `Refused`, one entry per tag and none missing: an entry left out, or one named for no
 * refusal, fails the type-check. Each entry words its own refusal, from its fields.
 */
export type RefusalSentences<Refused extends Refusal> = {
  readonly [Tag in Refused["_tag"]]: (rejection: Extract<Refused, { readonly _tag: Tag }>) => RefusalWords
}

let rejectionSayers: ReadonlyArray<(error: unknown) => O.Option<Said>> = []

/**
 * The sentences a model's refusals are said in, given once per web package at start, as `installTroubleSentences`
 * is (the app's web.main.tsx): `rejections` is the schema of an Api's refusals (`SomeApi.rejections`, which holds its
 * commands' only), or of a served view's, stream's or query's own, and `words` has one entry per refusal of it, by
 * tag, so a refusal left without words fails the type-check here, whoever calls it. `sayError` reads them before its
 * fallbacks, so a refusal given words never reads "Something went wrong".
 *
 * @example installRejectionSentences(SomeApi.rejections, { NotOpen: () => ({ title: "...", sentence: "..." }) })
 */
export const installRejectionSentences: {
  <Refused extends Refusal>(words: RefusalSentences<Refused>): (rejections: S.Schema<Refused>) => void
  <Refused extends Refusal>(rejections: S.Schema<Refused>, words: RefusalSentences<Refused>): void
} = dual(
  2,
  // Typed for the lookup: the entry under a tag is given only a refusal of that tag, as `RefusalSentences` types it.
  (rejections: S.Schema<Refusal>, words: Readonly<Record<string, (rejection: Refusal) => RefusalWords>>): void => {
    const isOne = S.is(rejections)
    const sayOne = (error: unknown): O.Option<Said> =>
      isOne(error)
        ? O.some({ ...Match.valueTags(error, words), problems: A.empty<string>(), reference: O.none() })
        : O.none()
    rejectionSayers = A.append(rejectionSayers, sayOne)
  }
)

// The failures of other packages said here by their shape: this package holds no contract, so each is its schema's
// shape, checked whole (its tag and every field read from it), never a tag looked at alone. The API's own problem
// documents are Effect's classes, checked by class.
class ModelTrouble extends S.Opaque<ModelTrouble, { readonly brand: unique symbol }>()(
  S.TaggedStruct("AiUnavailable", { kind: S.String })
) {}
class DraftBusy extends S.Opaque<DraftBusy, { readonly brand: unique symbol }>()(S.TaggedStruct("DraftBusy", {})) {}
class FileProblem extends S.Opaque<FileProblem, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileProblem", { problem: S.String, todo: S.String })
) {}
class ReadFailed extends S.Opaque<ReadFailed, { readonly brand: unique symbol }>()(
  S.TaggedStruct("ReadFailed", { message: S.String })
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
  }).annotate({ description: "A defect met in the browser, with the cause it came in." })
) {}
class FileNotKept extends S.Opaque<FileNotKept, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileNotKept", {})
) {}

const NonblankReason = S.String.check(S.isPattern(/\S/)).annotate({
  description: "A failure's sentence for the person, preserving its original whitespace when nonblank."
})
const reasonOf = (error: unknown): O.Option<string> =>
  P.hasProperty(error, "reason") ? O.liftPredicate(error.reason, S.is(NonblankReason)) : O.none()

const FieldWords = S.String.pipe(
  S.decode(SchemaTransformation.transform({ decode: Str.replace(/([a-z])([A-Z])/g, "$1 $2"), encode: (key) => key })),
  S.decode(SchemaTransformation.toLowerCase())
).annotate({ description: "A request field key in readable words." })
const ProblemSentence = S.String.pipe(
  S.decode(SchemaTransformation.capitalize()),
  S.decode(
    SchemaTransformation.transform({
      decode: (label) => `${label} was not accepted. Check it and try again.`,
      encode: (sentence) => sentence
    })
  )
).annotate({
  description: "The complete refused-field sentence, preserving the label's spelling after its first character."
})
const readFieldWords = S.decodeOption(FieldWords)
const readProblemSentence = S.decodeOption(ProblemSentence)

/**
 * The sentence of one problem of a refused request, by the path the server gave it: `fields` names the screen's
 * fields in its own words (`{ action: "Action" }`), and a field it does not name is said from its key. It says the
 * problem only: the failure is said, and logged, once, by `sayError`. A form says each of its boxes with it.
 *
 * @example sayRequestIssue(["payload", "email"], { fields: {} }) // "Email was not accepted. Check it and try again."
 */
export const sayRequestIssue: {
  (options: { readonly fields: Readonly<Record<string, string>> }): (path: ReadonlyArray<unknown>) => string
  (path: ReadonlyArray<unknown>, options: { readonly fields: Readonly<Record<string, string>> }): string
} = dual(2, (path: ReadonlyArray<unknown>, options: { readonly fields: Readonly<Record<string, string>> }): string => {
  const key = A.findLast(path, P.isString)
  const label = O.orElse(
    O.match(key, { onNone: () => R.get(options.fields, ""), onSome: (key) => R.get(options.fields, key) }),
    () => O.flatMap(key, readFieldWords)
  )
  return O.match(O.flatMap(label, readProblemSentence), {
    onNone: () => "A value was not accepted. Check it and try again.",
    onSome: (sentence) => sentence
  })
})

/**
 * Every problem of a refused request, one sentence each, all at once. `fields` names the screen's fields in its own
 * words (`{ action: "Action" }`); a field it does not name is said from its key.
 */
const requestProblems: {
  (fields: Readonly<Record<string, string>>): (error: unknown) => ReadonlyArray<string>
  (error: unknown, fields: Readonly<Record<string, string>>): ReadonlyArray<string>
} = dual(2, (error: unknown, fields: Readonly<Record<string, string>>): ReadonlyArray<string> => {
  if (!P.hasProperty(error, "errors") || !A.isArray(error.errors)) return []
  const seen: Array<string> = []
  for (const issue of error.errors) {
    if (!P.hasProperty(issue, "path") || !A.isArray(issue.path)) continue
    const sentence = sayRequestIssue(issue.path, { fields })
    if (!A.contains(seen, sentence)) seen.push(sentence)
  }
  return seen
})

// Weak, so a failure already reported is let go with it; Effect has no weak collection to use instead.
const reported = new WeakMap<object, O.Option<TraceId>>()

/** The reference a 5xx answer carries in `referenceHeader`, read from the reason of an HTTP client's error. */
const referenceOfReason = (reason: unknown): O.Option<TraceId> =>
  P.hasProperty(reason, "response") &&
  P.hasProperty(reason.response, "headers") &&
  Headers.isHeaders(reason.response.headers)
    ? O.flatMap(Headers.get(reason.response.headers, referenceHeader), S.decodeOption(TraceId))
    : O.none()

/** The reference the server gave with its answer: the app's own request's, or the request a model's call was sent in. */
const answeredReference = (error: unknown): O.Option<TraceId> => {
  if (HttpClientError.isHttpClientError(error)) return referenceOfReason(error.reason)
  if (S.is(RpcClientError.RpcClientError)(error) && S.is(HttpClientError.HttpClientErrorSchema)(error.reason))
    return referenceOfReason(error.reason.cause)
  return O.none()
}

/**
 * Hands a failure to the app (`installFailureReporting`) and answers its reference. A defect met in the browser, or
 * the one a model's server sends for a failure of its own, is reported as a defect under a trace opened for it, and
 * that trace's id is the reference; any other failure is logged, and its reference is the one the server's answer
 * carried, if any.
 */
const report = (error: unknown): O.Option<TraceId> => {
  if (S.is(Unexpected)(error)) return reporting.defect(error.cause)
  if (isUndeclared(error)) return reporting.defect(Cause.die(error))
  reporting.failure(error)
  return answeredReference(error)
}

/** `report`, once per failure: a failure said twice (a toast, then an alert) is one line and one reference. */
const reportOnce = (error: unknown): O.Option<TraceId> => {
  if (!UnknownError.isWeakKey(error)) return report(error)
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
 * @example sayError(networkFailure).sentence // "The server could not be reached. Check the connection and try again."
 */
export const sayError: {
  (options: { readonly fields: Readonly<Record<string, string>> }): (error: unknown) => Said
  (error: unknown, options: { readonly fields: Readonly<Record<string, string>> }): Said
} = dual(2, (error: unknown, options: { readonly fields: Readonly<Record<string, string>> }): Said => {
  const reference = reportOnce(error)
  return O.match(worded(error, options), {
    onNone: () => said("Something went wrong", "Try again, and reload the page if it keeps happening."),
    // Only a failure on our side has a reference: a refusal is the app working, and reads as it did.
    onSome: (words) => (words === ourSide ? { ...ourSide, reference } : words)
  })
})

const said: {
  (sentence: string): (title: string) => Said
  (title: string, sentence: string): Said
} = dual(2, (title: string, sentence: string): Said => ({ title, sentence, problems: [], reference: O.none() }))

/** The words a failure has of its own, and none for one that would read "Something went wrong". */
const worded: {
  (options: { readonly fields: Readonly<Record<string, string>> }): (error: unknown) => O.Option<Said>
  (error: unknown, options: { readonly fields: Readonly<Record<string, string>> }): O.Option<Said>
} = dual(2, (error: unknown, options: { readonly fields: Readonly<Record<string, string>> }): O.Option<Said> => {
  const known = Match.value(error).pipe(
    // Its reason names what was sent; the person needs only what to do, by its cause (Benjamin, 2026-11-29,
    // "NotSignedIn keeps its tag and gains a cause").
    Match.when(S.is(NotSignedIn), (refused) =>
      said(
        "We could not tell who you are",
        refused.cause === "another member"
          ? "You are signed in as someone else in this browser. Reload to carry on as them."
          : "Reload the page. If it happens again, sign in again."
      )
    ),
    Match.when(S.is(Forbidden), () =>
      O.match(reasonOf(error), {
        onNone: () => said("Your role does not allow this", "Ask an admin in your organization for the editor role."),
        onSome: (reason) => said("Your role does not allow this", reason)
      })
    ),
    // Said by its kind, from the sentences the app installed (the contract's `modelSentences`), never by the error's
    // own text: a provider's words never reach the screen.
    Match.when(S.is(ModelTrouble), (trouble) => said("The model did not answer", troubleSentence(trouble.kind))),
    Match.when(S.is(HttpApiError.BadRequestProblem), () => {
      const problems = requestProblems(error, options.fields)
      return A.match(problems, {
        onEmpty: () =>
          said("This was not accepted", "Something in it was not accepted. Reload the page and try again."),
        onNonEmpty: (problems) => ({
          title: "This was not accepted",
          sentence:
            problems.length === 1
              ? A.headNonEmpty(problems)
              : `${problems.length} things need a look before it can be saved.`,
          problems: problems.length > 1 ? problems : [],
          reference: O.none()
        })
      })
    }),
    // What a save, a confirm or a match was worked out against kept changing: the import, the items it would change, or
    // both. Its reason says which, so the title says neither; nothing was written, and the reason says to try again.
    Match.when(S.is(DraftBusy), () =>
      O.match(reasonOf(error), {
        onNone: () => said("Nothing was written", "Something kept changing meanwhile. Try again in a moment."),
        onSome: (reason) => said("Nothing was written", reason)
      })
    ),
    Match.when(S.is(HttpApiError.InternalServerErrorProblem), () => ourSide),
    // A view had not caught up in time. From a command its events are stored and only the view is behind; from a read
    // the read is behind. Either way it may have gone through, so it is said as a server error is, never "try again" (a
    // second press is a new command) and never "nothing was changed". Words of its own are Benjamin's to give.
    Match.when(S.is(ConsistencyTimeout), () => behind),
    // The page is older than the server: a chunk of its code is no longer served. Reloading is the fix, and the person
    // presses it (`reloadAction`); the page never reloads by itself.
    Match.when(S.is(ChunkNotLoaded), () => newerVersion),
    // The chosen file changed on disk after it was chosen: only choosing it again reads it.
    Match.when(S.is(FileMoved), () => fileMoved),
    Match.option
  )
  if (O.isSome(known)) return known
  // A model's refusal, in the words its web package gave (`installRejectionSentences`).
  const refused = A.findFirst(rejectionSayers, (sayOne) => sayOne(error))
  if (O.isSome(refused)) return refused
  // What the app's own request or a model's call met before any handler answered: said in today's words, the same for
  // both.
  const met = metOf(error)
  if (O.isSome(met)) return O.some(saidMet(met.value))
  // The model's server failed with an error its Api does not declare: the library sends one defect in its place.
  if (isUndeclared(error)) return O.some(ourSide)
  // A defect met in the browser (`failureOf`): it may not have gone through, so it is said as a server error is.
  if (S.is(Unexpected)(error)) return O.some(ourSide)
  // A file's own problem (`FileProblem`, read by its tag) is written for the person: what is wrong, then what to do.
  if (S.is(FileProblem)(error)) return O.some(said("The file was not read", `${error.problem} ${error.todo}`))
  // The reader itself failed: its sentence says what to do.
  if (S.is(ReadFailed)(error)) return O.some(said("The file was not read", error.message))
  if (S.is(FileNotKept)(error)) return O.some(fileNotKept)
  // Any other typed error of this app's API: its `reason` is written for the person, by the contract's rule.
  return O.map(reasonOf(error), (reason) => said("That did not work", reason))
})

/**
 * What a cause holds to say, and nothing for an interrupt: the person cancelled or left, and that is not a failure
 * (Benjamin, 2026-11-29). A typed failure is itself. A defect that has words of its own stays itself; any other
 * travels as one value `sayError` says in the server error's words, since the action may not have gone through.
 * Every screen reads a cause through this, never through `Cause.squash`, which turns an interrupt into an error.
 *
 * @example failureOf(Cause.interrupt()) // O.none()
 */
export const failureOf = <E>(cause: Cause.Cause<E>): O.Option<unknown> => {
  if (Cause.hasInterruptsOnly(cause)) return O.none()
  const failed = Cause.findErrorOption(cause)
  if (O.isSome(failed)) return failed
  const defect = Cause.findDefect(cause)
  return Result.isSuccess(defect) && O.isSome(worded(defect.success, { fields: {} }))
    ? O.some(defect.success)
    : O.some(Unexpected.make({ cause }))
}

/**
 * Says a cause: `sayError`'s words for what it holds, and nothing for an interrupt.
 *
 * @example sayCause(exit.cause, { fields: {} }) // O.none() when the person cancelled
 */
export const sayCause: {
  (options: { readonly fields: Readonly<Record<string, string>> }): <E>(cause: Cause.Cause<E>) => O.Option<Said>
  <E>(cause: Cause.Cause<E>, options: { readonly fields: Readonly<Record<string, string>> }): O.Option<Said>
} = dual(
  2,
  <E>(cause: Cause.Cause<E>, options: { readonly fields: Readonly<Record<string, string>> }): O.Option<Said> =>
    O.map(failureOf(cause), sayError(options))
)

/**
 * Shows a failure as a toast: its title, the sentence under it, and `lead` before the sentence when the screen has
 * more to say ("Your line was not recorded."). `action` adds one button, such as "Edit again"; a chunk that did not
 * load (`ChunkNotLoaded`) gets the Reload button (`reloadAction`) when the screen gives none.
 */
export const toastError: {
  (options: {
    readonly lead: O.Option<string>
    readonly action?: { readonly label: string; readonly onClick: () => void }
  }): (error: unknown) => void
  (
    error: unknown,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void
} = dual(
  2,
  (
    error: unknown,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void => {
    const said = sayError(error, { fields: {} })
    // A chunk that did not load carries its Reload button, unless the screen gave a button of its own.
    const action = O.orElse(O.fromUndefinedOr(options.action), () =>
      S.is(ChunkNotLoaded)(error) ? O.some(reloadAction) : O.none()
    )
    const sentence = O.match(options.lead, {
      onNone: () => said.sentence,
      onSome: (lead) => `${lead} ${said.sentence}`
    })
    toast.error(said.title, {
      // The reference is a line of its own under the sentence (decision "the reference on its own line"): the
      // description keeps the line break.
      ...O.match(referenceLine(said), {
        onNone: () => ({ description: sentence }),
        onSome: (line) => ({ description: `${sentence}\n${line}`, style: { whiteSpace: "pre-line" } })
      }),
      ...R.getSomes({ action })
    })
  }
)

/**
 * Shows a cause as a toast, as `toastError` shows a failure, and shows nothing for an interrupt.
 */
export const toastCause: {
  (options: {
    readonly lead: O.Option<string>
    readonly action?: { readonly label: string; readonly onClick: () => void }
  }): <E>(cause: Cause.Cause<E>) => void
  <E>(
    cause: Cause.Cause<E>,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void
} = dual(
  2,
  <E>(
    cause: Cause.Cause<E>,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void => {
    const failed = failureOf(cause)
    if (O.isSome(failed)) toastError(failed.value, options)
  }
)

// The words a request's failure is said in, today's for the app's own HTTP requests, and the same for a model's call.
const unreached: Said = {
  title: "The server could not be reached",
  sentence: "Check the connection and try again. Nothing was lost on this page.",
  problems: [],
  reference: O.none()
}
// A server error does not say whether the request was applied: a command can be stored and its answer lost on the way
// back, and a second press is a new command. So the sentence never says "nothing was changed"; it says to look first.
const ourSide: Said = {
  title: "Something went wrong on our side",
  sentence: "It may not have gone through. Reload the page to see what is stored before trying again.",
  problems: [],
  reference: O.none()
}
// A read or a write that waited for its view and ran out of time (`ConsistencyTimeout`): from a command it was stored
// and only the view is behind, from a read nothing was sent, and the error does not say which. So the words are its
// own (Benjamin, 2026-11-28, "Own words") and, as a server error's, never say to press again before looking.
const behind: Said = {
  title: "This is taking longer than usual",
  sentence: "The page has not caught up yet. Reload it in a moment to see what is stored before trying again.",
  problems: [],
  reference: O.none()
}
/**
 * The words for a chosen file the browser would not keep, as the Upload step shows them beside the file's name for
 * as long as they are true (Benjamin, 2026-11-29): the one wording, here and in `sayError`.
 */
export const fileNotKept: Said = {
  title: "This browser would not keep your progress",
  sentence:
    "Your work on this page is fine, but a refresh would lose it. Finish here, or allow this site to store data.",
  problems: [],
  reference: O.none()
}
/**
 * The words for a chunk of the page's code that did not load (`ChunkNotLoaded`): after a deploy the page is older than
 * the server, and a reload carries on (Benjamin, 2026-11-29). Shown with a Reload button (`reloadAction`), which the
 * person presses: the page never reloads by itself, so nothing unsaved goes without a word.
 */
export const newerVersion: Said = {
  title: "A newer version is out",
  sentence: "Reload to carry on.",
  problems: [],
  reference: O.none()
}
/**
 * The button that goes with `newerVersion`: it reloads the page when pressed, and only then. Saved progress brings the
 * person back to their step.
 */
export const reloadAction: { readonly label: string; readonly onClick: () => void } = {
  label: "Reload",
  onClick: () => window.location.reload()
}
// The chosen file changed on disk after it was chosen (`FileMoved`): Benjamin's words of 2026-11-29.
const fileMoved: Said = {
  title: "The file was not read",
  sentence: "The file was moved or changed, choose it again.",
  problems: [],
  reference: O.none()
}
const tooMany: Said = {
  title: "Too many requests at once",
  sentence: "Wait a few seconds and try again.",
  problems: [],
  reference: O.none()
}
const unreadable: Said = {
  title: "The server's answer could not be read",
  sentence: "Reload the page and try again.",
  problems: [],
  reference: O.none()
}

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

/** The words for what a request met: a live read that could not reconnect is the server not reached. */
const saidMet = Met.match({
  Unreached: () => unreached,
  LiveReadLost: () => unreached,
  Answered: ({ status }) => (status === 429 ? tooMany : status >= 500 ? ourSide : unreadable),
  Unreadable: () => unreadable
})

/**
 * Whether asking again may pass: no answer, a server error or "too many requests" may; an answer that could not be
 * read gets the same answer every time. A live read that could not reconnect is asked again by its own atom, not here.
 */
const passes = Met.match({
  Unreached: () => true,
  LiveReadLost: () => false,
  Answered: ({ status }) => status === 429 || status >= 500,
  Unreadable: () => false
})

/** The message of the defect a live read fails with once it could not reconnect. */
const LostLiveRead = S.String.check(S.isPattern(/^Live read \S+ lost its connection$/)).annotate({
  description: "The message of the defect a live read fails with once it could not reconnect."
})

/** What an HTTP client's reason met: no answer for a transport's failure, else the status of an answer it holds. */
const metOfReason = (reason: unknown): Met => {
  if (reason instanceof HttpClientError.TransportError) return Met.cases.Unreached.make({})
  if (
    P.hasProperty(reason, "response") &&
    P.hasProperty(reason.response, "status") &&
    P.isNumber(reason.response.status)
  )
    return Met.cases.Answered.make({ status: reason.response.status })
  return Met.cases.Unreadable.make({})
}

/**
 * What a failure says its request met, when it is a request's: the app's own (`HttpClientError`), or a model's call
 * (`@alchemy.run/domain`'s Api client, over Effect RPC), which fails before its handler answers with the RPC client's
 * error, whose reason says what failed (node_modules/effect/src/rpc/RpcClientError.ts): the HTTP request it was sent
 * in, kept whole as `cause`; a socket; or the protocol itself (`RpcClientDefect`). A live read that lost its connection
 * for good is a protocol defect too, told from a decoding failure only by its message
 * (node_modules/@alchemy.run/domain/src/Api.ts, `protocolWebSocket`: "Live read <tag> lost its connection"). A
 * worker's failure is none of these.
 */
const metOf = (error: unknown): O.Option<Met> => {
  if (HttpClientError.isHttpClientError(error)) return O.some(error.reason).pipe(O.map(metOfReason))
  if (!S.is(RpcClientError.RpcClientError)(error)) return O.none()
  const reason = error.reason
  if (S.is(HttpClientError.HttpClientErrorSchema)(reason)) return O.some(reason.cause).pipe(O.map(metOfReason))
  if (S.is(Socket.SocketErrorReason)(reason)) return O.some(Met.cases.Unreached.make({}))
  if (S.is(RpcClientError.RpcClientDefect)(reason))
    return O.some(S.is(LostLiveRead)(reason.message) ? Met.cases.LiveReadLost.make({}) : Met.cases.Unreadable.make({}))
  return O.none()
}

/**
 * The one defect the model's server sends in place of any failure its Api does not declare (a defect, an undeclared
 * error): node_modules/@alchemy.run/domain/src/internal.ts, `internalError`, read whole by its message.
 */
class Undeclared extends S.Opaque<Undeclared, { readonly brand: unique symbol }>()(
  S.Struct({ message: S.Literal("Internal server error") }).annotate({
    description: "The defect a model's server sends for a failure its Api does not declare."
  })
) {}
const isUndeclared = (error: unknown): boolean => error instanceof Error && S.is(Undeclared)(error)

/**
 * True for a failure that asking again may fix: the network, a server error, "too many requests". A typed refusal
 * (a role, a bad request, a missing record) gets the same answer every time, so it is never asked again. A model's
 * call is read the same way through its RPC error (`metOf`): its HTTP request by the same rule, and a socket's failure
 * as one that may pass. A protocol defect is not asked again here: a live read that lost its connection and an answer
 * that could not be decoded differ only in their message, and a live read is asked again by its own atom.
 */
export const isTransient = (error: unknown): boolean =>
  // The server's own 500, as the API's problem document: the request was fine, so another try may pass.
  S.is(HttpApiError.InternalServerErrorProblem)(error) || O.exists(metOf(error), passes)
