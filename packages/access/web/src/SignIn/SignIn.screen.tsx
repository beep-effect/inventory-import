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
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { reloadAction } from "@inventory/client/Toast.browser"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Field, FieldGroup } from "@inventory/ui/components/field"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"
import { Spinner } from "@inventory/ui/components/spinner"

import { AuthenticatorSignIn } from "../Session/Authenticator.component.tsx"
import { PasskeySignIn } from "../Session/Passkey.component.tsx"
import { EmailCodeSignIn } from "./EmailCodeSignIn.screen.tsx"
import { LastLoginHint } from "./LastLoginHint.component.tsx"
import { accountPressed, formPressed, preloadAuth, readerSignInForms, shownForm } from "./SignIn.atoms.ts"
import { shortestPassword } from "./SignIn.form.ts"
import { membershipsOf, reloadOffered } from "./SignIn.rules.ts"
import { TurnstileChallenge } from "./TurnstileChallenge.component.tsx"
import { ShownForm } from "./values/ShownForm.value.ts"

/** What the page takes: what the server offers on it (test accounts, sign-up), once known. */
export type SignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * The first screen when nobody is signed in: the test accounts in one click, sign in, or create an account. A good
 * sign-in or sign-up asks who is signed in again (`SignIn.form.ts`), and the app follows the answer.
 */
export function SignIn(props: SignInProps) {
  if (
    O.exists(props.features, (site) => O.contains(site.authenticator, true)) &&
    new URLSearchParams(globalThis.location?.search).get("verify") === "authenticator"
  )
    return <AuthenticatorSignIn />
  return <SignInForms {...props} />
}

function SignInForms(props: SignInProps) {
  const { signInForm, signUpForm } = useAtomValue(readerSignInForms)
  const [current, setShown] = useAtom(shownForm)
  const signInBoxes = signInForm.useForm({ initial: {}, problems: noProblems })
  const signUpBoxes = signUpForm.useForm({ initial: {}, problems: noProblems })
  // Each form's own submit (`submitOf`): Reset lets go of that form's attempt only.
  const signingIn = useAtomValue(signInForm.submitOf(signInBoxes), (result) => result.waiting)
  const signingUp = useAtomValue(signUpForm.submitOf(signUpBoxes), (result) => result.waiting)
  // Better Auth's client did not load (a deploy replaced it): only a reload brings it, so Reload takes the button's place.
  const reloadSignIn = useAtomValue(signInForm.submitOf(signInBoxes), reloadOffered)
  const reloadSignUp = useAtomValue(signUpForm.submitOf(signUpBoxes), reloadOffered)
  const sendSignIn = useAtomSet(signInForm.submitOf(signInBoxes))
  const resetSignUp = useAtomSet(signUpForm.submitOf(signUpBoxes))
  const [pressed, setPressed] = useAtom(accountPressed)
  const press = useAtomSet(formPressed)
  const preload = useAtomSet(preloadAuth)
  const testAccounts = O.flatMap(props.features, (features) => features.testAccounts)
  // Until the features are known nothing is offered that may then be refused.
  const offer = O.match(props.features, {
    onNone: () => SignUpOffer.Enum.Closed,
    onSome: (features) => features.signUp
  })

  const pending = signingIn || signingUp
  const ownPress = ShownForm.match(current, { SignIn: () => signingIn, SignUp: () => signingUp }) && O.isNone(pressed)
  const shownBoxes = ShownForm.match(current, { SignIn: () => signInBoxes, SignUp: () => signUpBoxes })

  /**
   * To the other form, with the email and password typed here; what the other form held of its own (a name, an
   * organization) is still there. A refusal said here, and an attempt on its way, are let go.
   */
  const switchForm = () => {
    const other = ShownForm.match(current, {
      SignIn: () => {
        signUpBoxes.setFieldValue("email", signInBoxes.state.values.email)
        signUpBoxes.setFieldValue("password", signInBoxes.state.values.password)
        return ShownForm.Enum.SignUp
      },
      SignUp: () => {
        signInBoxes.setFieldValue("email", signUpBoxes.state.values.email)
        signInBoxes.setFieldValue("password", signUpBoxes.state.values.password)
        return ShownForm.Enum.SignIn
      }
    })
    sendSignIn(Atom.Reset)
    resetSignUp(Atom.Reset)
    signInForm.put(signInBoxes, "onServer", noProblems)
    signUpForm.put(signUpBoxes, "onServer", noProblems)
    setShown(other)
  }

  // Offered only where an account can be made: closed, the page is sign-in alone.
  const switchButton = SignUpOffer.is.Closed(offer) ? null : (
    <Button type="button" variant="ghost" onClick={switchForm}>
      {ShownForm.match(current, {
        SignIn: () => "Create an account",
        SignUp: () => "I already have an account"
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
              {ShownForm.match(current, { SignIn: () => "Sign in", SignUp: () => "Create an account" })}
            </h1>
          </CardTitle>
          <CardDescription>
            {ShownForm.match(current, {
              SignIn: () =>
                SignUpOffer.matchOrElse(
                  offer,
                  {
                    Closed: () => "Use your email and password. New accounts are added by the person who runs this app."
                  },
                  () => "Use your email and password."
                ),
              SignUp: () =>
                SignUpOffer.matchOrElse(
                  offer,
                  { Invited: () => "For an email that has been invited. You will be the admin of a new organization." },
                  () => "You will be the admin of a new organization."
                )
            })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TurnstileChallenge features={props.features} />
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              setPressed(O.none())
              press(shownBoxes)
            }}
          >
            {ShownForm.match(current, {
              SignUp: () => (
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
                      {reloadSignUp ? (
                        <Button type="button" onClick={reloadAction.onClick}>
                          {reloadAction.label}
                        </Button>
                      ) : (
                        <signUpBoxes.SubmitButton waiting={pending} spinner={ownPress}>
                          Create account
                        </signUpBoxes.SubmitButton>
                      )}
                      {switchButton}
                    </Field>
                  </FieldGroup>
                </signUpBoxes.AppForm>
              ),
              SignIn: () => (
                <signInBoxes.AppForm>
                  <FieldGroup>
                    <signInBoxes.AppField name="email">
                      {(field) => (
                        <field.TextField label="Email or username" type="text" autoComplete="username" required />
                      )}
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
                    <LastLoginHint method="email" />
                    <signInBoxes.FormProblem />
                    <Field>
                      {reloadSignIn ? (
                        <Button type="button" onClick={reloadAction.onClick}>
                          {reloadAction.label}
                        </Button>
                      ) : (
                        <signInBoxes.SubmitButton waiting={pending} spinner={ownPress}>
                          Sign in
                        </signInBoxes.SubmitButton>
                      )}
                      {switchButton}
                    </Field>
                  </FieldGroup>
                </signInBoxes.AppForm>
              )
            })}
          </form>
          {current === "SignIn" ? <PasskeySignIn features={props.features} /> : null}
          {current === "SignIn" && O.exists(props.features, (features) => O.contains(features.emailCode, true)) ? (
            <EmailCodeSignIn />
          ) : null}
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
                    <Item key={Redacted.value(account.email)} role="listitem" variant="outline" size="sm">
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
                              values: { email: Redacted.value(account.email), password: testAccounts.password },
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
