/**
 * The sign-in page, drawn with the first paint (the app's sign-in gate says why). Better Auth's client is loaded
 * only when a person reaches for the page or presses, so the first page of the app does not carry it
 * (`betterAuthClient`, which fetches it when first run). Its two forms are `SignIn.form.ts`'s: what is typed in the
 * email and password boxes goes with the person from one form to the other, as it always has.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { purchasingAvailable } from "@inventory/client/Purchasing.atoms"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Field, FieldGroup } from "@inventory/ui/components/field"

import { signInViewWords } from "../Access/AuthWords.data.ts"
import { LastLoginHint } from "./LastLoginHint.component.tsx"
import { OtherSignInMethods } from "./OtherSignInMethods.component.tsx"
import { accountPressed, formPressed, preloadAuth, readerSignInForms, shownForm, signInView } from "./SignIn.atoms.ts"
import type { signInFormsFor } from "./SignIn.form.ts"
import { shortestPassword } from "./SignIn.form.ts"
import { reloadOffered } from "./SignIn.rules.ts"
import type { SignInProps } from "./SignIn.screen.tsx"
import { SignInSubmit } from "./SignInSubmit.component.tsx"
import { SignInViewPanel } from "./SignInViewPanel.component.tsx"
import { TestAccountsCard } from "./TestAccountsCard.component.tsx"
import { TurnstileChallenge } from "./TurnstileChallenge.component.tsx"
import { ShownForm } from "./values/ShownForm.value.ts"
import { SignInView } from "./values/SignInView.value.ts"

type SignInFormsProps = SignInProps
type SignInFormsBundle = ReturnType<typeof signInFormsFor>
type SignInBoxes = ReturnType<SignInFormsBundle["signInForm"]["useForm"]>
type SignUpBoxes = ReturnType<SignInFormsBundle["signUpForm"]["useForm"]>

const signInHeading = ({
  current,
  view,
  offer
}: {
  readonly current: ShownForm
  readonly view: SignInView
  readonly offer: SignUpOffer
}): { readonly title: string; readonly description: string } =>
  ShownForm.match(current, {
    SignIn: () => ({
      title: SignInView.match(view, {
        Password: () => "Sign in",
        EmailCode: () => signInViewWords.EmailCode.title,
        WorkAccount: () => signInViewWords.WorkAccount.title,
        ResetPassword: () => signInViewWords.ResetPassword.title,
        VerifyAddress: () => signInViewWords.VerifyAddress.title,
        Handoff: () => signInViewWords.Handoff.title
      }),
      description: SignInView.match(view, {
        Password: () =>
          SignUpOffer.matchOrElse(
            offer,
            { Closed: () => "Use your email and password. New accounts are added by the person who runs this app." },
            () => "Use your email and password."
          ),
        EmailCode: () => signInViewWords.EmailCode.line,
        WorkAccount: () => signInViewWords.WorkAccount.line,
        ResetPassword: () => signInViewWords.ResetPassword.line,
        VerifyAddress: () => signInViewWords.VerifyAddress.line,
        Handoff: () => signInViewWords.Handoff.line
      })
    }),
    SignUp: () => ({
      title: "Create an account",
      description: SignUpOffer.matchOrElse(
        offer,
        { Invited: () => "For an email that has been invited. You will be the admin of a new organization." },
        () => "You will be the admin of a new organization."
      )
    })
  })

function SignUpFormFields({
  signUpBoxes,
  passwordHint,
  pending,
  ownPress,
  reloadSignUp,
  switchButton
}: {
  readonly signUpBoxes: SignUpBoxes
  readonly passwordHint: string
  readonly pending: boolean
  readonly ownPress: boolean
  readonly reloadSignUp: boolean
  readonly switchButton: React.ReactNode
}) {
  return (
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
              hint={passwordHint}
            />
          )}
        </signUpBoxes.AppField>
        <signUpBoxes.AppField name="organization">
          {(field) => (
            <field.TextField label="Organization name" autoComplete="organization" required maxLength={100} />
          )}
        </signUpBoxes.AppField>
        <signUpBoxes.FormProblem />
        <Field>
          <SignInSubmit reload={reloadSignUp}>
            <signUpBoxes.SubmitButton waiting={pending} spinner={ownPress}>
              Create account
            </signUpBoxes.SubmitButton>
          </SignInSubmit>
          {switchButton}
        </Field>
      </FieldGroup>
    </signUpBoxes.AppForm>
  )
}

function SignInFormFields({
  signInBoxes,
  pending,
  ownPress,
  reloadSignIn,
  switchButton
}: {
  readonly signInBoxes: SignInBoxes
  readonly pending: boolean
  readonly ownPress: boolean
  readonly reloadSignIn: boolean
  readonly switchButton: React.ReactNode
}) {
  return (
    <signInBoxes.AppForm>
      <FieldGroup>
        <signInBoxes.AppField name="email">
          {(field) => <field.TextField label="Email or username" type="text" autoComplete="username" required />}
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
          <SignInSubmit reload={reloadSignIn}>
            <signInBoxes.SubmitButton waiting={pending} spinner={ownPress}>
              Sign in
            </signInBoxes.SubmitButton>
          </SignInSubmit>
          {switchButton}
        </Field>
      </FieldGroup>
    </signInBoxes.AppForm>
  )
}

function SwitchFormButton({
  current,
  offer,
  onSwitch
}: {
  readonly current: ShownForm
  readonly offer: SignUpOffer
  readonly onSwitch: () => void
}) {
  // Offered only where an account can be made: closed, the page is sign-in alone.
  if (SignUpOffer.is.Closed(offer)) return null
  return (
    <Button type="button" variant="ghost" onClick={onSwitch}>
      {ShownForm.match(current, {
        SignIn: () => "Create an account",
        SignUp: () => "I already have an account"
      })}
    </Button>
  )
}

function PurchasingExample() {
  const available = useAtomValue(purchasingAvailable)
  if (!available) return null
  return (
    <div className="mt-5 flex flex-col items-center gap-1 border-t pt-5 text-center text-sm">
      <Button variant="outline" render={<a href="/purchasing/#lineage/RQ-1042" />}>
        Try the purchasing example
      </Button>
      <span className="text-muted-foreground">Fictional records for one hour. No sign-in needed.</span>
    </div>
  )
}

function CredentialFormSection({
  current,
  features,
  offer,
  passwordHint,
  signInBoxes,
  signUpBoxes,
  pending,
  ownPress,
  reloadSignIn,
  reloadSignUp,
  onSubmit,
  onSwitch
}: {
  readonly current: ShownForm
  readonly features: SignInFormsProps["features"]
  readonly offer: SignUpOffer
  readonly passwordHint: string
  readonly signInBoxes: SignInBoxes
  readonly signUpBoxes: SignUpBoxes
  readonly pending: boolean
  readonly ownPress: boolean
  readonly reloadSignIn: boolean
  readonly reloadSignUp: boolean
  readonly onSubmit: () => void
  readonly onSwitch: () => void
}) {
  const switchButton = <SwitchFormButton current={current} offer={offer} onSwitch={onSwitch} />
  return (
    <>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        {ShownForm.match(current, {
          SignUp: () => (
            <SignUpFormFields
              signUpBoxes={signUpBoxes}
              passwordHint={passwordHint}
              pending={pending}
              ownPress={ownPress}
              reloadSignUp={reloadSignUp}
              switchButton={switchButton}
            />
          ),
          SignIn: () => (
            <SignInFormFields
              signInBoxes={signInBoxes}
              pending={pending}
              ownPress={ownPress}
              reloadSignIn={reloadSignIn}
              switchButton={switchButton}
            />
          )
        })}
      </form>
      {ShownForm.is.SignIn(current) ? <OtherSignInMethods features={features} /> : null}
      <PurchasingExample />
    </>
  )
}

function TestAccountsSection({
  features,
  pending,
  signingIn,
  pressed,
  onSelect
}: {
  readonly features: SignInFormsProps["features"]
  readonly pending: boolean
  readonly signingIn: boolean
  readonly pressed: O.Option<AccountEmail>
  readonly onSelect: (input: { readonly email: AccountEmail; readonly password: string }) => void
}) {
  return O.flatMap(features, (loaded) => loaded.testAccounts).pipe(
    O.match({
      onNone: () => null,
      onSome: (offer) => (
        <TestAccountsCard
          offer={offer}
          pending={pending}
          busy={(account) => signingIn && O.contains(pressed, account.email)}
          submit={(account) => onSelect({ email: account.email, password: offer.password })}
        />
      )
    })
  )
}

const resolvedSignUpPolicy = (features: SignInFormsProps["features"]) => {
  const offer = O.match(features, {
    onNone: () => SignUpOffer.Enum.Closed,
    onSome: (loaded) => loaded.signUp
  })
  const pwned = O.exists(features, (loaded) => loaded.pwnedPasswordCheck)
  const passwordHint = `At least ${shortestPassword} characters.${
    pwned ? " Checked against passwords from known data breaches; only the start of its hash leaves the app." : ""
  }`
  const hasTestAccounts = O.exists(features, (loaded) => O.isSome(loaded.testAccounts))
  return { offer, passwordHint, hasTestAccounts }
}

const copyCredentialsOnSwitch = ({
  current,
  signInBoxes,
  signUpBoxes
}: {
  readonly current: ShownForm
  readonly signInBoxes: SignInBoxes
  readonly signUpBoxes: SignUpBoxes
}): ShownForm =>
  ShownForm.match(current, {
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

const activeFormState = ({
  current,
  signingIn,
  signingUp,
  pressed,
  signInBoxes,
  signUpBoxes
}: {
  readonly current: ShownForm
  readonly signingIn: boolean
  readonly signingUp: boolean
  readonly pressed: O.Option<AccountEmail>
  readonly signInBoxes: SignInBoxes
  readonly signUpBoxes: SignUpBoxes
}) => ({
  pending: signingIn || signingUp,
  ownPress: ShownForm.match(current, { SignIn: () => signingIn, SignUp: () => signingUp }) && O.isNone(pressed),
  shownBoxes: ShownForm.match(current, { SignIn: () => signInBoxes, SignUp: () => signUpBoxes })
})

function AuthCard({
  heading,
  features,
  children
}: {
  readonly heading: { readonly title: string; readonly description: string }
  readonly features: SignInFormsProps["features"]
  readonly children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">{heading.title}</h1>
        </CardTitle>
        <CardDescription>{heading.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <TurnstileChallenge features={features} />
        {children}
      </CardContent>
    </Card>
  )
}

const isWaiting = (result: { readonly waiting: boolean }) => result.waiting

function useCredentialForms({
  current,
  setShown,
  pressed,
  setPressed
}: {
  readonly current: ShownForm
  readonly setShown: (next: ShownForm) => void
  readonly pressed: O.Option<AccountEmail>
  readonly setPressed: (next: O.Option<AccountEmail>) => void
}) {
  const { signInForm, signUpForm } = useAtomValue(readerSignInForms)
  const signInBoxes = signInForm.useForm({ initial: {}, problems: noProblems })
  const signUpBoxes = signUpForm.useForm({ initial: {}, problems: noProblems })
  // Each form's own submit (`submitOf`): Reset lets go of that form's attempt only.
  const signingIn = useAtomValue(signInForm.submitOf(signInBoxes), isWaiting)
  const signingUp = useAtomValue(signUpForm.submitOf(signUpBoxes), isWaiting)
  // Better Auth's client did not load (a deploy replaced it): only a reload brings it, so Reload takes the button's place.
  const reloadSignIn = useAtomValue(signInForm.submitOf(signInBoxes), reloadOffered)
  const reloadSignUp = useAtomValue(signUpForm.submitOf(signUpBoxes), reloadOffered)
  const sendSignIn = useAtomSet(signInForm.submitOf(signInBoxes))
  const resetSignUp = useAtomSet(signUpForm.submitOf(signUpBoxes))
  const press = useAtomSet(formPressed)
  const { pending, ownPress, shownBoxes } = activeFormState({
    current,
    signingIn,
    signingUp,
    pressed,
    signInBoxes,
    signUpBoxes
  })

  /**
   * To the other form, with the email and password typed here; what the other form held of its own (a name, an
   * organization) is still there. A refusal said here, and an attempt on its way, are let go.
   */
  const switchForm = () => {
    const other = copyCredentialsOnSwitch({ current, signInBoxes, signUpBoxes })
    sendSignIn(Atom.Reset)
    resetSignUp(Atom.Reset)
    signInForm.put(signInBoxes, "onServer", noProblems)
    signUpForm.put(signUpBoxes, "onServer", noProblems)
    setShown(other)
  }

  const submitForm = () => {
    setPressed(O.none())
    press(shownBoxes)
  }

  const selectTestAccount = ({ email, password }: { readonly email: AccountEmail; readonly password: string }) => {
    setPressed(O.some(email))
    sendSignIn({ values: { email: Redacted.value(email), password }, form: shownBoxes })
  }

  return {
    signInBoxes,
    signUpBoxes,
    signingIn,
    reloadSignIn,
    reloadSignUp,
    pending,
    ownPress,
    switchForm,
    submitForm,
    selectTestAccount
  }
}

/**
 * Show the credential forms and additional methods offered by this site.
 *
 * @category constructors
 */
export function SignInForms(props: SignInFormsProps) {
  const [current, setShown] = useAtom(shownForm)
  const view = useAtomValue(signInView)
  // One other way of signing in is open in place of the password form; sign-up has none.
  const otherWay = ShownForm.is.SignIn(current) && !SignInView.is.Password(view)
  const [pressed, setPressed] = useAtom(accountPressed)
  const preload = useAtomSet(preloadAuth)
  const { offer, passwordHint, hasTestAccounts } = resolvedSignUpPolicy(props.features)
  const forms = useCredentialForms({ current, setShown, pressed, setPressed })
  const heading = signInHeading({ current, view, offer })
  const handlePreload = () => preload()

  const content = otherWay ? (
    <SignInViewPanel view={view} />
  ) : (
    <CredentialFormSection
      current={current}
      features={props.features}
      offer={offer}
      passwordHint={passwordHint}
      signInBoxes={forms.signInBoxes}
      signUpBoxes={forms.signUpBoxes}
      pending={forms.pending}
      ownPress={forms.ownPress}
      reloadSignIn={forms.reloadSignIn}
      reloadSignUp={forms.reloadSignUp}
      onSubmit={forms.submitForm}
      onSwitch={forms.switchForm}
    />
  )

  return (
    <div
      className={`mx-auto grid w-full gap-6 ${hasTestAccounts ? "max-w-3xl md:grid-cols-2 md:items-start" : "max-w-sm"}`}
      onPointerEnter={handlePreload}
      onFocus={handlePreload}
    >
      <AuthCard heading={heading} features={props.features}>
        {content}
      </AuthCard>

      <TestAccountsSection
        features={props.features}
        pending={forms.pending}
        signingIn={forms.signingIn}
        pressed={pressed}
        onSelect={forms.selectTestAccount}
      />
    </div>
  )
}
