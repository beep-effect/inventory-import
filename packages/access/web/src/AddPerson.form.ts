/**
 * The Add person form: an email and a role, read into the contract's `AddPerson` and sent to the people endpoint. The
 * one thing a reader must not break: the email is read by the contract's own schema (`EmailToFind`), so the form
 * refuses exactly what the server would and sends what the server reads. Whose email it is only the server knows: an
 * email nobody signed up with, or a member's, comes back as data (`AddPersonProblem`) and is said on the email box.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { toast } from "sonner"

import { AddPerson } from "@inventory/access-contract/People/People.payload"
import type { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { NotSentElsewhere } from "@inventory/client/MemberAtoms"
import { ofMember } from "@inventory/client/MemberAtoms"
import { fieldCodec } from "@inventory/form/Form"
import { Role } from "@inventory/kernel/Role"

import type { AccessApiClient } from "./Access.runtime.ts"
import { accessApi, accessKeys } from "./Access.runtime.ts"
import { accessForms } from "./internal/forms.ts"
import { $AccessWebId } from "./internal/identity.ts"

const $I = $AccessWebId.create("AddPerson")

/** What the email box says when it is empty: the contract's own sentence for an email left out of `AddPerson`. */
export const emailMissing = "Give the email the person signed up with."

/**
 * What it says of an email the contract does not read as one: the sentence `sayError` says when the server refuses
 * the email of a request.
 */
export const emailRefused = "Email was not accepted. Check it and try again."

/** What the role box says of a value that is no role: the contract's own sentence for a role left out of `AddPerson`. */
export const roleRefused = "Choose a role: viewer, editor or admin."

const trimmed = S.decodeOption(S.Trim)
const findable = S.decodeOption(EmailToFind)

/**
 * The email as typed. Empty (or only spaces) and not an email are two sentences; the text itself is sent, for the
 * contract's `EmailToFind` to trim and lower-case once.
 */
export const EmailField = fieldCodec(S.String)({
  read: (text) =>
    O.exists(trimmed(text), Str.isEmpty)
      ? Result.fail(emailMissing)
      : O.isSome(findable(text))
        ? Result.succeed(text)
        : Result.fail(emailRefused),
  show: identity
})

/** A role, as the role box chooses it: a value that is no role is said in the contract's sentence. */
const ChosenRole = Role.annotate({ message: roleRefused })

/** What the two boxes hold, each read on its own. */
class AddPersonFields extends S.Opaque<AddPersonFields, { readonly brand: unique symbol }>()(
  S.Struct({
    email: EmailField.pipe($I.annoteKey("AddPersonFields.email", { description: "The email, as typed" })),
    role: ChosenRole.pipe(
      $I.annoteKey("AddPersonFields.role", { description: "The role chosen; an editor unless another is chosen" }),
      S.withConstructorDefault(Effect.succeed<Role>("editor"))
    )
  }).pipe($I.annoteSchema("AddPersonFields", { description: "The Add person form's two boxes, each read" }))
) {}

/**
 * The Add person form's boxes read into the `AddPerson` that is sent. Its encoded side is what the form holds: the
 * email as typed, and the role chosen.
 */
export const AddPersonForm = AddPersonFields.pipe(
  S.decodeTo(
    AddPerson,
    SchemaTransformation.transform({
      decode: (fields: AddPersonFields): AddPerson.Encoded => ({ email: fields.email, role: fields.role }),
      encode: (sent: AddPerson.Encoded): AddPersonFields => AddPersonFields.make(sent)
    })
  ),
  $I.annoteSchema("AddPersonForm", { description: "The Add person form, read into the AddPerson that is sent" })
)

/** The `AddPerson` the form sends. */
export type AddPersonForm = typeof AddPersonForm.Type

/** What the Add person form holds as typed: the email as typed, and the role chosen. */
export declare namespace AddPersonForm {
  export interface Encoded {
    readonly email: string
    readonly role: Role.Encoded
  }
}

/** Whether the Add person dialog is open: the signed-in member's, as everything they open is. */
export const addOpen = ofMember(() => false)

/**
 * Adding a person, as the people endpoint is asked. Who is in the organization and the audit trail change, so both
 * are asked again.
 */
const sendAdd = accessApi.write<AddPerson>()((api, payload) => api.people.add({ payload }), {
  reactivityKeys: O.some([...accessKeys.people, ...accessKeys.activity])
})

/** What adding a person can fail with: what the endpoint fails with, a member's switch, and the answer's own refusal. */
type AddFailure = Effect.Error<ReturnType<AccessApiClient["people"]["add"]>> | NotSentElsewhere | AddPersonProblem

/**
 * Sends what was read and waits for the answer. Not optimistic: only the server knows whose email it is. An answer
 * that adds nobody fails with its `AddPersonProblem`; one that adds them says so and closes the dialog.
 */
const add = Effect.fn("AddPerson.send")(function* (
  payload: AddPerson
): Effect.fn.Return<Person, AddFailure, AtomRegistry.AtomRegistry | Scope.Scope> {
  const registry = yield* AtomRegistry.AtomRegistry
  yield* AtomRegistry.mount(registry, sendAdd)
  registry.set(sendAdd, payload)
  const outcome = yield* AtomRegistry.getResult(registry, sendAdd, { suspendOnWaiting: true })
  const person = yield* Effect.fromResult(outcome)
  yield* Effect.sync(() => {
    toast.success(`${person.name} added as ${person.role}`)
    registry.set(addOpen, false)
  })
  return person
})

/**
 * The Add person form. Each box shows its problem on Save, then as it is typed in; the answer's refusal is put on the
 * email box, the problem first and what to do after it, and any other failure is said of the form.
 */
export const addPersonForm = accessForms.make({
  schema: AddPersonForm,
  submit: add,
  refused: {
    AddPersonProblem: (problem) => [{ path: "email", message: `${problem.problem} ${problem.todo}` }]
  }
})
