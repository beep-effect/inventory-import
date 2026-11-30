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

import { useAtomSet } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

// The one exception the atoms lint names (`.oxlintrc.atoms.jsonc`): the fields and the form read TanStack's store here.
// oxlint-disable-next-line no-restricted-imports
import { createFormHook, createFormHookContexts, useSelector } from "@tanstack/react-form"
import * as React from "react"

import { ReferenceLine } from "@inventory/ui/ReferenceLine"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"
import { Switch } from "@inventory/ui/components/switch"
import { Textarea } from "@inventory/ui/components/textarea"

import * as Form from "./Form.ts"

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

/** An error as a sentence: a refusal's own, or a schema issue's message. */
const sentence = (error: unknown): O.Option<string> =>
  P.isString(error)
    ? O.some(error)
    : P.hasProperty(error, "message") && P.isString(error.message)
      ? O.some(error.message)
      : O.none()

/** The first thing wrong with the box this is drawn in, as TanStack holds it. */
const useProblem = (): O.Option<string> => {
  const field = useFieldContext<unknown>()
  return useSelector(field.store, (state) => A.findFirst(state.meta.errors, sentence))
}

const invalid = (problem: O.Option<string>) => (O.isSome(problem) ? { "aria-invalid": true as const } : {})

const Said = (props: { readonly problem: O.Option<string> }) =>
  O.match(props.problem, { onNone: () => null, onSome: (said) => <FieldError>{said}</FieldError> })

/**
 * A box of text: a name, digits, a date, an email. `type` and `autoComplete` are the input's own, so an email box
 * gets the phone's email keyboard and a box for somebody else's email is not filled with the person's own.
 */
export const TextField = (props: {
  readonly label: string
  readonly hint?: string
  readonly inputMode?: "decimal" | "numeric"
  readonly type?: "text" | "email" | "password"
  readonly autoComplete?: string
  readonly required?: boolean
}) => {
  const field = useFieldContext<string>()
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <Input
        id={id}
        name={field.name}
        value={field.state.value}
        type={props.type}
        autoComplete={props.autoComplete}
        required={props.required}
        inputMode={props.inputMode}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        {...invalid(problem)}
      />
      {props.hint === undefined ? null : <FieldDescription>{props.hint}</FieldDescription>}
      <Said problem={problem} />
    </Field>
  )
}

/** A box of longer text. */
export const LongTextField = (props: { readonly label: string }) => {
  const field = useFieldContext<string>()
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <Textarea
        id={id}
        name={field.name}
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
 * the box is said under it, as a text box's is.
 */
export const ChoiceField = <Choice extends string>(props: {
  readonly label: string
  readonly choices: ReadonlyArray<Choice>
  readonly labelOf?: (choice: Choice) => string
}) => {
  const field = useFieldContext<Choice>()
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <NativeSelect
        id={id}
        name={field.name}
        value={field.state.value}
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
  const problem = useProblem()
  const id = React.useId()
  return (
    <Field>
      <div className="flex items-center gap-2">
        <Switch id={id} checked={field.state.value} onCheckedChange={field.handleChange} {...invalid(problem)} />
        <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      </div>
      <Said problem={problem} />
    </Field>
  )
}

const isFormSentence = S.is(Form.FormSentence)

/** An error of the whole form as a sentence: the layer's own, with its reference, or a schema's, with none. */
const formSentence = (error: unknown): O.Option<Form.FormSentence> =>
  isFormSentence(error) ? O.some(error) : O.map(sentence(error), Form.plainSentence)

/**
 * What is wrong that no one box holds: a refusal the server gave of the whole form, or a failure, with the reference
 * of one on our side on a line of its own under the sentence, as every alert of the app shows it.
 */
export const FormProblem = (props: { readonly title: string }) => {
  const form = useFormContext()
  const said = useSelector(form.store, (state) => A.findFirst(state.errors, formSentence))
  return O.match(said, {
    onNone: () => null,
    onSome: (problem) => (
      <Alert variant="destructive">
        <AlertTitle>{props.title}</AlertTitle>
        <AlertDescription>
          {problem.sentence}
          <ReferenceLine reference={problem.reference} />
        </AlertDescription>
      </Alert>
    )
  })
}

/**
 * The form's one filled button. It says what it does, and waits while the form checks what was typed and, given
 * `waiting` (the definition's submit atom's own, `useAtomValue(form.submit).waiting`), while the submit runs.
 */
const SubmitButton = ({ children, waiting = false }: { readonly children: string; readonly waiting?: boolean }) => {
  const form = useFormContext()
  const submitting = useSelector(form.store, (state) => state.isSubmitting)
  return (
    <Button type="submit" disabled={submitting || waiting}>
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
     * Opens the form on a screen: `initial` is what differs from its blanks, `problems` what it opens marked with.
     * The submit runs through the definition's atom, so its `waiting` and its failure are read from atoms; a form
     * opened on a refusal shows each reason on its field from the first draw.
     */
    const useForm = ({
      initial,
      problems = Form.noProblems
    }: {
      readonly initial: Form.Opening<Schema>
      readonly problems?: Form.Problems
    }) => {
      const send = useAtomSet(definition.submit)
      return useAppForm({
        ...definition.options(initial),
        onSubmit: definition.onSubmit(send),
        listeners: {
          onMount: ({ formApi }) => definition.put(formApi, "onServer", problems)
        }
      })
    }
    return { ...definition, useForm }
  }
})
