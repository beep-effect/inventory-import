/**
 * The layer's rules between `@tanstack/react-form` and Effect, with the shapes they work on: a path as TanStack names
 * a box, issues read into `Problems`, a field's codec from a reader, a rule over more than one field, the values a form
 * opens with, and problems put back on a mounted form. Nothing here renders and nothing holds state; the one
 * `makeForms` (`Form.runtime.ts`) is made from these.
 *
 * **Details**
 *
 * - A box's blank is its codec's constructor default, so a form opens from what differs.
 * - A refusal becomes `Problems`: the server's own paths, a tag the definition mapped, or the form's sentence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { AnyFormApi, DeepKeys, StandardSchemaV1Issue } from "@tanstack/react-form"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ErrorMessage } from "./values/ErrorMessage.value.ts"
import { FormSentence } from "./values/FormSentence.value.ts"
import { NoBoxIssues } from "./values/NoBoxIssues.value.ts"
import type { NormalizedFieldProblem } from "./values/NormalizedFieldProblem.value.ts"
import { Problems, noProblems } from "./values/Problems.value.ts"

/** A sentence of the form with no reference: a refusal, or what a schema said of no box.
 *
 * @category constructors
 */
export const plainSentence = (sentence: string): FormSentence => FormSentence.make({ sentence })

/**
 * One issue as a schema or a server reports it: where, and what to do. Standard Schema's own issue.
 *
 * @category models
 */
export type PathIssue = StandardSchemaV1Issue

const segment = (key: PropertyKey | { readonly key: PropertyKey }): PropertyKey => (P.isObject(key) ? key.key : key)

/**
 * A path as TanStack Form names a box: keys joined by a point, an array's index in brackets.
 *
 * **Example** (Addressing a field inside a repeated vendor)
 *
 * ```ts
 * import { boxPath } from "@inventory/form/Form.rules"
 *
 * boxPath(["vendors", 0, "name"]) // => "vendors[0].name"
 * ```
 *
 * @category converting
 */
export const boxPath = (path: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>): string =>
  A.reduce(path, "", (said, key) => {
    const part = segment(key)
    return P.isNumber(part) ? `${said}[${part}]` : Str.isEmpty(said) ? String(part) : `${said}.${String(part)}`
  })

/** Issues as `Problems`: the first sentence said of each box, and the first said of no box as the form's.
 *
 * @category converting
 */
export const problemsOf = (issues: ReadonlyArray<PathIssue>): Problems =>
  A.isReadonlyArrayEmpty(issues)
    ? noProblems
    : Problems.make(
        A.reduce(issues, { form: noProblems.form, fields: noProblems.fields }, (problems, issue) => {
          const path = O.fromNullishOr(issue.path).pipe(O.match({ onNone: A.empty, onSome: identity }), boxPath)
          if (Str.isEmpty(path)) {
            return {
              ...problems,
              form: O.orElse(problems.form, () => FormSentence.makeOption({ sentence: issue.message }))
            }
          }
          return R.has(problems.fields, path)
            ? problems
            : { ...problems, fields: R.set(problems.fields, path, issue.message) }
        })
      )

/** The sentence a raw error of TanStack's carries, when it carries one: text, or the text of its `message`.
 *
 * @category getters
 */
export const errorSentence = (error: unknown): O.Option<string> => ErrorMessage.decodeUnknownOption(error)

/** A raw error of TanStack's read as what it says of the whole form: a `FormSentence`, or the text it carries. */
const SaidOfForm = S.Union([
  S.toType(FormSentence),
  ErrorMessage.pipe(
    S.decodeTo(
      S.toType(FormSentence),
      SchemaTransformation.transform({ decode: plainSentence, encode: (said: FormSentence) => said.sentence })
    )
  )
])
  .annotate({ description: "What a raw form error says of the whole form" })
  .pipe(
    withStatics((schema) => ({
      decodeUnknownOption: S.decodeUnknownOption(schema)
    }))
  )

/**
 * What a raw error of TanStack's says of the whole form: a `FormSentence` as it is, a plain one from its text, or the
 * first issue a form-level validator said of no box, as TanStack groups a validator's issues by path.
 *
 * @category getters
 */
export const formSentence = (error: unknown): O.Option<FormSentence> =>
  O.orElse(SaidOfForm.decodeUnknownOption(error), () =>
    O.map(NoBoxIssues.decodeUnknownOption(error), (grouped) => plainSentence(A.headNonEmpty(grouped[""])))
  )

/**
 * What the layer cannot know and is handed once, by the package that owns the words: the sentence for a failed
 * submit, from the cause it failed with (`sayCause` in the app, which says a defect of a write as one that may have
 * gone through), with the reference of a failure on our side, none when the cause holds nothing to say; and the
 * issues a failure carries when the server refused the request box by box.
 *
 * @category models
 */
export interface Words {
  readonly formatIssue?: ReturnType<typeof SchemaIssue.makeFormatterStandardSchemaV1>

  readonly say: (cause: Cause.Cause<unknown>) => O.Option<FormSentence.Encoded>
  readonly issues: (error: unknown) => O.Option<ReadonlyArray<PathIssue>>
}

type FieldProblemInput = S.Struct.MakeIn<typeof NormalizedFieldProblem.fields>

/**
 * A problem a definition puts on one field of its own form: the path is checked against the form's fields.
 *
 * @category models
 */
export type FieldProblem<Values> = FieldProblemInput & { readonly path: DeepKeys<Values> }

type Tagged = { readonly _tag: string }

/**
 * For each tagged failure of a submit, optionally, the fields it is about. A tag left out is the form's sentence.
 *
 * @category models
 */
export type Refused<Values, E> = {
  readonly [Tag in Extract<E, Tagged>["_tag"]]?: (
    error: Extract<E, { readonly _tag: Tag }>
  ) => ReadonlyArray<FieldProblem<Values>>
}

/**
 * The fields a definition mapped a failure's tag to, when it mapped that tag. Effect's matcher finds the entry, so no
 * tag is read by hand.
 *
 * @category getters
 */
export const mappedFields: {
  /**
   * Data-last. Capture a form's refusal mapping for the failures it receives.
   *
   * **Example** (Reuse the form's mapping when a refusal arrives)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { mappedFields, type Refused } from "@inventory/form/Form.rules"
   *
   * type Values = { readonly name: string }
   * type Rejection = { readonly _tag: "NameInUse" }
   * const refused: Refused<Values, Rejection> = {
   *   NameInUse: () => [{ path: "name", message: "Use another name." }]
   * }
   *
   *
   * const fieldsFor = mappedFields<Values, Rejection>(refused)
   *
   * fieldsFor({ _tag: "NameInUse" })
   * // => O.some([{ path: "name" as const, message: "Use another name." }])
   * ```
   */
  <Values, E>(refused: Refused<Values, E>): (error: unknown) => O.Option<ReadonlyArray<FieldProblem<Values>>>
  /**
   * Data-first. Look up the refusal and its mapping in one call.
   *
   * **Example** (Leave an unmapped failure for the form-level message)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { mappedFields, type Refused } from "@inventory/form/Form.rules"
   *
   * type Values = { readonly name: string }
   * type Rejection = { readonly _tag: "NameInUse" }
   * const refused: Refused<Values, Rejection> = {
   *   NameInUse: () => [{ path: "name", message: "Use another name." }]
   * }
   *
   *
   * mappedFields<Values, Rejection>({ _tag: "Offline" }, refused)
   * // => O.none()
   * ```
   */
  <Values, E>(error: unknown, refused: Refused<Values, E>): O.Option<ReadonlyArray<FieldProblem<Values>>>
} = dual(
  2,
  // Typed for the lookup, as `installRejectionSentences` of `@inventory/client` is: the entry under a tag is given
  // only a failure of that tag, as `Refused` types it, which a lookup by the tag read at run time cannot show the
  // compiler.
  (error: Tagged, refused: Readonly<Record<string, (error: Tagged) => ReadonlyArray<FieldProblemInput>>>) =>
    Match.value(error).pipe(Match.tags(refused), Match.option)
)

type HasBlank<Field> = Field extends { readonly from: infer From }
  ? HasBlank<From>
  : Field extends { readonly "~type.constructor.default": "with-default" }
    ? true
    : false

type Typed<Field> = Field extends { readonly Encoded: infer Encoded } ? Encoded : never

/**
 * What a form is opened with: every field that has no blank of its own, and any other to open it on a value. Read
 * from the schema's typed side: a codec's `from` holds what is typed, and a struct's fields say which have a
 * constructor default. So a field given no blank and no value is a compile error, not an empty box.
 *
 * @category models
 */
export type Opening<Schema> = Schema extends { readonly from: infer From }
  ? Opening<From>
  : Schema extends { readonly fields: infer Fields }
    ? { readonly [Key in keyof Fields as HasBlank<Fields[Key]> extends true ? never : Key]: Typed<Fields[Key]> } & {
        readonly [Key in keyof Fields as HasBlank<Fields[Key]> extends true ? Key : never]?: Typed<Fields[Key]>
      }
    : Typed<Schema>

/**
 * The values a form opens with: every blank, then what the caller gave. No check runs: a blank is not valid.
 *
 * @category constructors
 */
export const filled: {
  /**
   * Data-last. Fix the opening values before supplying their field schema.
   *
   * **Example** (Reuse the opening values for a form's field schema)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { filled } from "@inventory/form/Form.rules"
   *
   * const Inputs = S.Struct({
   *   revision: S.Int,
   *   name: S.NonEmptyString.pipe(S.withConstructorDefault(Effect.succeed("")))
   * })
   *
   *
   * const open = filled<typeof Inputs>({ revision: 4, name: "Rivets" })
   *
   * open(Inputs)
   * // => { revision: 4, name: "Rivets" }
   * ```
   */
  <Schema extends S.ConstraintDecoder<unknown>>(initial: Opening<Schema>): (schema: Schema) => Schema["Encoded"]
  /**
   * Data-first. Read opening values and fallbacks from the schema now.
   *
   * **Example** (Open the invalid blank so the person can type)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { filled } from "@inventory/form/Form.rules"
   *
   * const Inputs = S.Struct({
   *   revision: S.Int,
   *   name: S.NonEmptyString.pipe(S.withConstructorDefault(Effect.succeed("")))
   * })
   *
   *
   * filled(Inputs, { revision: 4 })
   * // => { revision: 4, name: "" }
   * ```
   */
  <Schema extends S.ConstraintDecoder<unknown>>(schema: Schema, initial: Opening<Schema>): Schema["Encoded"]
} = dual(
  2,
  // Typed for the call, as `mappedFields` is: `Opening` is the type of this `make`'s input, read from the schema, and
  // Effect's own type for it does not carry the typed side's constructor defaults through a codec.
  (schema: S.Top, initial: unknown): unknown => S.toEncoded(schema).make(initial, { disableChecks: true })
)

/**
 * A rule over more than one field: the field its sentence is shown on, and the sentence when it is broken.
 *
 * @category models
 */
export interface Across<Values> {
  readonly path: DeepKeys<Values>
  readonly problem: (values: Values) => O.Option<string>
}

/**
 * The field schema, validation rules and submission that define a form.
 *
 * @category models
 */
export interface FormSpec<Schema extends S.ConstraintDecoder<unknown>, A, E> {
  /**
   * Reads what was typed into what is sent, one codec for each field. Its encoded side is what the form holds, each
   * blank a constructor default (SF-5), and its issues are the fields' problems.
   */
  readonly schema: Schema
  /** The rules over more than one field. Read from what was typed, so they are said with the fields' own. */
  readonly across?: ReadonlyArray<Across<Schema["Encoded"]>>
  /** Sends what was read. `values` is what was typed, for a write that may be offered again. */
  readonly submit: {
    (context: {
      readonly values: Schema["Encoded"]
    }): (payload: Schema["Type"]) => Effect.Effect<A, E, Scope.Scope | AtomRegistry.AtomRegistry>
    (
      payload: Schema["Type"],
      context: { readonly values: Schema["Encoded"] }
    ): Effect.Effect<A, E, Scope.Scope | AtomRegistry.AtomRegistry>
  }
  readonly refused?: Refused<Schema["Encoded"], E>
}

/**
 * A form TanStack opened, named by its own id (a new one for each form opened): what that form's own submit and
 * press atoms are kept by (`submitOf(form)`, `pressOf(form)`), so an id is all they hold of it.
 *
 * @category models
 */
export interface OpenedForm {
  readonly formId: AnyFormApi["formId"]
}

/**
 * The part of a mounted form that Save presses: TanStack's own submit, which checks what was typed first, the
 * error map a Save that itself failed is said on, and the id its own atoms are kept by.
 *
 * @category models
 */
export interface Pressable extends ErrorsHolder, OpenedForm {
  readonly handleSubmit: AnyFormApi["handleSubmit"]
}

/**
 * What the submit atom is written with: what was typed, and the form it was typed in, to put a refusal back on. A
 * screen whose save is a callback it was handed (a panel's `save`) gives `onDone`: it is handed what the submit
 * returned, once the submit succeeded, and never after a refusal.
 *
 * @category models
 */
export interface Submission<Values, A = unknown> {
  readonly values: Values
  readonly form: ErrorsHolder
  readonly onDone?: (result: A) => void
}

/**
 * A rule over more than one field, said on one of them.
 *
 * **Example** (Putting a closing-date conflict on the active field)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { across } from "@inventory/form/Form.rules"
 *
 * const check = across<{ active: boolean; closedOn: string }>()("active", ({ active, closedOn }) =>
 *   active && closedOn !== "" ? O.some("An active supplier cannot have a closing date.") : O.none()
 * )
 * check.path
 * // => "active"
 * O.getOrNull(check.problem({ active: true, closedOn: "2026-03-04" }))
 * // => "An active supplier cannot have a closing date."
 * O.isNone(check.problem({ active: false, closedOn: "2026-03-04" }))
 * // => true
 * ```
 *
 * @category constructors
 */
export const across =
  <Values>() =>
  (path: DeepKeys<Values>, problem: (values: Values) => O.Option<string>): Across<Values> => ({ path, problem })

/**
 * A field's codec from a reader: the text typed, read once into a value or refused with the reader's sentence.
 * Give an annotated source to document the encoded text key.
 *
 * **Example** (Reading whole counts and showing them as digits)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { fieldCodec } from "@inventory/form/Form.rules"
 *
 * const count = fieldCodec(S.Finite)({
 *   read: (text) => /^\d+$/.test(text) ? Result.succeed(Number(text)) : Result.fail("Use whole digits."),
 *   show: String
 * })
 * await Effect.runPromise(S.decodeEffect(count)("007"))
 * // => 7
 * await Effect.runPromise(S.encodeEffect(count)(7))
 * // => "7"
 * Result.isFailure(S.decodeResult(count)("three"))
 * // => true
 * ```
 *
 * @category constructors
 */
export const fieldCodec =
  <To extends S.Top>(to: To) =>
  (reading: {
    readonly source?: S.String
    readonly read: (text: string) => Result.Result<To["Encoded"], string>
    readonly show: (value: To["Encoded"]) => string
  }) =>
    O.match(O.fromUndefinedOr(reading.source), { onNone: () => S.String, onSome: identity }).pipe(
      S.withConstructorDefault(Effect.succeed("")),
      S.decodeTo(
        to,
        SchemaTransformation.transformEffect({
          decode: (text: string) =>
            Result.match(reading.read(text), {
              onFailure: (message) => Effect.fail(new SchemaIssue.InvalidValue({ message }, O.some(text))),
              onSuccess: (value) => Effect.succeed(value)
            }),
          encode: (value: To["Encoded"]) => Effect.succeed(reading.show(value))
        })
      )
    )

/** What the layer writes to a form's error map: a sentence for the form, if any, and one for each box. */
interface Written {
  readonly form?: unknown
  readonly fields: Readonly<Record<string, unknown>>
}

/**
 * What TanStack keeps of a box it registered: the box's field while it is drawn, and null once it is not. TanStack
 * keeps the entry after the box unmounts, so the entry alone does not say the box is on screen.
 *
 * @category models
 */
export interface FieldEntry {
  readonly instance: object | null
}

/**
 * The part of a form the layer writes problems to: its registered boxes, by path, and its error map.
 *
 * @category models
 */
export interface ErrorsHolder {
  readonly fieldInfo: { readonly [path: string]: FieldEntry | undefined }
  // A method, so a form's own `setErrorMap` is taken here: TanStack types a slot's errors from that slot's validator,
  // and a refusal is no validator's. The one place the layer writes past that type; what it writes is the shape
  // `setErrorMap` reads (`{ form, fields }`).
  setErrorMap(errorMap: { readonly onSubmit?: Written | undefined; readonly onServer?: Written | undefined }): void
}

/**
 * Where a problem is put. `onServer` holds a refusal, from a submit just refused or a form opened again on one: kept
 * when a box is left, cleared as the form is corrected. `onSubmit` is cleared by TanStack on any check, a blur's too.
 *
 * @category models
 */
// literal-case: TanStack Form's errorMap keys, which these must equal
export type ProblemsKey = "onSubmit" | "onServer"

/** Whether the form draws the box at `path` now: a registered box whose field is live, not one left after unmount. */
const drawsBox: {
  (path: string): (form: ErrorsHolder) => boolean
  (form: ErrorsHolder, path: string): boolean
} = dual(2, (form: ErrorsHolder, path: string): boolean =>
  R.get(form.fieldInfo, path).pipe(
    O.flatMap(O.fromUndefinedOr),
    O.exists((entry) => P.isNotNull(entry.instance))
  )
)

/**
 * Problems as they can be shown on a mounted form: each on its box when the form draws that box, and every other one
 * said of the form after the form's own sentence, which keeps its reference, so no reason is lost on a box that is
 * not on screen.
 *
 * @category converting
 */
export const shownOn: {
  /**
   * Data-last. Prepare the problems before consulting a mounted form.
   *
   * **Example** (Keep the explanation when a field is absent)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { type ErrorsHolder, shownOn } from "@inventory/form/Form.rules"
   * import { Problems } from "@inventory/form/values/Problems.value"
   *
   * const form: ErrorsHolder = { fieldInfo: { name: { instance: {} } }, setErrorMap: () => undefined }
   * const problems = Problems.make({ fields: { name: "Check the name.", date: "Check the date." } })
   *
   *
   * const display = shownOn(problems)
   * const shown = display(form)
   *
   * O.map(shown.form, (said) => said.sentence)
   * // => O.some("Check the date.")
   * ```
   */
  (problems: Problems): (form: ErrorsHolder) => Problems
  /**
   * Data-first. Consult the form and its problems together.
   *
   * **Example** (Keep a field problem when the form draws that field)
   *
   * ```ts
   * import { type ErrorsHolder, shownOn } from "@inventory/form/Form.rules"
   * import { Problems } from "@inventory/form/values/Problems.value"
   *
   * const form: ErrorsHolder = { fieldInfo: { name: { instance: {} } }, setErrorMap: () => undefined }
   * const problems = Problems.make({ fields: { name: "Check the name.", date: "Check the date." } })
   *
   *
   * shownOn(form, problems).fields
   * // => { name: "Check the name." }
   * ```
   */
  (form: ErrorsHolder, problems: Problems): Problems
} = dual(2, (form: ErrorsHolder, problems: Problems): Problems => {
  const [fields, absent] = R.partition(problems.fields, (sentence, path) =>
    drawsBox(form, path) ? Result.succeed(sentence) : Result.fail(sentence)
  )
  const strays = R.values(absent)
  return Problems.make({
    form: O.match(problems.form, {
      onNone: () =>
        A.isReadonlyArrayNonEmpty(strays) ? FormSentence.makeOption({ sentence: A.join(strays, " ") }) : O.none(),
      onSome: (said) =>
        O.some(
          A.isReadonlyArrayNonEmpty(strays)
            ? FormSentence.make({ sentence: A.join([said.sentence, ...strays], " "), reference: said.reference })
            : said
        )
    }),
    fields
  })
})

/** Problems put on a mounted form's error map under `key`, each where `shownOn` says it can be shown.
 *
 * @category programs
 */
export const putProblems: {
  /**
   * Data-last. Prepare the error slot and the refusal before a form is available.
   *
   * **Example** (Put the server refusal back on a mounted form)
   *
   * ```ts
   * import { type ErrorsHolder, putProblems } from "@inventory/form/Form.rules"
   * import { Problems } from "@inventory/form/values/Problems.value"
   *
   * const recorded: Array<Parameters<ErrorsHolder["setErrorMap"]>[0]> = []
   * const form: ErrorsHolder = {
   *   fieldInfo: { name: { instance: {} } },
   *   setErrorMap: (map) => {
   *     recorded.push(map)
   *   }
   * }
   * const problems = Problems.make({ fields: { name: "Check the name." } })
   *
   *
   * const putRefusal = putProblems("onServer", problems)
   * putRefusal(form)
   *
   * recorded[0]?.onServer?.fields
   * // => { name: "Check the name." }
   * ```
   */
  (key: ProblemsKey, problems: Problems): (form: ErrorsHolder) => void
  /**
   * Data-first. Choose the form, error slot and problems together.
   *
   * **Example** (Write the validation problem into the submit slot)
   *
   * ```ts
   * import { type ErrorsHolder, putProblems } from "@inventory/form/Form.rules"
   * import { Problems } from "@inventory/form/values/Problems.value"
   *
   * const recorded: Array<Parameters<ErrorsHolder["setErrorMap"]>[0]> = []
   * const form: ErrorsHolder = {
   *   fieldInfo: { name: { instance: {} } },
   *   setErrorMap: (map) => {
   *     recorded.push(map)
   *   }
   * }
   * const problems = Problems.make({ fields: { name: "Check the name." } })
   *
   *
   * putProblems(form, "onSubmit", problems)
   *
   * recorded[0]?.onSubmit?.fields
   * // => { name: "Check the name." }
   * ```
   */
  (form: ErrorsHolder, key: ProblemsKey, problems: Problems): void
} = dual(3, (form: ErrorsHolder, key: ProblemsKey, problems: Problems): void => {
  const shown = shownOn(form, problems)
  const written: Written = { ...R.getSomes({ form: shown.form }), fields: shown.fields }
  form.setErrorMap({ [key]: written })
})

/**
 * The part of a form the layer reads its state from: TanStack's store.
 *
 * @category models
 */
export interface StateHolder<State> {
  readonly store: {
    readonly state: State
    subscribe(listener: () => void): { unsubscribe(): void }
  }
}
