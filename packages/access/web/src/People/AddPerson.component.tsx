/**
 * The dialog that adds a person by the email they signed up with, and the form inside it.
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
import { addOpen } from "./People.atoms.ts"
import { roleChoice } from "./People.rules.ts"

/**
 * The dialog that adds a person by the email they signed up with. Not optimistic: only the server knows whose email it
 * is. Its boxes are the Add person form's (`AddPerson.form.ts`), opened blank each time the dialog opens; closing it
 * lets go of an add on its way, as before.
 *
 * @category constructors
 */
export function AddPersonDialog() {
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
      <DialogTrigger asChild>
        <Button>Add a person</Button>
      </DialogTrigger>
      <DialogContent>
        <AddPersonFields />
      </DialogContent>
    </Dialog>
  )
}

const pressAddPerson = reportFormPress("Add a person's form stopped before it was sent")

/**
 * The form inside the dialog. The button says it is adding while it waits, a box shows its problem on Save, and an
 * email nobody signed up with comes back as data, said on the email box so it can be corrected in place.
 */
function AddPersonFields() {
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
          <DialogTitle>Add a person</DialogTitle>
          <DialogDescription>They sign up first. Then add them here by the email they used.</DialogDescription>
        </DialogHeader>
        <FieldGroup className="my-4">
          <form.AppField name="email">
            {(field) => <field.TextField label="Email" type="email" autoComplete="off" required />}
          </form.AppField>
          <form.AppField name="role">
            {(field) => <field.ChoiceField label="Role" choices={Role.literals} labelOf={roleChoice} />}
          </form.AppField>
          <form.FormProblem title="Not added" />
        </FieldGroup>
        <DialogFooter>
          <form.SubmitButton waiting={waiting}>{waiting ? "Adding" : "Add"}</form.SubmitButton>
        </DialogFooter>
      </form.AppForm>
    </form>
  )
}
