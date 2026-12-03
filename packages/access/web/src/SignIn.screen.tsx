/**
 * The sign-in page, drawn with the first paint (the app's sign-in gate says why). Better Auth's client is loaded
 * only when a person reaches for the page or presses, so the first page of the app does not carry it
 * (`betterAuthClient`, which fetches it when first run). Its two forms are `SignIn.form.ts`'s: what is typed in the
 * email and password boxes goes with the person from one form to the other, as it always has.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { betterAuthClient } from "@beep/better-auth/Client"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import type { Pressable } from "@inventory/form/Form.rules"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"
import { Spinner } from "@inventory/ui/components/spinner"

import { roleWords } from "./Access.data.ts"
import { reportFormPress } from "./Access/AccessForms.runtime.ts"
import { withPageContext } from "./Access/PageContext.runtime.ts"
import { ShownForm, shortestPassword, signInForm, signUpForm } from "./SignIn.form.ts"
import { authSentence } from "./internal/authWords.ts"
import { createOrganization } from "./internal/firstOrganization.ts"

/** Fetches Better Auth's client as soon as the person reaches for the page, so the press itself does not wait. */
const preloadAuth = Atom.fn((_: void) =>
  withPageContext(
    betterAuthClient.preload.pipe(Effect.catchDefect(() => Effect.logDebug("Better Auth preload failed")))
  )
)

/** Where the account belongs, and as what: one line per organization ("Admin, Example Works (test)"). */
const membershipsOf = (account: TestAccount) =>
  A.map(account.memberships, (membership) => `${roleWords[membership.role]}, ${membership.organizationName}`)

/** Which of the page's two forms is shown. */
const shownForm = Atom.make<ShownForm>("sign-in")

/**
 * The test account whose one-click sign-in was pressed last, so its button, and no other, shows that it is working;
 * none once the form's own button is pressed.
 */
const accountPressed = Atom.make<O.Option<string>>(O.none())

const pressSignIn = reportFormPress("The sign-in form stopped before it was sent")

/**
 * TanStack checks the boxes before handing what was typed to the form's own submit. The atom is handed the form, not a
 * function: a setter given a function calls it as an updater and passes its result on, so the press would arrive as
 * TanStack's promise and fail every time.
 */
const formPressed = Atom.fn((form: Pressable) => withPageContext(pressSignIn(() => form.handleSubmit())))

const organizationName = Atom.make("")

/**
 * What to say under the form after a refusal, while nothing is on its way: Better Auth's own sentence, or a general one
 * for a failure that is not a refusal.
 */
const refusalOf = (result: AsyncResult.AsyncResult<void, BetterAuthRefused>): O.Option<string> =>
  !AsyncResult.isFailure(result) || result.waiting
    ? O.none()
    : result.pipe(
        AsyncResult.error,
        O.match({ onNone: () => "Something went wrong. Try again.", onSome: authSentence }),
        O.some
      )

/**
 * The first screen when nobody is signed in: the test accounts in one click, sign in, or create an account. A good
 * sign-in or sign-up asks who is signed in again (`SignIn.form.ts`), and the app follows the answer.
 */
export function SignIn(props: { readonly features: O.Option<SignInFeatures> }) {
  const [current, setShown] = useAtom(shownForm)
  const signInBoxes = signInForm.useForm({ initial: {}, problems: noProblems })
  const signUpBoxes = signUpForm.useForm({ initial: {}, problems: noProblems })
  const signingIn = useAtomValue(signInForm.submit, (result) => result.waiting)
  const signingUp = useAtomValue(signUpForm.submit, (result) => result.waiting)
  const sendSignIn = useAtomSet(signInForm.submit)
  const resetSignUp = useAtomSet(signUpForm.submit)
  const [pressed, setPressed] = useAtom(accountPressed)
  const press = useAtomSet(formPressed)
  const preload = useAtomSet(preloadAuth)
  const testAccounts = O.flatMap(props.features, (features) => features.testAccounts)
  // Until the features are known nothing is offered that may then be refused.
  const offer = O.match(props.features, {
    onNone: () => SignUpOffer.Enum.closed,
    onSome: (features) => features.signUp
  })

  const pending = signingIn || signingUp
  const ownPress =
    ShownForm.match(current, { "sign-in": () => signingIn, "sign-up": () => signingUp }) && O.isNone(pressed)
  const shownBoxes = ShownForm.match(current, { "sign-in": () => signInBoxes, "sign-up": () => signUpBoxes })

  /**
   * To the other form, with the email and password typed here; what the other form held of its own (a name, an
   * organization) is still there. A refusal said here, and an attempt on its way, are let go.
   */
  const switchForm = () => {
    const other = ShownForm.match(current, {
      "sign-in": () => {
        signUpBoxes.setFieldValue("email", signInBoxes.state.values.email)
        signUpBoxes.setFieldValue("password", signInBoxes.state.values.password)
        return ShownForm.Enum["sign-up"]
      },
      "sign-up": () => {
        signInBoxes.setFieldValue("email", signUpBoxes.state.values.email)
        signInBoxes.setFieldValue("password", signUpBoxes.state.values.password)
        return ShownForm.Enum["sign-in"]
      }
    })
    sendSignIn(Atom.Reset)
    resetSignUp(Atom.Reset)
    signInForm.put(signInBoxes, "onServer", noProblems)
    signUpForm.put(signUpBoxes, "onServer", noProblems)
    setShown(other)
  }

  // Offered only where an account can be made: closed, the page is sign-in alone.
  const switchButton = SignUpOffer.is.closed(offer) ? null : (
    <Button type="button" variant="ghost" onClick={switchForm}>
      {ShownForm.match(current, {
        "sign-in": () => "Create an account",
        "sign-up": () => "I already have an account"
      })}
    </Button>
  )

  return (
    <div
      className={`mx-auto grid w-full gap-6 ${O.isNone(testAccounts) ? "max-w-sm" : "max-w-3xl md:grid-cols-2 md:items-start"}`}
      onPointerEnter={() => preload()}
      onFocus={() => preload()}
    >
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl font-semibold tracking-tight">
              {ShownForm.match(current, { "sign-in": () => "Sign in", "sign-up": () => "Create an account" })}
            </h1>
          </CardTitle>
          <CardDescription>
            {ShownForm.match(current, {
              "sign-in": () =>
                SignUpOffer.matchOrElse(
                  offer,
                  {
                    closed: () => "Use your email and password. New accounts are added by the person who runs this app."
                  },
                  () => "Use your email and password."
                ),
              "sign-up": () =>
                SignUpOffer.matchOrElse(
                  offer,
                  { invited: () => "For an email that has been invited. You will be the admin of a new organization." },
                  () => "You will be the admin of a new organization."
                )
            })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              setPressed(O.none())
              press(shownBoxes)
            }}
          >
            {ShownForm.match(current, {
              "sign-up": () => (
                <signUpBoxes.AppForm>
                  <FieldGroup>
                    <signUpBoxes.AppField name="name">
                      {(field) => <field.TextField label="Your name" autoComplete="name" required maxLength={100} />}
                    </signUpBoxes.AppField>
                    <signUpBoxes.AppField name="email">
                      {(field) => <field.TextField label="Email" type="email" autoComplete="email" required />}
                    </signUpBoxes.AppField>
                    <signUpBoxes.AppField name="password">
                      {(field) => (
                        <field.TextField
                          label="Password"
                          type="password"
                          autoComplete="new-password"
                          required
                          maxLength={128}
                          hint={`At least ${shortestPassword} characters.${
                            O.exists(props.features, (features) => features.pwnedPasswordCheck)
                              ? " Checked against passwords from known data breaches; only the start of its hash leaves the app."
                              : ""
                          }`}
                        />
                      )}
                    </signUpBoxes.AppField>
                    <signUpBoxes.AppField name="organization">
                      {(field) => (
                        <field.TextField
                          label="Organization name"
                          autoComplete="organization"
                          required
                          maxLength={100}
                        />
                      )}
                    </signUpBoxes.AppField>
                    <signUpBoxes.FormProblem />
                    <Field>
                      <signUpBoxes.SubmitButton waiting={pending} spinner={ownPress}>
                        Create account
                      </signUpBoxes.SubmitButton>
                      {switchButton}
                    </Field>
                  </FieldGroup>
                </signUpBoxes.AppForm>
              ),
              "sign-in": () => (
                <signInBoxes.AppForm>
                  <FieldGroup>
                    <signInBoxes.AppField name="email">
                      {(field) => <field.TextField label="Email" type="email" autoComplete="email" required />}
                    </signInBoxes.AppField>
                    <signInBoxes.AppField name="password">
                      {(field) => (
                        <field.TextField
                          label="Password"
                          type="password"
                          autoComplete="current-password"
                          required
                          maxLength={128}
                        />
                      )}
                    </signInBoxes.AppField>
                    <signInBoxes.FormProblem />
                    <Field>
                      <signInBoxes.SubmitButton waiting={pending} spinner={ownPress}>
                        Sign in
                      </signInBoxes.SubmitButton>
                      {switchButton}
                    </Field>
                  </FieldGroup>
                </signInBoxes.AppForm>
              )
            })}
          </form>
        </CardContent>
      </Card>

      {O.match(testAccounts, {
        onNone: () => null,
        onSome: (testAccounts) => (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-base font-semibold">Test accounts</h2>
              </CardTitle>
              <CardDescription>
                Each signs in with one click. Local only: their password is{" "}
                <code className="font-mono text-foreground">{testAccounts.password}</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {A.isReadonlyArrayEmpty(testAccounts.accounts) ? (
                <p className="text-sm text-muted-foreground">
                  This database has none. <code className="font-mono">bun run dev</code> writes them into the local
                  database.
                </p>
              ) : (
                <div role="list" className="flex flex-col gap-2">
                  {A.map(testAccounts.accounts, (account) => (
                    <Item key={account.email} role="listitem" variant="outline" size="sm">
                      <ItemContent className="min-w-0">
                        <ItemTitle>{account.name}</ItemTitle>
                        {A.map(membershipsOf(account), (line) => (
                          <ItemDescription key={line}>{line}</ItemDescription>
                        ))}
                      </ItemContent>
                      <ItemActions>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() => {
                            setPressed(O.some(account.email))
                            // The sign-in form's own sign-in, with this account: a refusal is said under the form
                            // shown, as it always was.
                            sendSignIn({
                              values: { email: account.email, password: testAccounts.password },
                              form: shownBoxes
                            })
                          }}
                        >
                          {signingIn && O.contains(pressed, account.email) ? <Spinner /> : null}
                          Sign in<span className="sr-only"> as {account.name}</span>
                        </Button>
                      </ItemActions>
                    </Item>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

/** Signed in, but in no organization yet (an account whose organization was not created): create one. */
export function CreateOrganization(props: { readonly onCreated: () => void; readonly onSignOut: () => void }) {
  const id = React.useId()
  const [name, setName] = useAtom(organizationName)
  const result = useAtomValue(createOrganization)
  const create = useAtomSet(createOrganization)
  const refused = refusalOf(result)
  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">Create your organization</h1>
        </CardTitle>
        <CardDescription>You will be its admin. Everything you add belongs to it.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            create({ name, onCreated: props.onCreated })
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-organization`}>Organization name</FieldLabel>
              <Input
                id={`${id}-organization`}
                autoComplete="organization"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            {O.match(refused, { onNone: () => null, onSome: (message) => <FieldError>{message}</FieldError> })}
            <Field>
              <Button type="submit" disabled={result.waiting}>
                {result.waiting && <Spinner />}
                Create organization
              </Button>
              <Button type="button" variant="ghost" onClick={props.onSignOut}>
                Sign out
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
