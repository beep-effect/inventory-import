/**
 * The layer between `@tanstack/react-form` and Effect: a form is declared once, from the schema of what its boxes hold
 * and the codec that reads them into what is sent. Nothing here renders; `Form.screen.tsx` holds the React half.
 *
 * - The boxes' blanks are the schema's constructor defaults, so a form opens from what differs.
 * - TanStack Form validates with the codec as a Standard Schema, and puts each issue on its box.
 * - The submit is an atom: it decodes what was typed, once, and runs the Effect it was given.
 * - A refusal becomes `Problems`: the server's own paths, a tag the definition mapped, or the form's sentence.
 *
 * @packageDocumentation
 */
import { formOptions, revalidateLogic } from "@tanstack/react-form"
import type { DeepKeys } from "@tanstack/react-form"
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

/** What a schema refused, as `Problems`. */
export const problemsOfSchemaError = (error: S.SchemaError): Problems => problemsOf(formatIssue(error.issue).issues)

/**
 * What the layer cannot know and is handed once, by the package that owns the words: the sentence for any failure
 * (`sayError` in the app), and the issues a failure carries when the server refused the request box by box.
 */
export interface Words {
  readonly say: (error: unknown) => string
  readonly issues: (error: unknown) => O.Option<ReadonlyArray<PathIssue>>
}

/** A problem a definition puts on one box of its own form: the path is checked against the form's boxes. */
export interface BoxProblem<Values> {
  readonly path: DeepKeys<Values>
  readonly message: string
}

type Tagged = { readonly _tag: string }

/** For each tagged failure of a submit, optionally, the boxes it is about. A tag left out is the form's sentence. */
export type Refused<Values, E> = {
  readonly [Tag in Extract<E, Tagged>["_tag"]]?: (
    error: Extract<E, { readonly _tag: Tag }>
  ) => ReadonlyArray<BoxProblem<Values>>
}

/** The schema of what a form's boxes hold: its `make` fills each blank from the constructor defaults. */
export interface BoxesSchema<Values, Make> extends S.Codec<Values, Values> {
  make(input: Make, options?: { readonly disableChecks?: boolean }): Values
}

export interface FormSpec<Values, Make, Payload, A, E> {
  /** What the boxes hold as typed, each blank a constructor default (SF-5). */
  readonly boxes: BoxesSchema<Values, Make>
  /** Reads the boxes into what is sent; its issues are the boxes' problems. */
  readonly schema: S.Codec<Payload, Values>
  /** Sends what was read. `values` is what was typed, for a write that may be offered again. */
  readonly submit: (
    payload: Payload,
    context: { readonly values: Values }
  ) => Effect.Effect<A, E, Scope.Scope | AtomRegistry.AtomRegistry>
  readonly refused?: Refused<Values, E>
}

const isTagged = (error: unknown): error is Tagged => P.hasProperty(error, "_tag") && P.isString(error._tag)

/**
 * One form, defined: everything about it that is not drawn. `words` is the app's; `spec` is the form's.
 *
 * @example makeForms(words).make({ boxes: ItemBoxes, schema: ItemEditForm, submit: (edit) => save(edit) })
 */
const define = <Values, Make, Payload, A, E>(words: Words, spec: FormSpec<Values, Make, Payload, A, E>) => {
  const decode = S.decodeUnknownResult(spec.schema, { errors: "all" })
  const validator = S.toStandardSchemaV1(spec.schema)

  /** The boxes a form opens with: every blank, then what the caller gave. No check runs: a blank is not valid. */
  const blank = (initial: Make): Values => spec.boxes.make(initial, { disableChecks: true })

  /** What was typed, read: what is sent, or every problem at once. */
  const read = (values: Values): Result.Result<Payload, Problems> =>
    Result.mapError(decode(values), problemsOfSchemaError)

  // The one place a tag picks its function: the table's type ties each tag to its own failure, which a lookup by
  // the tag read at run time cannot show the compiler.
  const table = (spec.refused ?? {}) as Readonly<
    Record<string, ((error: unknown) => ReadonlyArray<{ readonly path: string; readonly message: string }>) | undefined>
  >
  const mapped = (error: unknown): O.Option<Problems> =>
    isTagged(error)
      ? O.map(O.fromNullishOr(table[error._tag]), (boxes) => ({
          form: O.none(),
          fields: R.fromEntries(A.map(boxes(error), (box) => [box.path, box.message] as const))
        }))
      : O.none()

  /**
   * A failed submit as `Problems`: what the schema refused, else the server's own issues by path, else the boxes
   * the definition mapped the failure's tag to, else the app's sentence for it, said of the form.
   */
  const refusal = (cause: Cause.Cause<E | S.SchemaError>): Problems =>
    O.match(Cause.findErrorOption(cause), {
      onNone: () => saidOfForm(words.say(Cause.squash(cause))),
      onSome: (error) =>
        S.isSchemaError(error)
          ? problemsOfSchemaError(error)
          : words.issues(error).pipe(
              O.map(problemsOf),
              O.orElse(() => mapped(error)),
              O.getOrElse(() => saidOfForm(words.say(error)))
            )
    })

  /** What a submit does with what was typed: reads it, once, and sends what was read. */
  const run = (values: Values): Effect.Effect<A, E | S.SchemaError, Scope.Scope | AtomRegistry.AtomRegistry> =>
    Effect.flatMap(S.decodeEffect(spec.schema, { errors: "all" })(values), (payload) =>
      spec.submit(payload, { values })
    )

  /** The submit as an atom: `waiting` while it runs, its typed failure kept. Written with what was typed. */
  const submit = Atom.fn<Values>()(run)

  /**
   * TanStack Form's `onSubmit`, over whatever runs the submit to an `Exit`: the atom above from a screen
   * (`useAtomSet(form.submit, { mode: "promiseExit" })`), `Effect.runPromiseExit(form.run(values))` from a test.
   * A failure is put on the form, each problem on its box.
   */
  const onSubmit =
    (send: (values: Values) => Promise<Exit.Exit<A, E | S.SchemaError>>) =>
    (props: { readonly value: Values; readonly formApi: ErrorsHolder }): Promise<void> =>
      send(props.value).then((exit) => {
        if (Exit.isFailure(exit)) putProblems(props.formApi, "onSubmit", refusal(exit.cause))
      })

  /**
   * TanStack Form's options for this form: the boxes it opens with, and the house rule for when a box shows its
   * problem (on Save, every problem at once; after that, as the person types).
   */
  const options = (initial: Make) =>
    formOptions({
      defaultValues: blank(initial),
      validationLogic: revalidateLogic({ mode: "submit", modeAfterSubmission: "change" }),
      validators: { onDynamic: validator }
    })

  return { spec, blank, read, refusal, run, submit, onSubmit, options, validator, put: putProblems }
}

/** Builds the `make` of every form of one app, from the app's words. */
export const makeForms = (words: Words) => ({
  make: <Values, Make, Payload, A, E>(spec: FormSpec<Values, Make, Payload, A, E>) => define(words, spec)
})

/** A defined form. */
export type FormDefinition<Values, Make, Payload, A, E> = ReturnType<typeof define<Values, Make, Payload, A, E>>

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
