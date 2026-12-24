/**
 * The one `makeForms`: a form is declared once, from the schema of what its boxes hold and the codec that reads them
 * into what is sent, and opened on a screen with `useForm`. TanStack owns the form's state; the submit goes through
 * the definition's atom.
 *
 * **Details**
 *
 * - TanStack Form validates with the codec as a Standard Schema, and puts each issue on its box.
 * - The submit is an atom: it decodes what was typed, once, and runs the Effect it was given.
 * - A refusal becomes `Problems`, put back on the form it was typed in, and focus goes to the first box it marks.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomSet } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as F from "effect/Function"
import { dual, identity } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaIssue from "effect/SchemaIssue"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { StandardSchemaV1, ValidationLogicFn } from "@tanstack/react-form"
import { formOptions, revalidateLogic } from "@tanstack/react-form"
import type * as React from "react"

import { perKey } from "@beep/browser/PerKey"

import type {
  Across,
  ErrorsHolder,
  FormSpec,
  OpenedForm,
  Opening,
  PathIssue,
  Pressable,
  Refused,
  Submission,
  Words
} from "./Form.rules.ts"
import { filled, mappedFields, problemsOf, putProblems } from "./Form.rules.ts"
import { useAppForm } from "./FormApp.hook.ts"
import { focusFirstMarked } from "./FormFocus.browser.ts"
import { $I } from "./internal/identity.ts"
import { FormSentence } from "./values/FormSentence.value.ts"
import { NormalizedFieldProblem } from "./values/NormalizedFieldProblem.value.ts"
import { Problems, noProblems } from "./values/Problems.value.ts"

const revalidate = revalidateLogic({ mode: "submit", modeAfterSubmission: "change" })
// literal-case: TanStack Form names its validation event
const isBlur = S.is(S.Literal("blur"))

/** Entering or leaving a box is not a correction. Keep server field errors on blur, including when focus moves. */
const validationLogic: ValidationLogicFn = (props) =>
  revalidate({
    ...props,
    runValidation: ({ validators, form }) =>
      props.runValidation({
        validators: isBlur(props.event.type)
          ? A.filter(validators, (validator) => validator?.cause !== "server")
          : validators,
        form
      })
  })

/** A form describes the type's structure. Effect 4.2's AST renderer walks union members in their encoded form. */
const expectedType = F.memoize((ast: SchemaAST.AST): string => {
  if (P.hasProperty(ast, "getExpected") && P.isFunction(ast.getExpected)) {
    const text: unknown = ast.getExpected(expectedType)
    if (P.isString(text)) return text
  }
  return "a valid value"
})

// A one-member union describes the same input as its member and can carry the structural expectation without a name.
const displayType = F.memoize(
  (ast: SchemaAST.AST) => new SchemaAST.Union([ast], undefined, { expected: expectedType(ast) })
)

const formatter = SchemaIssue.makeFormatterStandardSchemaV1()

/** Keep each issue on its field and let the formatter apply schema and filter messages in their usual order. */
const forDisplay = (issue: SchemaIssue.Issue): SchemaIssue.Issue => {
  const options = { reportInput: SchemaIssue.hasInput(issue) }
  return Match.value(issue).pipe(
    Match.tags({
      InvalidType: (leaf) =>
        P.isString(leaf.ast.annotations?.message) || !P.isString(SchemaAST.resolveIdentifier(leaf.ast))
          ? leaf
          : new SchemaIssue.InvalidType(displayType(leaf.ast), leaf.input, options),
      AnyOf: (union) => {
        if (A.isReadonlyArrayNonEmpty(union.issues))
          return new SchemaIssue.AnyOf(union.ast, A.map(union.issues, forDisplay), union.input, options)
        if (P.isString(union.ast.annotations?.message)) return union
        // Effect sends an unmatched union straight to its default formatter. A wrong-type leaf lets the reader say it.
        return new SchemaIssue.InvalidType(displayType(union.ast), union.input, options)
      },
      Composite: (group) => new SchemaIssue.Composite(group.ast, A.map(group.issues, forDisplay), group.input, options),
      Pointer: (pointer) => new SchemaIssue.Pointer(pointer.path, forDisplay(pointer.issue)),
      Encoding: (encoding) =>
        new SchemaIssue.Encoding(encoding.ast, forDisplay(encoding.issue), encoding.input, options),
      Filter: (filter) => new SchemaIssue.Filter(filter.filter, forDisplay(filter.issue), filter.input, options)
    }),
    Match.orElse(() => issue)
  )
}

/**
 * A submission whose draft could not be read
 *
 * **Details**
 *
 * What was typed could not be read: the problems, each on its field. The failure of a submit that never reached
 * its Effect. A screen does not meet it: TanStack Form validates before it submits.
 *
 * @see {@link Unreadable.Encoded} for the `_tag` and `problems` fields
 * @category errors
 */
export class Unreadable extends S.TaggedError<Unreadable, { readonly brand: unique symbol }>($I.id("Unreadable"))(
  "Unreadable",
  {
    problems: S.Opaque<Problems, { readonly brand: unique symbol }>()(
      Problems.pipe(S.annotateKey({ description: "Why the draft could not be read" }))
    )
  },
  { description: "A submission whose draft could not be read" }
) {
  static readonly is = S.is(Unreadable)
}

export declare namespace Unreadable {
  /**
   * The error returned when submitted fields do not decode.
   *
   * @see {@link Unreadable} for the schema that checks the `_tag` and `problems` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Unreadable"
    readonly problems: Problems.Encoded
  }
}

/**
 * A Save whose own submit rejected before it finished
 *
 * **Details**
 *
 * Save itself failed: TanStack's submit rejected (a validator or the handler it was given threw), so what was typed
 * may not have reached the submit. Kept whole as `cause`; the press dies with it, so it is said as a defect, in the
 * app's words, and reported.
 *
 * @see {@link SaveStopped.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class SaveStopped extends S.TaggedError<SaveStopped, { readonly brand: unique symbol }>($I.id("SaveStopped"))(
  "SaveStopped",
  {
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "What TanStack's submit rejected with" }))
  },
  { description: "A Save whose own submit rejected before it finished" }
) {}

export declare namespace SaveStopped {
  /**
   * The failure reported when a form save cannot complete.
   *
   * @see {@link SaveStopped} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SaveStopped"
    readonly cause: S.Json
  }
}

/**
 * Whether a decode's issue is only checks that refused values of the right shape: every leaf under a check, none a
 * value of the wrong type, a missing key or a key too many.
 */
const checksOnly = (issue: SchemaIssue.Issue): boolean =>
  Match.valueTags(issue, {
    Filter: () => true,
    Pointer: (pointer) => checksOnly(pointer.issue),
    Composite: (composite) => A.every(composite.issues, checksOnly),
    AnyOf: () => false,
    Encoding: () => false,
    InvalidType: () => false,
    InvalidValue: () => false,
    MissingKey: () => false,
    UnexpectedKey: () => false,
    Forbidden: () => false,
    OneOf: () => false
  })

/** Whether a cause is more than the person cancelling or leaving: only then is anything put on the form. */
const failedOrBroke = <E>(cause: Cause.Cause<E>): boolean => !Cause.hasInterruptsOnly(cause)

/**
 * One form, defined: everything about it that is not drawn. `words` is the app's; `spec` is the form's.
 */
const define =
  <Schema extends S.ConstraintDecoder<unknown>, A, E>(words: Words) =>
  (spec: FormSpec<Schema, A, E>) => {
    type Values = Schema["Encoded"]
    type Payload = Schema["Type"]
    const formatIssue = (issue: SchemaIssue.Issue) =>
      O.match(O.fromUndefinedOr(words.formatIssue), {
        onNone: () => formatter(forDisplay(issue)),
        onSome: (format) => format(forDisplay(issue))
      })
    const asDrafted = S.decodeUnknownResult(S.toEncoded(spec.schema), { errors: "all" })
    /**
     * Whether `values` are of the form's own shape, whatever their boxes' own checks say: a box that fails its own
     * check still lets the rules over two boxes run, so Save says every problem at once (`evaluate` runs every check).
     */
    const ofShape = (values: unknown): values is Values =>
      Result.match(asDrafted(values), { onSuccess: () => true, onFailure: (error) => checksOnly(error.issue) })
    const decode = S.decodeUnknownResult(spec.schema, { errors: "all" })
    const rules = O.getOrElse(O.fromNullishOr(spec.across), A.empty<Across<Values>>)
    const refused = O.getOrElse(O.fromNullishOr(spec.refused), (): Refused<Values, E> => ({}))

    /** The values a form opens with: every blank, then what the caller gave. No check runs: a blank is not valid. */
    const blank = (initial: Opening<Schema>): Values => filled(spec.schema, initial)

    const brokenAcross = (values: Values): ReadonlyArray<PathIssue> =>
      A.filterMap(
        rules,
        Filter.fromPredicateOption((rule) => O.map(rule.problem(values), (message) => ({ path: [rule.path], message })))
      )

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
     * names it, so it is one segment here. A rule is read only from values of the form's own shape, whatever their
     * boxes' own checks say.
     */
    const validator: StandardSchemaV1<Values, Payload> = {
      "~standard": {
        version: 1,
        vendor: "inventory-form",
        validate: (values) =>
          Result.match(evaluate({ values, across: ofShape(values) ? brokenAcross(values) : A.empty() }), {
            onFailure: (issues) => ({ issues }),
            onSuccess: (value) => ({ value })
          })
      }
    }

    // A tag mapped to no field says nothing of a box: it is left to the app's sentence, as an unmapped tag is.
    const mapped = (error: unknown): O.Option<Problems> =>
      mappedFields(error, refused).pipe(
        O.filter(A.isReadonlyArrayNonEmpty),
        O.map((fields) =>
          Problems.make({
            fields: R.fromIterableWith(fields, (field) => {
              const { path, message } = NormalizedFieldProblem.make(field)
              return [path, message] as const
            })
          })
        )
      )

    /**
     * The app's sentence for a cause, said of the form with its reference; nothing when the app has nothing to say of
     * it.
     */
    const saidOfCause = (cause: Cause.Cause<unknown>): Problems =>
      O.match(words.say(cause), {
        onNone: () => noProblems,
        onSome: (said) =>
          Problems.make({
            form: O.some(FormSentence.make({ sentence: said.sentence, reference: said.reference }))
          })
      })

    /**
     * A failed submit as `Problems`: what could not be read, else the server's own issues by path, else the fields
     * the definition mapped the failure's tag to, else the app's sentence for its cause, said of the form. An empty
     * list of issues and a tag mapped to no field are no answer, and fall to the app's sentence. A defect is said in
     * the app's words too, handed the cause it came in, and an interrupt says nothing: the person cancelled or left.
     */
    const refusal = (cause: Cause.Cause<E | Unreadable>): Problems =>
      Cause.hasInterruptsOnly(cause)
        ? noProblems
        : cause.pipe(
            Cause.findErrorOption,
            O.match({
              onNone: () => saidOfCause(cause),
              onSome: (error) =>
                Unreadable.is(error)
                  ? error.problems
                  : words.issues(error).pipe(
                      O.filter(A.isReadonlyArrayNonEmpty),
                      O.map(problemsOf),
                      O.orElse(() => mapped(error)),
                      O.match({ onNone: () => saidOfCause(cause), onSome: identity })
                    )
            })
          )

    /**
     * What a submit does with what was typed: reads it, once, and sends what was read. Both run inside the Effect, so a
     * rule or a submit that throws is a defect of the submit, said and reported, never an exception out of the write.
     */
    const run = Effect.fnUntraced(function* (
      values: Values
    ): Effect.fn.Return<A, E | Unreadable, Scope.Scope | AtomRegistry.AtomRegistry> {
      const payload = yield* read(values).pipe(
        Effect.fromResult,
        Effect.mapError((problems) => Unreadable.make({ problems }))
      )
      return yield* spec.submit(payload, { values })
    })

    /**
     * Hands a succeeded submit's result to `onDone`. The write is done whatever `onDone` does: one that throws is
     * reported as a defect through the app's words (saying a defect reports it, once), and the submit stays a success.
     */
    const done: {
      (result: A): (submission: Submission<Values, A>) => Effect.Effect<void>
      (submission: Submission<Values, A>, result: A): Effect.Effect<void>
    } = dual(2, (submission: Submission<Values, A>, result: A): Effect.Effect<void> =>
      O.match(O.fromUndefinedOr(submission.onDone), {
        onNone: () => Effect.void,
        onSome: (onDone) =>
          Effect.sync(() => onDone(result)).pipe(
            Effect.catchCauseIf(failedOrBroke, (cause) => Effect.asVoid(Effect.sync(() => words.say(cause))))
          )
      })
    )

    /**
     * The submit as an atom: `waiting` while it runs, its typed failure kept, and the failure put on the form it was
     * typed in, each problem on its field. Written with what was typed and that form. The refusal goes where a form
     * opened on one puts it (`onServer`): leaving a box keeps it, and correcting the box clears it. TanStack clears
     * its `onSubmit` slot on any check but a submit's, a blur among them, so a box's reason went as the person left
     * the box, and what stood below it moved under their pointer. A cancelled submit writes nothing to the form.
     *
     * One atom for each opened form (`submitOf(form)`, kept by the id TanStack gave the form, made with `perKey`): two forms
     * of one definition saved at once each end with their own result, and neither interrupts the other. A second
     * write to one form's atom lets go of that form's first run, as `Atom.Reset` does, which a screen uses to let go of
     * that form's attempt only. Concurrent mode would keep a run going past Reset. The atom lives while the form is
     * mounted. Unmounting releases its run.
     * decision: 2026-12-01-the-shared-form-submit-stays-one-run-at-a-time
     */
    const submitById = perKey((_formId: OpenedForm["formId"]) =>
      Atom.fn<Submission<Values, A>>()((submission) =>
        run(submission.values).pipe(
          Effect.tapCauseIf(failedOrBroke, (cause) =>
            Effect.sync(() => putProblems(submission.form, "onServer", refusal(cause)))
          ),
          Effect.tap((result) => done(submission, result))
        )
      )
    )
    const submitOf = (form: OpenedForm) => submitById(form.formId)

    /**
     * What `useForm` writes a Save to: the submission, handed on to the submit atom of the form it names. A screen
     * reads no registry, so the form's own atom is reached through this one.
     */
    const send = Atom.writable(
      () => undefined,
      (ctx, sent: { readonly to: OpenedForm; readonly submission: Submission<Values, A> }) =>
        ctx.set(submitOf(sent.to), sent.submission)
    )

    /**
     * TanStack Form's `onSubmit`, over whatever writes the form's own submit atom:
     * `useAtomSet(definition.submitOf(form))` from a screen, `registry.set(definition.submitOf(form), submission)` from
     * a test. It hands the atom what was typed and the form, and returns: the atom's `waiting` says the submit runs,
     * and its Effect puts a refusal back on the form.
     */
    const onSubmit =
      (send: (submission: Submission<Values, A>) => void) =>
      (props: { readonly value: Values; readonly formApi: ErrorsHolder }): void =>
        send({ values: props.value, form: props.formApi })

    /**
     * Save pressed on a mounted form (`pressOf(form)`, one atom for each form, kept by its id and written with the form
     * itself, so it holds nothing of the form between presses): TanStack checks what was typed, marks every problem,
     * and hands what reads to that form's submit atom. An atom, so a screen presses it with `useAtomSet` (`useSave`)
     * and leaves no promise of TanStack's unanswered. A Save that itself fails (TanStack's
     * submit rejected) dies with `SaveStopped`, and the app's sentence for it is said of the form, so a failed Save
     * never passes in silence.
     */
    const pressById = perKey((_formId: OpenedForm["formId"]) =>
      Atom.fn<Pressable>()((form) =>
        Effect.tryPromise({ try: () => form.handleSubmit(), catch: (cause) => SaveStopped.make({ cause }) }).pipe(
          Effect.catchTag("SaveStopped", (stopped) => Effect.die(stopped)),
          Effect.tapCauseIf(failedOrBroke, (cause) =>
            Effect.sync(() => putProblems(form, "onServer", saidOfCause(cause)))
          )
        )
      )
    )
    const pressOf = (form: OpenedForm) => pressById(form.formId)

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

    return { spec, blank, read, refusal, run, submitOf, send, pressOf, onSubmit, options, validator, put: putProblems }
  }

/**
 * A defined form: everything about it that is not drawn.
 *
 * @category models
 */
export type FormDefinition<Schema extends S.ConstraintDecoder<unknown>, A, E> = ReturnType<
  ReturnType<typeof define<Schema, A, E>>
>

/**
 * A form opened on a refusal ("Edit again") puts its problems on its boxes as it mounts, and focus goes to the first
 * box they mark, as after a refused Save. TanStack mounts a form inside React's commit, where React cannot draw again,
 * so the focus waits for the end of that commit (a microtask, as React advises), when the marks are drawn. A dialog's
 * own focus, which comes in the same commit, has already gone to its first box by then; a refusal said only of the
 * form marks no box, and nothing moves.
 */
const openedOn = ({
  form,
  problems,
  put
}: {
  readonly form: ErrorsHolder
  readonly problems: Problems
  readonly put: (form: ErrorsHolder) => void
}): void => {
  put(form)
  if (Problems.hasFields(problems)) queueMicrotask(() => focusFirstMarked(form))
}

/**
 * The form a submit puts its refusal on, focusing the first marked box after it: the definition's submit writes the
 * refusal through it once its Effect fails, so a server's refusal of a box moves focus as the form's own check does.
 */
const focusingOnRefusal = (form: ErrorsHolder): ErrorsHolder => ({
  get fieldInfo() {
    return form.fieldInfo
  },
  setErrorMap(errorMap) {
    form.setErrorMap(errorMap)
    focusFirstMarked(form)
  }
})

/**
 * What a Save does beyond the definition's submit: a refusal of the form's own check (TanStack's `onSubmitInvalid`)
 * and a refusal the submit puts back each move focus to the first marked box.
 */
const focusing = <Props extends { readonly formApi: ErrorsHolder }>(onSubmit: (props: Props) => void) => ({
  onSubmit: (props: Props): void => onSubmit({ ...props, formApi: focusingOnRefusal(props.formApi) }),
  onSubmitInvalid: (props: { readonly formApi: object }): void => focusFirstMarked(props.formApi)
})

/**
 * Builds the `make` of every form of one app, from the app's words. A made form is its definition, and opens on a
 * screen with `useForm`.
 *
 * **Example** (Reading a typed quantity before submission)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { dual } from "effect/Function"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { makeForms } from "@inventory/form/Form.runtime"
 *
 * const schema = S.Struct({ quantity: S.FiniteFromString })
 * const form = makeForms({ say: () => O.none(), issues: () => O.none() }).make({
 *   schema,
 *   submit: dual(2, (payload: typeof schema.Type, _context: { readonly values: typeof schema.Encoded }) =>
 *     Effect.succeed(payload.quantity))
 * })
 * const decoded = form.read({ quantity: "12" })
 * Result.isSuccess(decoded) && decoded.success.quantity
 * // => 12
 * Result.isFailure(form.read({ quantity: "many" }))
 * // => true
 * ```
 *
 * @category constructors
 */
export const makeForms = (words: Words) => ({
  make: <Schema extends S.ConstraintDecoder<unknown>, A, E>(spec: FormSpec<Schema, A, E>) => {
    const definition = define<Schema, A, E>(words)(spec)
    /**
     * TanStack Form's `onSubmit` and `onSubmitInvalid` for this form: the definition's submit, and focus on the first
     * marked box when the form's check or the submit refuses the Save. `useForm` hands them; a test hands them a form.
     */
    const saving = (send: Parameters<typeof definition.onSubmit>[0]) => focusing(definition.onSubmit(send))
    /**
     * TanStack Form's listeners for a form opened on `problems`: each is put on its box as the form mounts, and focus
     * goes to the first box they mark. `useForm` hands them; a test hands them a form.
     */
    const opening = (problems: Problems) => ({
      onMount: ({ formApi }: { readonly formApi: ErrorsHolder }): void =>
        openedOn({ form: formApi, problems, put: definition.put("onServer", problems) })
    })
    /**
     * Opens the form on a screen: `initial` is what differs from its blanks, `problems` what it opens marked with
     * (`noProblems` for a form opened fresh).
     * The submit runs through the form's own atom (`submitOf(form)`, mounted for as long as the form is), so its
     * `waiting` and its failure are read from it, and closing the form lets go of its attempt; a form
     * opened on a refusal shows each reason on its field from the first draw. `onDone` is handed what the submit
     * returned once it succeeded: a panel's `save`, for a form whose save is a callback it was given. `onChange`
     * hands over the complete typed draft for an editor whose row can leave the table while it is open.
     */
    const useForm = ({
      initial,
      problems,
      onDone,
      onChange
    }: {
      readonly initial: Opening<Schema>
      readonly problems: Problems
      readonly onDone?: (result: A) => void
      readonly onChange?: (values: Schema["Encoded"]) => void
    }) => {
      const send = useAtomSet(definition.send)
      const form = useAppForm({
        ...definition.options(initial),
        // The submit is the opened form's own atom, kept by the id TanStack gave it.
        ...saving((submission) =>
          send({
            to: form,
            submission: O.match(O.fromUndefinedOr(onDone), {
              onNone: () => submission,
              onSome: (done) => ({ ...submission, onDone: done })
            })
          })
        ),
        listeners: {
          ...opening(problems),
          onChange: ({ formApi }) => onChange?.(formApi.state.values)
        }
      })
      useAtomMount(definition.submitOf(form))
      return form
    }
    /**
     * The `onSubmit` of the form element a form is drawn in: the browser's own submit stopped, and Save pressed
     * through the form's own atom (`pressOf(form)`), so Enter in a box and the Save button do the one same thing. It
     * runs TanStack's own submit, so the `saving` handlers `useForm` gave still move focus on a refusal.
     */
    const useSave = (form: Pressable): React.SubmitEventHandler<HTMLFormElement> => {
      const press = useAtomSet(definition.pressOf(form))
      return (event) => {
        event.preventDefault()
        press(form)
      }
    }
    return { ...definition, saving, opening, useForm, useSave }
  }
})
