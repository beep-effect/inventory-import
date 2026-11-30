/**
 * The layer's React half: TanStack's form hook bound to the design system's fields, and `useForm`, which opens a defined
 * form on a screen. TanStack owns the form's state; the submit goes through the definition's atom.
 *
 * The integration module of the decision "who owns a form's state" (React owns, atoms bridge;
 * explorations/ideal-architecture, "forms: TanStack Form replaces react-hook-form"): the one module that reads
 * TanStack's store by its hook, as `.oxlintrc.atoms.jsonc` names it.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

// The one exception the atoms lint names (`.oxlintrc.atoms.jsonc`): the fields and the form read TanStack's store here.
// oxlint-disable-next-line no-restricted-imports
import { createFormHook, createFormHookContexts, useSelector } from "@tanstack/react-form"
import * as React from "react"
import * as ReactDOM from "react-dom"

import { ReferenceLine } from "@inventory/ui/ReferenceLine"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"
import { Spinner } from "@inventory/ui/components/spinner"
import { Switch } from "@inventory/ui/components/switch"
import { Textarea } from "@inventory/ui/components/textarea"

import * as Form from "./Form.ts"
import { $FormId } from "./internal/identity.ts"

const $I = $FormId.create("FormHook")

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

const ErrorMessage = S.Union([
  S.String,
  S.declare(
    (error): error is { readonly message: string } => P.hasProperty(error, "message") && P.isString(error.message)
  ).pipe(
    $I.annoteSchema("MessageError", { description: "An error with a string message, including inherited messages" })
  )
]).pipe($I.annoteSchema("ErrorMessage", { description: "An error TanStack can show as a sentence" }))

/** An error as a sentence: a refusal's own, or a schema issue's message. */
const sentence = (error: unknown): O.Option<string> =>
  O.map(S.decodeUnknownOption(ErrorMessage)(error), (value) => (P.isString(value) ? value : value.message))

/** The first thing wrong with the box this is drawn in, as TanStack holds it. */
const useProblem = (): O.Option<string> => {
  const field = useFieldContext<unknown>()
  return useSelector(field.store, (state) => A.findFirst(state.meta.errors, sentence))
}

const invalid = (problem: O.Option<string>) => (O.isSome(problem) ? { "aria-invalid": true as const } : {})

const Said = (props: { readonly problem: O.Option<string> }) =>
  O.match(props.problem, { onNone: () => null, onSome: (said) => <FieldError>{said}</FieldError> })

/** The first box marked invalid where a form is drawn, in the order its boxes are drawn; none when no box is. */
export type FirstMarked = () => O.Option<{ focus(): void }>

// Keyed by TanStack's form: an entry goes with its form (`docs/standards/engineering.md`, WeakMap).
const firstMarkedOf = new WeakMap<object, FirstMarked>()

/**
 * Says where a form is drawn: how to find its first marked box. A bound box says it as it is drawn (`boxRef`), from
 * the `<form>` element it is in, so the layer reaches the element whoever wrote that element's submit.
 */
export const drawnIn: {
  (firstMarked: FirstMarked): (form: object) => void
  (form: object, firstMarked: FirstMarked): void
} = dual(2, (form: object, firstMarked: FirstMarked): void => {
  firstMarkedOf.set(form, firstMarked)
})

/**
 * A bound box's ref: the `<form>` element the box is drawn in (`HTMLInputElement.form`, and a select's, a text
 * area's and the switch's button's), whose first box marked `aria-invalid` is the one to focus, in document order.
 */
const boxRef =
  (form: object) =>
  (box: { readonly form: HTMLFormElement | null } | null): void => {
    if (P.isNotNull(box) && P.isNotNull(box.form)) {
      const drawnForm = box.form
      drawnIn(form, () => O.fromNullishOr(drawnForm.querySelector<HTMLElement>('[aria-invalid="true"]')))
    }
  }

// The ref every bound box of a form is given, held by an atom: one function for the form, so React does not call it
// on every draw. Keyed by the form itself, as `formState` is: TanStack's form is compared by reference.
const boxRefOf = Atom.family((form: object) => Atom.make(() => ({ ref: boxRef(form) })))

/**
 * Moves focus to the form's first marked box once the marks are drawn (Benjamin, 2026-11-29, "where focus goes when a
 * form refuses a save"). A refusal is put on TanStack's store, which React draws a render later, so the render is
 * flushed first; a refusal said only of the form marks no box and moves nothing.
 */
export const focusFirstMarked = (form: object): void => {
  ReactDOM.flushSync(() => undefined)
  O.map(
    O.flatMap(O.fromUndefinedOr(firstMarkedOf.get(form)), (firstMarked) => firstMarked()),
    (box) => box.focus()
  )
}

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
  readonly form: Form.ErrorsHolder
  readonly problems: Form.Problems
  readonly put: (form: Form.ErrorsHolder) => void
}): void => {
  put(form)
  if (Form.Problems.hasFields(problems)) queueMicrotask(() => focusFirstMarked(form))
}

/**
 * The form a submit puts its refusal on, focusing the first marked box after it: the definition's submit writes the
 * refusal through it once its Effect fails, so a server's refusal of a box moves focus as the form's own check does.
 */
const focusingOnRefusal = (form: Form.ErrorsHolder): Form.ErrorsHolder => ({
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
const focusing = <Props extends { readonly formApi: Form.ErrorsHolder }>(onSubmit: (props: Props) => void) => ({
  onSubmit: (props: Props): void => onSubmit({ ...props, formApi: focusingOnRefusal(props.formApi) }),
  onSubmitInvalid: (props: { readonly formApi: object }): void => focusFirstMarked(props.formApi)
})

/**
 * A box of text: a name, digits, a date, an email. `type` and `autoComplete` are the input's own, so an email box
 * gets the phone's email keyboard, a date box the browser's own calendar (it still holds year-month-day text), and a
 * box for somebody else's email is not filled with the person's own (`autoComplete="off"` keeps the browser's
 * suggestions away from a box they do not fit). `placeholder` is what an empty box shows ("Not set"). `autoFocus`
 * puts the caret in it as the form opens, and `touch` makes it a tap target of 44 px on a phone, as a panel opened
 * from a row needs (docs/standards/phone.md).
 * `maxLength` is the input's own too: nothing longer can be typed in, as a server's bound asks (a password of 128).
 */
export const TextField = (props: {
  readonly label: string
  readonly hint?: string
  readonly inputMode?: "decimal" | "numeric"
  readonly type?: "text" | "email" | "password" | "date"
  readonly placeholder?: string
  readonly autoComplete?: string
  readonly required?: boolean
  readonly autoFocus?: boolean
  readonly touch?: boolean
  readonly maxLength?: number
}) => {
  const field = useFieldContext<string>()
  const boxRefs = useAtomValue(boxRefOf(Eq.byReferenceUnsafe(field.form)))
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <Input
        id={id}
        ref={boxRefs.ref}
        name={field.name}
        value={field.state.value}
        type={props.type}
        placeholder={props.placeholder}
        autoComplete={props.autoComplete}
        required={props.required}
        maxLength={props.maxLength}
        inputMode={props.inputMode}
        autoFocus={props.autoFocus}
        className={props.touch === true ? "max-md:h-11" : undefined}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        {...invalid(problem)}
      />
      {props.hint === undefined ? null : <FieldDescription>{props.hint}</FieldDescription>}
      <Said problem={problem} />
    </Field>
  )
}

/** A box of longer text, `rows` lines high. */
export const LongTextField = (props: { readonly label: string; readonly rows?: number }) => {
  const field = useFieldContext<string>()
  const boxRefs = useAtomValue(boxRefOf(Eq.byReferenceUnsafe(field.form)))
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <Textarea
        id={id}
        ref={boxRefs.ref}
        name={field.name}
        rows={props.rows}
        value={field.state.value}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        {...invalid(problem)}
      />
      <Said problem={problem} />
    </Field>
  )
}

/**
 * One of a listed set. The list is the schema's literals, so a choice outside it cannot be made; `labelOf` words each
 * choice for the person ("Editor: can import"), and a choice is shown as itself without it. A problem a refusal put on
 * the box is said under it, as a text box's is. `touch`, as on `TextField`.
 */
export const ChoiceField = <Choice extends string>(props: {
  readonly label: string
  readonly choices: ReadonlyArray<Choice>
  readonly labelOf?: (choice: Choice) => string
  readonly touch?: boolean
}) => {
  const field = useFieldContext<Choice>()
  const boxRefs = useAtomValue(boxRefOf(Eq.byReferenceUnsafe(field.form)))
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <NativeSelect
        id={id}
        ref={boxRefs.ref}
        name={field.name}
        value={field.state.value}
        className={props.touch === true ? "max-md:h-11" : undefined}
        onChange={(event) =>
          O.map(
            A.findFirst(props.choices, (choice) => choice === event.target.value),
            (choice) => field.handleChange(choice)
          )
        }
        onBlur={field.handleBlur}
        {...invalid(problem)}
      >
        {A.map(props.choices, (choice) => (
          <NativeSelectOption key={choice} value={choice}>
            {props.labelOf === undefined ? choice : props.labelOf(choice)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Said problem={problem} />
    </Field>
  )
}

/** A yes or a no. */
export const SwitchField = (props: { readonly label: string }) => {
  const field = useFieldContext<boolean>()
  const boxRefs = useAtomValue(boxRefOf(Eq.byReferenceUnsafe(field.form)))
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <div className="flex items-center gap-2">
        <Switch
          id={id}
          ref={boxRefs.ref}
          checked={field.state.value}
          onCheckedChange={field.handleChange}
          {...invalid(problem)}
        />
        <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      </div>
      <Said problem={problem} />
    </Field>
  )
}

/** An error of the whole form as a sentence: the layer's own, with its reference, or a schema's, with none. */
const formSentence = (error: unknown): O.Option<Form.FormSentence> =>
  Form.FormSentence.is(error) ? O.some(error) : O.map(sentence(error), Form.plainSentence)

/**
 * What is wrong that no one box holds: a refusal the server gave of the whole form, or a failure, with the reference
 * of one on our side on a line of its own under the sentence, as every alert of the app shows it. Given no `title`,
 * it is the sentence alone, a line under the boxes as a box's own problem is drawn (the sign-in page's, which has
 * said a refusal so since before its form moved here).
 */
export const FormProblem = (props: { readonly title?: string }) => {
  const form = useFormContext()
  const said = useSelector(form.store, (state) => A.findFirst(state.errors, formSentence))
  return O.match(said, {
    onNone: () => null,
    onSome: (problem) =>
      O.match(O.fromUndefinedOr(props.title), {
        onNone: () => (
          <FieldError>
            {problem.sentence}
            <ReferenceLine reference={problem.reference} />
          </FieldError>
        ),
        onSome: (title) => (
          <Alert variant="destructive">
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>
              {problem.sentence}
              <ReferenceLine reference={problem.reference} />
            </AlertDescription>
          </Alert>
        )
      })
  })
}

/**
 * The form's one filled button. It says what it does, and waits while the form checks what was typed and, given
 * `waiting` (the definition's submit atom's own, `useAtomValue(form.submit).waiting`), while the submit runs. Given
 * `spinner`, it draws the kit's spinner before its words: for a button whose wait is the person's own press, where
 * another press on the screen (a test account's one-click sign-in) can also make it wait.
 */
export const SubmitButton = ({
  children,
  waiting = false,
  spinner = false
}: {
  readonly children: string
  readonly waiting?: boolean
  readonly spinner?: boolean
}) => {
  const form = useFormContext()
  const submitting = useSelector(form.store, (state) => state.isSubmitting)
  return (
    <Button type="submit" disabled={submitting || waiting}>
      {spinner ? <Spinner /> : null}
      {children}
    </Button>
  )
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, LongTextField, ChoiceField, SwitchField },
  formComponents: { FormProblem, SubmitButton }
})

/** Builds the `make` of every form of one app, from the app's words. A made form opens with `useForm`. */
export const makeForms = (words: Form.Words) => ({
  make: <Schema extends S.ConstraintDecoder<unknown>, A, E>(spec: Form.FormSpec<Schema, A, E>) => {
    const definition = Form.makeForms(words).make(spec)
    /**
     * TanStack Form's `onSubmit` and `onSubmitInvalid` for this form: the definition's submit, and focus on the first
     * marked box when the form's check or the submit refuses the Save. `useForm` hands them; a test hands them a form.
     */
    const saving = (send: Parameters<typeof definition.onSubmit>[0]) => focusing(definition.onSubmit(send))
    /**
     * TanStack Form's listeners for a form opened on `problems`: each is put on its box as the form mounts, and focus
     * goes to the first box they mark. `useForm` hands them; a test hands them a form.
     */
    const opening = (problems: Form.Problems) => ({
      onMount: ({ formApi }: { readonly formApi: Form.ErrorsHolder }): void =>
        openedOn({ form: formApi, problems, put: definition.put("onServer", problems) })
    })
    /**
     * Opens the form on a screen: `initial` is what differs from its blanks, `problems` what it opens marked with.
     * The submit runs through the definition's atom, so its `waiting` and its failure are read from atoms; a form
     * opened on a refusal shows each reason on its field from the first draw. `onDone` is handed what the submit
     * returned once it succeeded: a panel's `save`, for a form whose save is a callback it was given. `onChange`
     * hands over the complete typed draft for an editor whose row can leave the table while it is open.
     */
    const useForm = ({
      initial,
      problems = Form.noProblems,
      onDone,
      onChange
    }: {
      readonly initial: Form.Opening<Schema>
      readonly problems?: Form.Problems
      readonly onDone?: (result: A) => void
      readonly onChange?: (values: Schema["Encoded"]) => void
    }) => {
      const send = useAtomSet(definition.submit)
      return useAppForm({
        ...definition.options(initial),
        ...saving((submission) =>
          send(
            O.match(O.fromUndefinedOr(onDone), {
              onNone: () => submission,
              onSome: (done) => ({ ...submission, onDone: done })
            })
          )
        ),
        listeners: {
          ...opening(problems),
          onChange: ({ formApi }) => onChange?.(formApi.state.values)
        }
      })
    }
    /**
     * The `onSubmit` of the form element a form is drawn in: the browser's own submit stopped, and Save pressed
     * through the definition's atom (`press`), so Enter in a box and the Save button do the one same thing. It runs
     * TanStack's own submit, so the `saving` handlers `useForm` gave still move focus on a refusal.
     */
    const useSave = (form: Form.Pressable): React.SubmitEventHandler<HTMLFormElement> => {
      const press = useAtomSet(definition.press)
      return (event) => {
        event.preventDefault()
        press(form)
      }
    }
    return { ...definition, saving, opening, useForm, useSave }
  }
})
