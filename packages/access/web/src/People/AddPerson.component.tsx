/**
 * The dialog that adds a person by the email they signed up with ({@link AddPersonDialog}), and the form inside it.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { noProblems } from "@inventory/form/values/Problems.value"
import { Role } from "@inventory/kernel/Role"
import { Button } from "@inventory/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@inventory/ui/components/dialog"
import { FieldGroup } from "@inventory/ui/components/field"

import { reportFormPress } from "../Access/AccessForms.runtime.ts"
import { drawnFormOf, letGoOfAdd, readerAddPersonForm } from "./AddPerson.atoms.ts"
import { peopleLabels } from "./Groups.atoms.ts"
import { addOpen } from "./People.atoms.ts"
import { roleChoice } from "./People.rules.ts"

/**
 * The dialog that adds a person by the email they signed up with. Not optimistic: only the server knows whose
 * email it is. Each time {@link addOpen} opens the dialog, the fields from {@link readerAddPersonForm} start
 * blank. Closing it calls {@link letGoOfAdd} to release a pending add.
 *
 * @category constructors
 */
export function AddPersonDialog() {
  const say = useAtomValue(peopleLabels)
  const [open, setOpen] = useAtom(addOpen)
  const letGo = useAtomSet(letGoOfAdd)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        letGo()
      }}
    >
      <DialogTrigger render={<Button size="touch" />}>{say("AddPerson")}</DialogTrigger>
      <DialogContent className="[&_[data-slot=dialog-close]]:size-11 [&_button]:min-h-11 [&_input]:min-h-11">
        <AddPersonFields />
      </DialogContent>
    </Dialog>
  )
}

const pressAddPerson = reportFormPress("Add a person's form stopped before it was sent")

/**
 * The fields from {@link readerAddPersonForm} inside {@link AddPersonDialog}. The button says it is adding
 * while it waits, a box shows its problem on Save, and an email nobody signed up with comes back as data, said
 * on the email box so it can be corrected in place. {@link drawnFormOf} identifies the form so {@link letGoOfAdd}
 * resets only its submission when the dialog closes.
 */
function AddPersonFields() {
  const say = useAtomValue(peopleLabels)
  const addPersonForm = useAtomValue(readerAddPersonForm)
  const form = addPersonForm.useForm({ initial: {}, problems: noProblems })
  useAtomMount(drawnFormOf(form.formId))
  const waiting = useAtomValue(addPersonForm.submitOf(form), (result) => result.waiting)
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        // TanStack checks the boxes, then hands what was typed to the form's own submit, which says its own failures;
        // its Promise is taken in as an Effect on the page's runtime, and anything else that stops it is logged.
        pageRuntime().runFork(pressAddPerson(() => form.handleSubmit()))
      }}
    >
      <form.AppForm>
        <DialogHeader>
          <DialogTitle>{say("AddPerson")}</DialogTitle>
          <DialogDescription>{say("AddHelp")}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="my-4">
          <form.AppField name="email">
            {(field) => <field.TextField label={say("Email")} type="email" autoComplete="off" required />}
          </form.AppField>
          <form.AppField name="role">
            {(field) => (
              <field.ChoiceField
                label={say("Role")}
                choices={Role.literals}
                labelOf={(role) => say(roleChoice(role))}
              />
            )}
          </form.AppField>
          <form.FormProblem title={say("NotAdded")} />
        </FieldGroup>
        <DialogFooter>
          <form.SubmitButton waiting={waiting}>{waiting ? say("Adding") : say("Add")}</form.SubmitButton>
        </DialogFooter>
      </form.AppForm>
    </form>
  )
}
