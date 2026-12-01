/**
 * The layer between `@tanstack/react-form` and Effect: a form is declared once, from the schema of what its boxes hold
 * and the codec that reads them into what is sent. Nothing here renders; `FormHook.component.tsx` holds the React half.
 *
 * - A box's blank is its codec's constructor default, so a form opens from what differs.
 * - TanStack Form validates with the codec as a Standard Schema, and puts each issue on its box.
 * - The submit is an atom: it decodes what was typed, once, and runs the Effect it was given.
 * - A refusal becomes `Problems`: the server's own paths, a tag the definition mapped, or the form's sentence.
 *
 * Graduated from the scratchpad's `effect-tanstack-react-form` (goals/forms, step 2).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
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
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type {
  AnyFormApi,
  DeepKeys,
  StandardSchemaV1,
  StandardSchemaV1Issue,
  ValidationLogicFn
} from "@tanstack/react-form"
import { formOptions, revalidateLogic } from "@tanstack/react-form"

import { normalizedFieldProblem } from "./internal/NormalizedFieldProblem.ts"
import { $FormId } from "./internal/identity.ts"

const $I = $FormId.create("Form")

const revalidate = revalidateLogic({ mode: "submit", modeAfterSubmission: "change" })

/** Entering or leaving a box is not a correction. Keep server field errors on blur, including when focus moves. */
const validationLogic: ValidationLogicFn = (props) =>
  revalidate({
    ...props,
    runValidation: ({ validators, form }) =>
      props.runValidation({
        validators:
          props.event.type === "blur" ? A.filter(validators, (validator) => validator?.cause !== "server") : validators,
        form
      })
  })

/**
 * What is said of a form as a whole: the sentence, and the reference of a failure on our side, the id a person quotes
 * (`docs/standards/errors.md`), drawn on a line of its own under it. A refusal has none.
 */
export class FormSentence extends S.Opaque<FormSentence, { readonly brand: unique symbol }>()(
  S.Struct({
    sentence: S.String.pipe($I.annoteKey("FormSentence.sentence", { description: "What happened, and what to do" })),
    reference: S.Option(S.String).pipe(
      $I.annoteKey("FormSentence.reference", { description: "The reference of a failure on our side, if any" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annoteSchema("FormSentence", {
      description: "A sentence said of a whole form, with the reference of a failure on our side"
    })
  )
) {
  static readonly is = S.is(FormSentence)
}

/** `FormSentence` as it is encoded. */
export declare namespace FormSentence {
  export interface Encoded {
    readonly sentence: string
    readonly reference: O.Option<string>
  }
}

/** A sentence of the form with no reference: a refusal, or what a schema said of no box. */
export const plainSentence = (sentence: string): FormSentence => FormSentence.make({ sentence })

/** What is wrong with a form: a sentence for the form as a whole, and one for each box, by the box's path. */
export class Problems extends S.Opaque<Problems, { readonly brand: unique symbol }>()(
  S.Struct({
    form: S.Option(FormSentence).pipe(
      $I.annoteKey("Problems.form", { description: "What is wrong that no one box holds" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fields: S.Record(S.String, S.String).pipe(
      $I.annoteKey("Problems.fields", { description: "What to change in a box, by the box's path" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe(
    $I.annoteSchema("Problems", {
      description: "Every reason a form cannot be sent, said where it can be repaired"
    })
  )
) {
  static readonly hasFields = (problems: Problems): boolean => !R.isEmptyRecord(problems.fields)

  static readonly hasProblems = (problems: Problems): boolean => O.isSome(problems.form) || Problems.hasFields(problems)
}

/** `Problems` as it is encoded. */
export declare namespace Problems {
  export interface Encoded {
    readonly form: O.Option<FormSentence.Encoded>
    readonly fields: { readonly [x: string]: string }
  }
}

/** A form with nothing wrong. */
export const noProblems: Problems = Problems.make({})

/** A sentence about the form as a whole, with no reference, and no box. */
export const saidOfForm = (sentence: string): Problems => Problems.make({ form: FormSentence.makeOption({ sentence }) })

/** Whether anything is wrong. */
export const hasProblems = Problems.hasProblems

/** One issue as a schema or a server reports it: where, and what to do. Standard Schema's own issue. */
export type PathIssue = StandardSchemaV1Issue

const segment = (key: PropertyKey | { readonly key: PropertyKey }): PropertyKey => (P.isObject(key) ? key.key : key)

/**
 * A path as TanStack Form names a box: keys joined by a point, an array's index in brackets.
 *
 * @example boxPath(["vendors", 0, "name"]) // "vendors[0].name"
 */
export const boxPath = (path: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>): string =>
  A.reduce(path, "", (said, key) => {
    const part = segment(key)
    return P.isNumber(part) ? `${said}[${part}]` : Str.isEmpty(said) ? String(part) : `${said}.${String(part)}`
  })

/** Issues as `Problems`: the first sentence said of each box, and the first said of no box as the form's. */
export const problemsOf = (issues: ReadonlyArray<PathIssue>): Problems =>
  A.isReadonlyArrayEmpty(issues)
    ? noProblems
    : Problems.make(
        A.reduce(issues, { form: noProblems.form, fields: noProblems.fields }, (problems, issue) => {
          const path = boxPath(O.match(O.fromNullishOr(issue.path), { onNone: A.empty, onSome: identity }))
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

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()

/**
 * What the layer cannot know and is handed once, by the package that owns the words: the sentence for a failed
 * submit, from the cause it failed with (`sayCause` in the app, which says a defect of a write as one that may have
 * gone through), with the reference of a failure on our side, none when the cause holds nothing to say; and the
 * issues a failure carries when the server refused the request box by box.
 */
export interface Words {
  readonly say: (cause: Cause.Cause<unknown>) => O.Option<FormSentence.Encoded>
  readonly issues: (error: unknown) => O.Option<ReadonlyArray<PathIssue>>
}

type FieldProblemInput = S.Struct.MakeIn<typeof normalizedFieldProblem.schema.fields>

/** A problem a definition puts on one field of its own form: the path is checked against the form's fields. */
export type FieldProblem<Values> = FieldProblemInput & { readonly path: DeepKeys<Values> }

type Tagged = { readonly _tag: string }

/** For each tagged failure of a submit, optionally, the fields it is about. A tag left out is the form's sentence. */
export type Refused<Values, E> = {
  readonly [Tag in Extract<E, Tagged>["_tag"]]?: (
    error: Extract<E, { readonly _tag: Tag }>
  ) => ReadonlyArray<FieldProblem<Values>>
}

/**
 * The fields a definition mapped a failure's tag to, when it mapped that tag. Effect's matcher finds the entry, so no
 * tag is read by hand.
 */
const mappedFields: {
  <Values, E>(refused: Refused<Values, E>): (error: unknown) => O.Option<ReadonlyArray<FieldProblem<Values>>>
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
 */
const filled: {
  <Schema extends S.ConstraintDecoder<unknown>>(initial: Opening<Schema>): (schema: Schema) => Schema["Encoded"]
  <Schema extends S.ConstraintDecoder<unknown>>(schema: Schema, initial: Opening<Schema>): Schema["Encoded"]
} = dual(
  2,
  // Typed for the call, as `mappedFields` is: `Opening` is the type of this `make`'s input, read from the schema, and
  // Effect's own type for it does not carry the typed side's constructor defaults through a codec.
  (schema: S.Top, initial: unknown): unknown => S.toEncoded(schema).make(initial, { disableChecks: true })
)

/** A rule over more than one field: the field its sentence is shown on, and the sentence when it is broken. */
export interface Across<Values> {
  readonly path: DeepKeys<Values>
  readonly problem: (values: Values) => O.Option<string>
}

/**
 * What was typed could not be read: the problems, each on its field. The failure of a submit that never reached
 * its Effect. A screen does not meet it: TanStack Form validates before it submits.
 */
export class Unreadable extends S.TaggedError<Unreadable, { readonly brand: unique symbol }>()(
  "Unreadable",
  {
    problems: S.Opaque<Problems, { readonly brand: unique symbol }>()(
      Problems.pipe($I.annoteKey("Unreadable.problems", { description: "Why the draft could not be read" }))
    )
  },
  $I.annote("Unreadable", { description: "A submission whose draft could not be read" })
) {}

/** `Unreadable` as it is encoded. */
export declare namespace Unreadable {
  export interface Encoded {
    readonly _tag: "Unreadable"
    readonly problems: Problems.Encoded
  }
}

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

/** The part of a mounted form that Save presses: TanStack's own submit, which checks what was typed first. */
export interface Pressable {
  readonly handleSubmit: AnyFormApi["handleSubmit"]
}

/**
 * What the submit atom is written with: what was typed, and the form it was typed in, to put a refusal back on. A
 * screen whose save is a callback it was handed (a panel's `save`) gives `onDone`: it is handed what the submit
 * returned, once the submit succeeded, and never after a refusal.
 */
export interface Submission<Values, A = unknown> {
  readonly values: Values
  readonly form: ErrorsHolder
  readonly onDone?: (result: A) => void
}

/**
 * One form, defined: everything about it that is not drawn. `words` is the app's; `spec` is the form's.
 *
 * @example makeForms(words).make({ schema: ItemEditForm, across: [activeRule], submit: dual(2, (edit, _context) => save(edit)) })
 */
const define =
  <Schema extends S.ConstraintDecoder<unknown>, A, E>(words: Words) =>
  (spec: FormSpec<Schema, A, E>) => {
    type Values = Schema["Encoded"]
    type Payload = Schema["Type"]
    const isTyped = S.is(S.toEncoded(spec.schema))
    const decode = S.decodeUnknownResult(spec.schema, { errors: "all" })
    const rules = O.match(O.fromNullishOr(spec.across), { onNone: A.empty<Across<Values>>, onSome: identity })
    const refused = O.match(O.fromNullishOr(spec.refused), { onNone: (): Refused<Values, E> => ({}), onSome: identity })

    /** The values a form opens with: every blank, then what the caller gave. No check runs: a blank is not valid. */
    const blank = (initial: Opening<Schema>): Values => filled(spec.schema, initial)

    const brokenAcross = (values: Values): ReadonlyArray<PathIssue> =>
      A.getSomes(A.map(rules, (rule) => O.map(rule.problem(values), (message) => ({ path: [rule.path], message }))))

    const evaluate = (input: {
      readonly values: unknown
      readonly across: ReadonlyArray<PathIssue>
    }): Result.Result<Payload, ReadonlyArray<PathIssue>> => {
      const { values, across } = input
      return Result.match(decode(values), {
        onFailure: (error) => Result.fail([...formatIssue(error.issue).issues, ...across]),
        onSuccess: (payload) => (A.isReadonlyArrayNonEmpty(across) ? Result.fail(across) : Result.succeed(payload))
      })
    }

    /** What was typed, read: what is sent, or every problem at once, a rule over two fields with the fields' own. */
    const read = (values: Values): Result.Result<Payload, Problems> =>
      Result.mapError(evaluate({ values, across: brokenAcross(values) }), problemsOf)

    /**
     * `read` as the Standard Schema TanStack Form validates with. A rule's path is a field's whole path, as TanStack
     * names it, so it is one segment here. A rule is read only from values of the form's own shape.
     */
    const validator: StandardSchemaV1<Values, Payload> = {
      "~standard": {
        version: 1,
        vendor: "inventory-form",
        validate: (values) =>
          Result.match(evaluate({ values, across: isTyped(values) ? brokenAcross(values) : A.empty() }), {
            onFailure: (issues) => ({ issues }),
            onSuccess: (value) => ({ value })
          })
      }
    }

    const mapped = (error: unknown): O.Option<Problems> =>
      O.map(mappedFields(error, refused), (fields) =>
        Problems.make({
          fields: R.fromEntries(
            A.map(fields, (field) => {
              const { path, message } = normalizedFieldProblem.schema.make(field)
              return [path, message] as const
            })
          )
        })
      )

    /**
     * The app's sentence for a cause, said of the form with its reference; nothing when the app has nothing to say of
     * it.
     */
    const saidOfCause = (cause: Cause.Cause<E | Unreadable>): Problems =>
      O.match(words.say(cause), {
        onNone: () => noProblems,
        onSome: (said) =>
          Problems.make({
            form: O.some(FormSentence.make({ sentence: said.sentence, reference: said.reference }))
          })
      })

    /**
     * A failed submit as `Problems`: what could not be read, else the server's own issues by path, else the fields
     * the definition mapped the failure's tag to, else the app's sentence for its cause, said of the form. A defect
     * is said in the app's words too, handed the cause it came in, and an interrupt says nothing: the person
     * cancelled or left.
     */
    const refusal = (cause: Cause.Cause<E | Unreadable>): Problems =>
      Cause.hasInterruptsOnly(cause)
        ? noProblems
        : O.match(Cause.findErrorOption(cause), {
            onNone: () => saidOfCause(cause),
            onSome: (error) =>
              S.is(Unreadable)(error)
                ? error.problems
                : O.match(
                    O.orElse(O.map(words.issues(error), problemsOf), () => mapped(error)),
                    { onNone: () => saidOfCause(cause), onSome: identity }
                  )
          })

    /** What a submit does with what was typed: reads it, once, and sends what was read. */
    const run = (values: Values): Effect.Effect<A, E | Unreadable, Scope.Scope | AtomRegistry.AtomRegistry> =>
      Result.match(read(values), {
        onFailure: (problems): Effect.Effect<A, E | Unreadable, Scope.Scope | AtomRegistry.AtomRegistry> =>
          Effect.fail(Unreadable.make({ problems })),
        onSuccess: (payload) => spec.submit(payload, { values })
      })

    /**
     * The submit as an atom: `waiting` while it runs, its typed failure kept, and the failure put on the form it was
     * typed in, each problem on its field. Written with what was typed and that form.
     */
    const submit = Atom.fn<Submission<Values, A>>()((submission) =>
      run(submission.values).pipe(
        Effect.tap((result) =>
          Effect.sync(() =>
            O.match(O.fromUndefinedOr(submission.onDone), { onNone: () => undefined, onSome: (done) => done(result) })
          )
        ),
        Effect.tapCause((cause) => Effect.sync(() => putProblems(submission.form, "onSubmit", refusal(cause))))
      )
    )

    /**
     * TanStack Form's `onSubmit`, over whatever writes the submit atom: `useAtomSet(form.submit)` from a screen,
     * `registry.set(form.submit, submission)` from a test. It hands the atom what was typed and the form, and
     * returns: the atom's `waiting` says the submit runs, and its Effect puts a refusal back on the form.
     */
    const onSubmit =
      (send: (submission: Submission<Values, A>) => void) =>
      (props: { readonly value: Values; readonly formApi: ErrorsHolder }): void =>
        send({ values: props.value, form: props.formApi })

    /**
     * Save pressed on a mounted form: TanStack checks what was typed, marks every problem, and hands what reads to the
     * submit atom. An atom, so a screen presses it with `useAtomSet` (`useSave` of `FormHook`) and leaves no promise
     * of TanStack's unanswered; one for each form.
     */
    const press = Atom.fn<Pressable>()((form) => Effect.promise(() => form.handleSubmit()))

    /**
     * TanStack Form's options for this form: the values it opens with, and the house rule for when a field shows its
     * problem (on Save, every problem at once; after that, as the person types).
     */
    const options = (initial: Opening<Schema>) =>
      formOptions({
        defaultValues: blank(initial),
        validationLogic,
        validators: { onDynamic: validator }
      })

    return { spec, blank, read, refusal, run, submit, press, onSubmit, options, validator, put: putProblems }
  }

/** Builds the `make` of every form of one app, from the app's words. */
export const makeForms = (words: Words) => ({
  make: <Schema extends S.ConstraintDecoder<unknown>, A, E>(spec: FormSpec<Schema, A, E>) =>
    define<Schema, A, E>(words)(spec)
})

/** A defined form. */
export type FormDefinition<Schema extends S.ConstraintDecoder<unknown>, A, E> = ReturnType<
  ReturnType<typeof define<Schema, A, E>>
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
 * Give an annotated source to document the encoded text key.
 *
 * @example fieldCodec(S.Finite)({ read: (text) => ..., show: (count) => `${count}` })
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

/** The part of a form the layer writes problems to: its registered boxes, and its error map. */
export interface ErrorsHolder {
  readonly fieldInfo: object
  // A method, so a form's own `setErrorMap` is taken here: TanStack types a slot's errors from that slot's validator,
  // and a refusal is no validator's. The one place the layer writes past that type; what it writes is the shape
  // `setErrorMap` reads (`{ form, fields }`).
  setErrorMap(errorMap: { readonly onSubmit?: Written | undefined; readonly onServer?: Written | undefined }): void
}

/** Where a problem is put: a submit just refused, or a form opened again on a refusal. TanStack clears both as the form is corrected. */
export type ProblemsKey = "onSubmit" | "onServer"

/**
 * Problems as they can be shown on a mounted form: each on its box when the form has that box, and every other one
 * said of the form, so no reason is lost on a box that is not on screen.
 */
const shownOn: {
  (problems: Problems): (form: ErrorsHolder) => Problems
  (form: ErrorsHolder, problems: Problems): Problems
} = dual(2, (form: ErrorsHolder, problems: Problems): Problems => {
  const [fields, absent] = R.partition(problems.fields, (sentence, path) =>
    P.hasProperty(form.fieldInfo, path) ? Result.succeed(sentence) : Result.fail(sentence)
  )
  const strays = R.values(absent)
  return Problems.make({
    form: O.orElse(problems.form, () =>
      A.isReadonlyArrayNonEmpty(strays) ? FormSentence.makeOption({ sentence: A.join(strays, " ") }) : O.none()
    ),
    fields
  })
})

const putProblems: {
  (key: ProblemsKey, problems: Problems): (form: ErrorsHolder) => void
  (form: ErrorsHolder, key: ProblemsKey, problems: Problems): void
} = dual(3, (form: ErrorsHolder, key: ProblemsKey, problems: Problems): void => {
  const shown = shownOn(form, problems)
  const written: Written = {
    ...O.match(shown.form, { onNone: () => ({}), onSome: (sentence) => ({ form: sentence }) }),
    fields: shown.fields
  }
  form.setErrorMap(key === "onSubmit" ? { onSubmit: written } : { onServer: written })
})

/** The part of a form the layer reads its state from: TanStack's store. */
export interface StateHolder<State> {
  readonly store: {
    readonly state: State
    subscribe(listener: () => void): { unsubscribe(): void }
  }
}

// Keyed by the form itself: TanStack's form is marked to be compared by reference (`Eq.byReferenceUnsafe`), so two
// forms that hold the same values are still two keys.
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
export function formState<State>(form: StateHolder<State>): Atom.Atom<State>
// The family is keyed by the form, so the atom it returns for a form holds that form's state and no other: the
// signature above says so, which the family's own type, one for every form, cannot.
export function formState(form: StateHolder<unknown>): Atom.Atom<unknown> {
  return states(Eq.byReferenceUnsafe(form))
}
