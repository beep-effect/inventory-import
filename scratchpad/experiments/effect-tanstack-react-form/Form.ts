/**
 * The layer between `@tanstack/react-form` and Effect: a form is declared once, from the schema of what its boxes hold
 * and the codec that reads them into what is sent. Nothing here renders; `Form.screen.tsx` holds the React half.
 *
 * - A box's blank is its codec's constructor default, so a form opens from what differs.
 * - TanStack Form validates with the codec as a Standard Schema, and puts each issue on its box.
 * - The submit is an atom: it decodes what was typed, once, and runs the Effect it was given.
 * - A refusal becomes `Problems`: the server's own paths, a tag the definition mapped, or the form's sentence.
 *
 * @packageDocumentation
 */
import { formOptions, revalidateLogic } from "@tanstack/react-form"
import type { DeepKeys, StandardSchemaV1 } from "@tanstack/react-form"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

/** What is wrong with a form: a sentence for the form as a whole, and one for each box, by the box's path. */
export const Problems = S.Struct({
  form: S.Option(S.String).annotateKey({ description: "What is wrong that no one box holds" }),
  fields: S.Record(S.String, S.String).annotateKey({ description: "What to change in a box, by the box's path" })
}).annotate({ identifier: "Problems", description: "Every reason a form cannot be sent, said where it can be repaired" })
export type Problems = typeof Problems.Type

/** A form with nothing wrong. */
export const noProblems: Problems = Problems.make({ form: O.none(), fields: {} })

/** A sentence about the form as a whole, and no box. */
export const saidOfForm = (sentence: string): Problems => Problems.make({ form: O.some(sentence), fields: {} })

/** Whether anything is wrong. */
export const hasProblems = (problems: Problems): boolean => O.isSome(problems.form) || !R.isEmptyRecord(problems.fields)

/** One issue as a schema or a server reports it: where, and what to do. */
export interface PathIssue {
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined
  readonly message: string
}

const segment = (key: PropertyKey | { readonly key: PropertyKey }): PropertyKey => (P.isObject(key) ? key.key : key)

/**
 * A path as TanStack Form names a box: keys joined by a point, an array's index in brackets.
 *
 * @example boxPath(["vendors", 0, "name"]) // "vendors[0].name"
 */
export const boxPath = (path: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>): string =>
  A.reduce(path, "", (said, key) => {
    const part = segment(key)
    return P.isNumber(part) ? `${said}[${part}]` : said === "" ? String(part) : `${said}.${String(part)}`
  })

/** Issues as `Problems`: the first sentence said of each box, and the first said of no box as the form's. */
export const problemsOf = (issues: ReadonlyArray<PathIssue>): Problems =>
  A.reduce(issues, noProblems, (problems, issue) => {
    const path = boxPath(issue.path ?? [])
    return path === ""
      ? { ...problems, form: O.orElse(problems.form, () => O.some(issue.message)) }
      : R.has(problems.fields, path)
        ? problems
        : { ...problems, fields: { ...problems.fields, [path]: issue.message } }
  })

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()

/**
 * What the layer cannot know and is handed once, by the package that owns the words: the sentence for any failure
 * (`sayError` in the app), and the issues a failure carries when the server refused the request box by box.
 */
export interface Words {
  readonly say: (error: unknown) => string
  readonly issues: (error: unknown) => O.Option<ReadonlyArray<PathIssue>>
}

/** A problem a definition puts on one field of its own form: the path is checked against the form's fields. */
export interface FieldProblem<Values> {
  readonly path: DeepKeys<Values>
  readonly message: string
}

type Tagged = { readonly _tag: string }

/** For each tagged failure of a submit, optionally, the fields it is about. A tag left out is the form's sentence. */
export type Refused<Values, E> = {
  readonly [Tag in Extract<E, Tagged>["_tag"]]?: (
    error: Extract<E, { readonly _tag: Tag }>
  ) => ReadonlyArray<FieldProblem<Values>>
}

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
 */
export type Opening<Schema> = Schema extends { readonly from: infer From }
  ? Opening<From>
  : Schema extends { readonly fields: infer Fields }
    ? { readonly [Key in keyof Fields as HasBlank<Fields[Key]> extends true ? never : Key]: Typed<Fields[Key]> } & {
        readonly [Key in keyof Fields as HasBlank<Fields[Key]> extends true ? Key : never]?: Typed<Fields[Key]>
      }
    : Typed<Schema>

/** A rule over more than one field: the field its sentence is shown on, and the sentence when it is broken. */
export interface Across<Values> {
  readonly path: DeepKeys<Values>
  readonly problem: (values: Values) => O.Option<string>
}

/**
 * What was typed could not be read: the problems, each on its field. The failure of a submit that never reached
 * its Effect. A screen does not meet it: TanStack Form validates before it submits.
 */
export class Unreadable extends S.TaggedError<Unreadable, { readonly brand: unique symbol }>()("Unreadable", {
  problems: Problems
}) {}

export interface FormSpec<Schema extends S.ConstraintDecoder<unknown>, A, E> {
  /**
   * Reads what was typed into what is sent, one codec for each field. Its encoded side is what the form holds, each
   * blank a constructor default (SF-5), and its issues are the fields' problems.
   */
  readonly schema: Schema
  /** The rules over more than one field. Read from what was typed, so they are said with the fields' own. */
  readonly across?: ReadonlyArray<Across<Schema["Encoded"]>>
  /** Sends what was read. `values` is what was typed, for a write that may be offered again. */
  readonly submit: (
    payload: Schema["Type"],
    context: { readonly values: Schema["Encoded"] }
  ) => Effect.Effect<A, E, Scope.Scope | AtomRegistry.AtomRegistry>
  readonly refused?: Refused<Schema["Encoded"], E>
}

const isTagged = (error: unknown): error is Tagged => P.hasProperty(error, "_tag") && P.isString(error._tag)

/**
 * One form, defined: everything about it that is not drawn. `words` is the app's; `spec` is the form's.
 *
 * @example makeForms(words).make({ schema: ItemEditForm, across: [activeRule], submit: (edit) => save(edit) })
 */
const define = <Schema extends S.ConstraintDecoder<unknown>, A, E>(words: Words, spec: FormSpec<Schema, A, E>) => {
  type Values = Schema["Encoded"]
  type Payload = Schema["Type"]
  const typed = S.toEncoded(spec.schema)
  const decode = S.decodeUnknownResult(spec.schema, { errors: "all" })

  /** The values a form opens with: every blank, then what the caller gave. No check runs: a blank is not valid. */
  // `Opening` is the type of this `make`'s input, read from the schema: Effect's own type for it does not carry the
  // typed side's constructor defaults through a codec.
  const blank = (initial: Opening<Schema>): Values => typed.make(initial as never, { disableChecks: true })

  const brokenAcross = (values: Values): ReadonlyArray<PathIssue> =>
    A.getSomes(
      A.map(spec.across ?? [], (rule) => O.map(rule.problem(values), (message) => ({ path: [rule.path], message })))
    )

  /** What was typed, read: what is sent, or every problem at once, a rule over two fields with the fields' own. */
  const read = (values: Values): Result.Result<Payload, Problems> => {
    const across = brokenAcross(values)
    return Result.match(decode(values), {
      onFailure: (error) => Result.fail(problemsOf([...formatIssue(error.issue).issues, ...across])),
      onSuccess: (payload) => (A.isReadonlyArrayNonEmpty(across) ? Result.fail(problemsOf(across)) : Result.succeed(payload))
    })
  }

  /**
   * `read` as the Standard Schema TanStack Form validates with. A rule's path is a field's whole path, as TanStack
   * names it, so it is one segment here.
   */
  const validator: StandardSchemaV1<Values, Payload> = {
    "~standard": {
      version: 1,
      vendor: "inventory-form",
      validate: (values) => {
        const across = brokenAcross(values as Values)
        return Result.match(decode(values), {
          onFailure: (error) => ({ issues: [...formatIssue(error.issue).issues, ...across] }),
          onSuccess: (value) => (A.isReadonlyArrayNonEmpty(across) ? { issues: across } : { value })
        })
      }
    }
  }

  // The one place a tag picks its function: the table's type ties each tag to its own failure, which a lookup by
  // the tag read at run time cannot show the compiler.
  const table = (spec.refused ?? {}) as Readonly<
    Record<string, ((error: unknown) => ReadonlyArray<{ readonly path: string; readonly message: string }>) | undefined>
  >
  const mapped = (error: unknown): O.Option<Problems> =>
    isTagged(error)
      ? O.map(O.fromNullishOr(table[error._tag]), (fields) => ({
          form: O.none(),
          fields: R.fromEntries(A.map(fields(error), (field) => [field.path, field.message] as const))
        }))
      : O.none()

  /**
   * A failed submit as `Problems`: what could not be read, else the server's own issues by path, else the fields
   * the definition mapped the failure's tag to, else the app's sentence for it, said of the form.
   */
  const refusal = (cause: Cause.Cause<E | Unreadable>): Problems =>
    O.match(Cause.findErrorOption(cause), {
      onNone: () => saidOfForm(words.say(Cause.squash(cause))),
      onSome: (error) =>
        S.is(Unreadable)(error)
          ? error.problems
          : words.issues(error).pipe(
              O.map(problemsOf),
              O.orElse(() => mapped(error)),
              O.getOrElse(() => saidOfForm(words.say(error)))
            )
    })

  /** What a submit does with what was typed: reads it, once, and sends what was read. */
  const run = (values: Values): Effect.Effect<A, E | Unreadable, Scope.Scope | AtomRegistry.AtomRegistry> =>
    Result.match(read(values), {
      onFailure: (problems) => Effect.fail(Unreadable.make({ problems })),
      onSuccess: (payload) => spec.submit(payload, { values })
    })

  /** The submit as an atom: `waiting` while it runs, its typed failure kept. Written with what was typed. */
  const submit = Atom.fn<Values>()(run)

  /**
   * TanStack Form's `onSubmit`, over whatever runs the submit to an `Exit`: the atom above from a screen
   * (`useAtomSet(form.submit, { mode: "promiseExit" })`), `Effect.runPromiseExit(form.run(values))` from a test.
   * A failure is put on the form, each problem on its field.
   */
  const onSubmit =
    (send: (values: Values) => Promise<Exit.Exit<A, E | Unreadable>>) =>
    (props: { readonly value: Values; readonly formApi: ErrorsHolder }): Promise<void> =>
      send(props.value).then((exit) => {
        if (Exit.isFailure(exit)) putProblems(props.formApi, "onSubmit", refusal(exit.cause))
      })

  /**
   * TanStack Form's options for this form: the values it opens with, and the house rule for when a field shows its
   * problem (on Save, every problem at once; after that, as the person types).
   */
  const options = (initial: Opening<Schema>) =>
    formOptions({
      defaultValues: blank(initial),
      validationLogic: revalidateLogic({ mode: "submit", modeAfterSubmission: "change" }),
      validators: { onDynamic: validator }
    })

  return { spec, blank, read, refusal, run, submit, onSubmit, options, validator, put: putProblems }
}

/** Builds the `make` of every form of one app, from the app's words. */
export const makeForms = (words: Words) => ({
  make: <Schema extends S.ConstraintDecoder<unknown>, A, E>(spec: FormSpec<Schema, A, E>) => define(words, spec)
})

/** A defined form. */
export type FormDefinition<Schema extends S.ConstraintDecoder<unknown>, A, E> = ReturnType<
  typeof define<Schema, A, E>
>

/**
 * A rule over more than one field, said on one of them.
 *
 * @example across<ItemValues>()("isActive", (typed) => ...)
 */
export const across =
  <Values>() =>
  (path: DeepKeys<Values>, problem: (values: Values) => O.Option<string>): Across<Values> => ({ path, problem })

/**
 * A field's codec from a reader: the text typed, read once into a value or refused with the reader's sentence.
 *
 * @example fieldCodec(S.Number)({ read: (text) => ..., show: (count) => `${count}` })
 */
export const fieldCodec =
  <To extends S.Top>(to: To) =>
  (reading: {
    readonly read: (text: string) => Result.Result<To["Encoded"], string>
    readonly show: (value: To["Encoded"]) => string
  }) =>
  S.String.pipe(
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

/** The part of a form the layer writes problems to: its registered boxes, and its error map. */
export interface ErrorsHolder {
  readonly fieldInfo: object
  readonly setErrorMap: (errorMap: never) => void
}

/** Where a problem is put: a submit just refused, or a form opened again on a refusal. TanStack clears both as the form is corrected. */
export type ProblemsKey = "onSubmit" | "onServer"

/**
 * Problems as they can be shown on a mounted form: each on its box when the form has that box, and every other one
 * said of the form, so no reason is lost on a box that is not on screen.
 */
const shownOn = (form: ErrorsHolder, problems: Problems): Problems => {
  const onScreen = (_: string, path: string): boolean => P.hasProperty(form.fieldInfo, path)
  const strays = R.values(R.filter(problems.fields, (sentence, path) => !onScreen(sentence, path)))
  return {
    form: O.orElse(problems.form, () => (A.isReadonlyArrayNonEmpty(strays) ? O.some(A.join(strays, " ")) : O.none())),
    fields: R.filter(problems.fields, onScreen)
  }
}

const putProblems = (form: ErrorsHolder, key: ProblemsKey, problems: Problems): void => {
  const shown = shownOn(form, problems)
  // TanStack types a slot's errors from that slot's validator, and a refusal is no validator's: the one place the
  // layer writes past that type. What is written is the shape `setErrorMap` reads (`{ form, fields }`).
  const write = form.setErrorMap as (errorMap: unknown) => void
  write({ [key]: { form: O.getOrUndefined(shown.form), fields: shown.fields } })
}

/** The part of a form the layer reads its state from: TanStack's store. */
export interface StateHolder<State> {
  readonly store: {
    readonly state: State
    subscribe(listener: () => void): { unsubscribe(): void }
  }
}

const states = Atom.family((form: StateHolder<unknown>) =>
  Atom.readable<unknown>((get) => {
    const subscription = form.store.subscribe(() => get.setSelf(form.store.state))
    get.addFinalizer(() => subscription.unsubscribe())
    return form.store.state
  })
)

/**
 * A mounted form's state as an atom, so another atom reads what TanStack's store holds. One atom for each form.
 *
 * @example registry.get(formState(form)).isSubmitting
 */
// The family is keyed by the form, so the atom it returns for a form holds that form's state and no other.
export const formState = <State>(form: StateHolder<State>): Atom.Atom<State> => states(form) as Atom.Atom<State>
