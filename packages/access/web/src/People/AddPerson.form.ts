/**
 * The Add person form: an email and a role, read into the contract's `AddPerson` and sent to the people endpoint. The
 * one thing a reader must not break: the email is read by the contract's own schema (`EmailToFind`), so the form
 * refuses exactly what the server would and sends what the server reads. Whose email it is only the server knows: an
 * email nobody signed up with, or a member's, comes back as data (`AddPersonProblem`) and is said on the email box.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"

import { AddPerson } from "@inventory/access-contract/People/People.payload"
import type { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import { memberKey } from "@inventory/client/Member.atoms"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { notSentElsewhere } from "@inventory/client/Member.runtime"
import { sameMemberKey } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { toast } from "@inventory/ui/components/toast"

import type { AccessApiClient } from "../Access.runtime.ts"
import { accessApi } from "../Access.runtime.ts"
import { accessFormsFor } from "../Access/AccessForms.runtime.ts"
import { emailRefused } from "../Access/AuthWords.data.ts"
import { $I } from "../internal/identity.ts"
import { addOpen, refreshAfterAdd } from "./People.atoms.ts"

/**
 * What the email box says when it is empty: the contract's own sentence for an email left out of `AddPerson`.
 *
 * @category constants
 */
export const emailMissing = "Give the email the person signed up with."

/**
 * What the role box says of a value that is no role: the contract's own sentence for a role left out of `AddPerson`.
 *
 * @category constants
 */
export const roleRefused = "Choose a role: viewer, editor or admin."

/**
 * The email as typed, read once through the contract: an empty box, or one of spaces only, is said as missing and
 * stops there; what the contract does not read as an email is said as refused.
 */
const EmailField = S.String.pipe(
  S.withConstructorDefault(Effect.succeed("")),
  S.decodeTo(
    S.Trim.check(
      S.isNonEmpty({ message: emailMissing }).abort(),
      S.makeFilter((text) => O.isSome(EmailToFind.decodeOption(text)), { message: emailRefused })
    )
  ),
  S.decodeTo(EmailToFind)
)

/** A role, as the role box chooses it: a value that is no role is said in the contract's sentence. */
const ChosenRole = Role.annotate({ message: roleRefused })

/** What the two boxes hold, each read on its own. */
class AddPersonFields extends S.Opaque<AddPersonFields, { readonly brand: unique symbol }>()(
  S.Struct({
    email: EmailField.pipe(S.annotateKey({ description: "The email, as typed" })),
    role: ChosenRole.pipe(
      S.annotateKey({ description: "The role chosen; an editor unless another is chosen" }),
      S.withConstructorDefault(Effect.succeed<Role>("editor"))
    )
  }).pipe($I.annotate("AddPersonFields", { description: "The Add person form's two boxes, each read" }))
) {}

/**
 * The Add person form, read into the AddPerson that is sent
 *
 * **Details**
 *
 * The Add person form's boxes read into the `AddPerson` that is sent. Its encoded side is what the form holds: the
 * email as typed, and the role chosen.
 *
 * @category models
 */
export const AddPersonForm = AddPersonFields.pipe(
  S.decodeTo(S.toType(AddPerson)),
  $I.annotate("AddPersonForm", { description: "The Add person form, read into the AddPerson that is sent" })
)

export type AddPersonForm = typeof AddPersonForm.Type

export declare namespace AddPersonForm {
  /**
   * What the Add person form holds as typed: the email as typed, and the role chosen.
   *
   * @category models
   */
  export interface Encoded {
    readonly email: string
    readonly role: Role.Encoded
  }
}

/**
 * Adding a person, as the people endpoint is asked. Who is in the organization and the audit trail change, so both
 * are asked again.
 */
const sendAdd = accessApi.write<AddPerson>()((api, payload) => outlivesThePage(api.people.add({ payload })), {
  reactivityKeys: O.none()
})

/** What adding a person can fail with: what the endpoint fails with, a member's switch, and the answer's own refusal. */
type AddFailure = Effect.Error<ReturnType<AccessApiClient["people"]["add"]>> | NotSentElsewhere | AddPersonProblem

/**
 * Sends what was read and waits for the answer. Not optimistic: only the server knows whose email it is. An answer
 * that adds nobody fails with its `AddPersonProblem`; one that adds them says so and closes the dialog; one recorded
 * before the list showed it says the server's sentence as news, with no failure title, and closes the dialog too.
 */
const add = Effect.fn("AddPerson.send")(function* (
  payload: AddPerson
): Effect.fn.Return<Person, AddFailure, AtomRegistry.AtomRegistry | Scope.Scope> {
  const registry = yield* AtomRegistry.AtomRegistry
  const pressed = registry.get(memberKey)
  yield* AtomRegistry.mount(registry, sendAdd)
  registry.set(sendAdd, payload)
  const answer = yield* AtomRegistry.getResult(registry, sendAdd, { suspendOnWaiting: true })
  if (!sameMemberKey(pressed, registry.get(memberKey))) return yield* notSentElsewhere()
  if (ListBehind.is(answer)) {
    yield* Effect.sync(() => {
      toast.info(answer.reason)
      registry.set(refreshAfterAdd, O.some(answer))
      registry.set(addOpen, false)
    })
    return Person.make(answer.person)
  }
  const person = yield* Effect.fromResult(answer)
  yield* Effect.sync(() => {
    toast.success(`${person.name} added as ${person.role}`)
    registry.set(refreshAfterAdd, O.none())
    registry.set(addOpen, false)
  })
  return person
})

/**
 * The Add person form. Each box shows its problem on Save, then as it is typed in; the answer's refusal is put on the
 * email box, the problem first and what to do after it, and any other failure is said of the form.
 *
 * @category constructors
 */
export const addPersonFormFor = (words: WordsShape) =>
  accessFormsFor(words).make({
    schema: AddPersonForm,
    submit: dual(2, (payload: AddPersonForm, _context: { readonly values: AddPersonForm.Encoded }) => add(payload)),
    refused: {
      AddPersonProblem: (problem) => [{ path: "email", message: `${Redacted.value(problem.problem)} ${problem.todo}` }]
    }
  })

/**
 * The English add-person form for callers without a reader.
 *
 * @category constants
 */
export const addPersonForm = addPersonFormFor(English.words)
