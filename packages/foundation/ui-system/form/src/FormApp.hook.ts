/**
 * TanStack's form hook bound to the design system's fields: what `form.AppField` and `form.AppForm` hand a screen. The
 * rule this file protects: TanStack's keys stay `TextField`, `LongTextField`, `ChoiceField`, `SwitchField`,
 * `FormProblem` and `SubmitButton`, so every `field.TextField` a form draws keeps drawing.
 *
 * @packageDocumentation
 */

import { createFormHook } from "@tanstack/react-form"

import {
  FormChoiceField,
  FormLongTextField,
  FormProblem,
  FormSubmitButton,
  FormSwitchField,
  FormTextField
} from "./Form.component.tsx"
import { fieldContext, formContext } from "./Form.hook.ts"

/**
 * Create a TanStack form while binding the design system's fields and submit controls.
 *
 * @category constructors
 */
export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField: FormTextField,
    LongTextField: FormLongTextField,
    ChoiceField: FormChoiceField,
    SwitchField: FormSwitchField
  },
  formComponents: { FormProblem, SubmitButton: FormSubmitButton }
})
