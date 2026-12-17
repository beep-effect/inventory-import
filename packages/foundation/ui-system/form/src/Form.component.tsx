/**
 * The design system's fields bound to TanStack's form: a box of text, a longer box, a choice, a switch, what is wrong
 * with the whole form, and its one filled button. The form hook registers them with TanStack under its own keys
 * (`field.TextField`, `form.SubmitButton`). TanStack owns the form's state; each box reads its field from TanStack's
 * context.
 *
 * **Details**
 *
 * This is the one module that reads TanStack's store through its hook. The package’s lint configuration permits
 * this here so that the other fields can use the same binding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

// The one exception to the atoms lint: the fields and the form read TanStack's store here (the package's `.oxlintrc.json`).
import { useSelector } from "@tanstack/react-form"

import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"
import { Spinner } from "@inventory/ui/components/spinner"
import { Switch } from "@inventory/ui/components/switch"
import { Textarea } from "@inventory/ui/components/textarea"

import { useBoxRef, useFieldContext, useFormContext } from "./Form.hook.ts"
import { errorSentence, formSentence } from "./Form.rules.ts"

/** The first thing wrong with the box this is drawn in, as TanStack holds it. */
const useProblem = (): O.Option<string> => {
  const field = useFieldContext<unknown>()
  return useSelector(field.store, (state) => A.findFirst(state.meta.errors, (error) => errorSentence(error)))
}

/**
 * What every bound box is drawn with: its field from TanStack's context and the first thing wrong with it. The kit's
 * `Field` gives its control and label their ids, so a box passes none. Each box reads the ref that says where the form
 * is drawn with `useBoxRef`, at the element it gives it to.
 */
const useBox = <Value,>() => {
  const field = useFieldContext<Value>()
  return { field, problem: useProblem() }
}

// The field marks its control invalid from `invalid` on `Field`; the control says so too, so the form's ref finds the
// first one to focus (`[aria-invalid="true"]`) whatever the field writes.
const invalid = (problem: O.Option<string>) => (O.isSome(problem) ? { "aria-invalid": true as const } : {})

const Said = (props: { readonly problem: O.Option<string> }) =>
  O.match(props.problem, { onNone: () => null, onSome: (said) => <FieldError>{said}</FieldError> })

/**
 * What a box of text is drawn with: see `FormTextField`.
 *
 * @category models
 */
export type FormTextFieldProps = {
  readonly label: string
  readonly hint?: string
  // literal-case: the DOM's inputmode attribute (HTMLElement.inputMode)
  readonly inputMode?: "decimal" | "numeric"
  // literal-case: the DOM's input type attribute (HTMLInputElement.type)
  readonly type?: "text" | "email" | "password" | "date"
  readonly placeholder?: string
  readonly autoComplete?: string
  readonly required?: boolean
  readonly autoFocus?: boolean
  readonly touch?: boolean
  readonly maxLength?: number
}

/**
 * A box of text: a name, digits, a date, an email. `type` and `autoComplete` are the input's own, so an email box
 * gets the phone's email keyboard, a date box the browser's own calendar (it still holds year-month-day text), and a
 * box for somebody else's email is not filled with the person's own (`autoComplete="off"` keeps the browser's
 * suggestions away from a box they do not fit). `placeholder` is what an empty box shows ("Not set"). `autoFocus`
 * puts the caret in it as the form opens, and `touch` makes it a tap target of 44 px on a phone, as a panel opened
 * from a row needs.
 * `maxLength` is the input's own too: nothing longer can be typed in, as a server's bound asks (a password of 128).
 *
 * @category constructors
 */
export const FormTextField = (props: FormTextFieldProps) => {
  const { field, problem } = useBox<string>()
  return (
    <Field invalid={O.isSome(problem)}>
      <FieldLabel>{props.label}</FieldLabel>
      <Input
        ref={useBoxRef(field.form)}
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

/**
 * What a box of longer text is drawn with: its label, and how many lines high it is.
 *
 * @category models
 */
export type FormLongTextFieldProps = { readonly label: string; readonly rows?: number }

/** A box of longer text, `rows` lines high.
 *
 * @category constructors
 */
export const FormLongTextField = (props: FormLongTextFieldProps) => {
  const { field, problem } = useBox<string>()
  return (
    <Field invalid={O.isSome(problem)}>
      <FieldLabel>{props.label}</FieldLabel>
      <Textarea
        ref={useBoxRef(field.form)}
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
 * What a choice is drawn with: see `FormChoiceField`.
 *
 * @category models
 */
export type FormChoiceFieldProps<Choice extends string> = {
  readonly label: string
  readonly choices: ReadonlyArray<Choice>
  readonly labelOf?: (choice: Choice) => string
  readonly touch?: boolean
}

/**
 * One of a listed set. The list is the schema's literals, so a choice outside it cannot be made; `labelOf` words each
 * choice for the person ("Editor: can import"), and a choice is shown as itself without it. A problem a refusal put on
 * the box is said under it, as a text box's is. `touch`, as on `FormTextField`.
 *
 * @category constructors
 */
export const FormChoiceField = <Choice extends string>(props: FormChoiceFieldProps<Choice>) => {
  const { field, problem } = useBox<Choice>()
  const labelOf = (choice: Choice) => (props.labelOf === undefined ? choice : props.labelOf(choice))
  return (
    <Field invalid={O.isSome(problem)}>
      <FieldLabel>{props.label}</FieldLabel>
      {/* The choices go on the root as data too, so the trigger shows the chosen one's words before the list opens. */}
      <Select
        items={A.map(props.choices, (choice) => ({ value: choice, label: labelOf(choice) }))}
        name={field.name}
        value={field.state.value}
        onValueChange={(next) =>
          O.map(
            A.findFirst(props.choices, (choice) => choice === next),
            (choice) => field.handleChange(choice)
          )
        }
      >
        <SelectTrigger
          ref={useBoxRef(field.form)}
          className={props.touch === true ? "max-md:h-11" : ""}
          onBlur={field.handleBlur}
          {...invalid(problem)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {A.map(props.choices, (choice) => (
            <SelectItem key={choice} value={choice}>
              {labelOf(choice)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Said problem={problem} />
    </Field>
  )
}

/**
 * What a switch is drawn with: its label.
 *
 * @category models
 */
export type FormSwitchFieldProps = { readonly label: string }

/** A yes or a no.
 *
 * @category constructors
 */
export const FormSwitchField = (props: FormSwitchFieldProps) => {
  const { field, problem } = useBox<boolean>()
  return (
    <Field invalid={O.isSome(problem)}>
      <div className="flex items-center gap-2">
        <Switch
          ref={useBoxRef(field.form)}
          checked={field.state.value}
          onCheckedChange={(checked) => field.handleChange(checked)}
          {...invalid(problem)}
        />
        <FieldLabel>{props.label}</FieldLabel>
      </div>
      <Said problem={problem} />
    </Field>
  )
}

/**
 * What the form's own problem is drawn with: an alert's title, or none for the sentence alone.
 *
 * @category models
 */
export type FormProblemProps = { readonly title?: string }

/**
 * What is wrong that no one box holds: a refusal the server gave of the whole form, or a failure, with the reference
 * of one on our side on a line of its own under the sentence, as every alert of the app shows it. Given no `title`,
 * it is the sentence alone, a line under the boxes as a box's own problem is drawn (the sign-in page's, which has
 * said a refusal so since before its form moved here).
 *
 * @category constructors
 */
export const FormProblem = (props: FormProblemProps) => {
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
 * What the form's button is drawn with: its words, and whether it waits or draws a spinner.
 *
 * @category models
 */
export type FormSubmitButtonProps = {
  readonly children: React.ReactNode
  readonly waiting?: boolean
  readonly spinner?: boolean
  readonly size?: React.ComponentProps<typeof Button>["size"]
}

/**
 * The form's one filled button. It says what it does, and waits while the form checks what was typed and, given
 * `waiting` (the form's own submit atom's, `useAtomValue(definition.submitOf(form)).waiting`), while the submit
 * runs. Given `spinner`, it draws the kit's spinner before its words: for a button whose wait is the person's own
 * press, where another press on the screen (a test account's one-click sign-in) can also make it wait.
 *
 * @category constructors
 */
export const FormSubmitButton = ({
  children,
  waiting = false,
  spinner = false,
  size = "default"
}: FormSubmitButtonProps) => {
  const form = useFormContext()
  const submitting = useSelector(form.store, (state) => state.isSubmitting)
  return (
    <Button type="submit" size={size} disabled={submitting || waiting}>
      {spinner ? <Spinner /> : null}
      {children}
    </Button>
  )
}
