/**
 * The sign-in page, drawn with the first paint (the app's sign-in gate says why). Better Auth's client is loaded
 * only when a person reaches for the page or presses, so the first page of the app does not carry it
 * ({@link preloadAuth} starts the download on pointer entry or focus). {@link readerSignInForms} supplies the
 * forms built by {@link signInFormsFor}: what is typed in the email and password boxes goes with the person from
 * one form to the other, as it always has.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/sign-in.tsx#L1

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { purchasingAvailable } from "@inventory/client/Purchasing.atoms"
import { readerWording } from "@inventory/client/Reader.atoms"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Field, FieldGroup } from "@inventory/ui/components/field"

import { LastLoginHint } from "./LastLoginHint.component.tsx"
import { OtherSignInMethods } from "./OtherSignInMethods.component.tsx"
import { accountPressed, formPressed, preloadAuth, readerSignInForms } from "./SignIn.atoms.ts"
import type { signInFormsFor } from "./SignIn.form.ts"
import { shortestPassword } from "./SignIn.form.ts"
import { reloadOffered } from "./SignIn.rules.ts"
import type { SignInProps } from "./SignIn.screen.tsx"
import { SignInSubmit } from "./SignInSubmit.component.tsx"
import { shownForm, signInView } from "./SignInView.atoms.ts"
import { SignInViewPanel } from "./SignInViewPanel.component.tsx"
import { signInLabels } from "./SignInWords.atoms.ts"
import { PasswordHint, passwordHintBook } from "./SignInWords.catalog.ts"
import { TestAccountsCard } from "./TestAccountsCard.component.tsx"
import { TurnstileChallenge } from "./TurnstileChallenge.component.tsx"
import { ShownForm } from "./values/ShownForm.value.ts"
import { SignInView } from "./values/SignInView.value.ts"

type SignInFormsProps = SignInProps
type SignInFormsBundle = ReturnType<typeof signInFormsFor>
type SignInBoxes = ReturnType<SignInFormsBundle["signInForm"]["useForm"]>
type SelfServiceBoxes = ReturnType<SignInFormsBundle["signUpForm"]["useForm"]>
type AccountBoxes = ReturnType<SignInFormsBundle["accountSignUpForm"]["useForm"]>
type SignUpBoxes =
  | { readonly canCreateOrganization: true; readonly form: SelfServiceBoxes }
  | { readonly canCreateOrganization: false; readonly form: AccountBoxes }

type AccountFieldProps = {
  readonly name: "name" | "email" | "password"
  readonly children: (
    field: Pick<Parameters<React.ComponentProps<AccountBoxes["AppField"]>["children"]>[0], "TextField">
  ) => React.ReactNode
}

const signInHeading = ({
  say,
  current,
  view,
  offer,
  canCreateOrganization
}: {
  readonly say: Atom.Type<typeof signInLabels>
  readonly current: ShownForm
  readonly view: SignInView
  readonly offer: SignUpOffer
  readonly canCreateOrganization: boolean
}): { readonly title: string; readonly description: string } =>
  ShownForm.match(current, {
    SignIn: () => ({
      title: SignInView.match(view, {
        Password: () => say("SignIn"),
        EmailCode: () => say("EmailCodeTitle"),
        WorkAccount: () => say("WorkAccountTitle"),
        ResetPassword: () => say("ResetPasswordTitle"),
        VerifyAddress: () => say("VerifyAddressTitle"),
        Handoff: () => say("HandoffTitle"),
        SecondFactor: () => say("SecondFactorTitle")
      }),
      description: SignInView.match(view, {
        Password: () => SignUpOffer.matchOrElse(offer, { Closed: () => say("Closed") }, () => say("Credentials")),
        EmailCode: () => say("EmailCodeLine"),
        WorkAccount: () => say("WorkAccountLine"),
        ResetPassword: () => say("ResetPasswordLine"),
        VerifyAddress: () => say("VerifyAddressLine"),
        Handoff: () => say("HandoffLine"),
        SecondFactor: () => say("SecondFactorLine")
      })
    }),
    SignUp: () => ({
      title: say("Create"),
      description: canCreateOrganization
        ? SignUpOffer.matchOrElse(offer, { Invited: () => say("Invited") }, () => say("Admin"))
        : say("Waiting")
    })
  })

function AccountField({ boxes, ...props }: AccountFieldProps & { readonly boxes: SignUpBoxes }) {
  if (boxes.canCreateOrganization) return <boxes.form.AppField {...props} />
  return <boxes.form.AppField {...props} />
}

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
  const say = useAtomValue(signInLabels)
  const { AppForm, FormProblem, SubmitButton } = signUpBoxes.form
  return (
    <AppForm>
      <FieldGroup>
        <AccountField boxes={signUpBoxes} name="name">
          {(field) => <field.TextField label={say("Name")} autoComplete="name" required maxLength={100} />}
        </AccountField>
        <AccountField boxes={signUpBoxes} name="email">
          {(field) => <field.TextField label={say("Email")} type="email" autoComplete="email" required />}
        </AccountField>
        <AccountField boxes={signUpBoxes} name="password">
          {(field) => (
            <field.TextField
              label={say("Password")}
              type="password"
              autoComplete="new-password"
              required
              maxLength={128}
              hint={passwordHint}
            />
          )}
        </AccountField>
        {signUpBoxes.canCreateOrganization ? (
          <signUpBoxes.form.AppField name="organization">
            {(field) => (
              <field.TextField label={say("Organization")} autoComplete="organization" required maxLength={100} />
            )}
          </signUpBoxes.form.AppField>
        ) : null}
        <FormProblem />
        <Field>
          <SignInSubmit reload={reloadSignUp}>
            <SubmitButton waiting={pending} spinner={ownPress}>
              {say("SubmitCreate")}
            </SubmitButton>
          </SignInSubmit>
          {switchButton}
        </Field>
      </FieldGroup>
    </AppForm>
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
  const say = useAtomValue(signInLabels)
  return (
    <signInBoxes.AppForm>
      <FieldGroup>
        <signInBoxes.AppField name="email">
          {(field) => <field.TextField label={say("Identifier")} type="text" autoComplete="username" required />}
        </signInBoxes.AppField>
        <signInBoxes.AppField name="password">
          {(field) => (
            <field.TextField
              label={say("Password")}
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          )}
        </signInBoxes.AppField>
        <signInBoxes.FormProblem />
        <Field>
          <SignInSubmit reload={reloadSignIn}>
            <signInBoxes.SubmitButton waiting={pending} spinner={ownPress} size="touch">
              {say("SignIn")} <LastLoginHint method="email" />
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
  const say = useAtomValue(signInLabels)
  // Offered only where an account can be made: closed, the page is sign-in alone.
  if (SignUpOffer.is.Closed(offer)) return null
  return (
    <Button type="button" variant="ghost" onClick={onSwitch}>
      {ShownForm.match(current, {
        SignIn: () => say("Create"),
        SignUp: () => say("Already")
      })}
    </Button>
  )
}

function PurchasingExample() {
  const say = useAtomValue(signInLabels)
  const available = useAtomValue(purchasingAvailable)
  if (!available) return null
  return (
    <div className="mt-5 flex flex-col items-center gap-1 border-t pt-5 text-center text-sm">
      <Button variant="outline" render={<a href="/purchasing/#lineage/RQ-1042" />}>
        {say("TryPurchasing")}
      </Button>
      <span className="text-muted-foreground">{say("PurchasingHint")}</span>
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

function useSignUpPolicy(features: SignInFormsProps["features"]) {
  const words = useAtomValue(readerWording)
  const offer = O.match(features, {
    onNone: () => SignUpOffer.Enum.Closed,
    onSome: (loaded) => loaded.signUp
  })
  const pwned = O.exists(features, (loaded) => loaded.pwnedPasswordCheck)
  const passwordHint = words.say(
    pwned
      ? PasswordHint.cases.Checked.make({ count: shortestPassword })
      : PasswordHint.cases.Minimum.make({ count: shortestPassword }),
    passwordHintBook
  )
  const hasTestAccounts = O.exists(features, (loaded) => O.isSome(loaded.testAccounts))
  const canCreateOrganization = O.exists(features, (loaded) => loaded.canCreateOrganization)
  return { offer, passwordHint, hasTestAccounts, canCreateOrganization }
}

const putCredential = ({
  boxes,
  name,
  value
}: {
  readonly boxes: SignUpBoxes
  readonly name: "email" | "password"
  readonly value: string
}) => {
  if (boxes.canCreateOrganization) return boxes.form.setFieldValue(name, value)
  return boxes.form.setFieldValue(name, value)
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
      putCredential({ boxes: signUpBoxes, name: "email", value: signInBoxes.state.values.email })
      putCredential({ boxes: signUpBoxes, name: "password", value: signInBoxes.state.values.password })
      return ShownForm.Enum.SignUp
    },
    SignUp: () => {
      signInBoxes.setFieldValue("email", signUpBoxes.form.state.values.email)
      signInBoxes.setFieldValue("password", signUpBoxes.form.state.values.password)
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
  shownBoxes: ShownForm.match(current, { SignIn: () => signInBoxes, SignUp: () => signUpBoxes.form })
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

/** Both sign-up forms are held, since hooks run every render; the stage's one is the one shown, sent and reset. */
function useSignUpForms(canCreateOrganization: boolean) {
  const { signUpForm, accountSignUpForm } = useAtomValue(readerSignInForms)
  const selfServiceBoxes = signUpForm.useForm({ initial: {}, problems: noProblems })
  const accountBoxes = accountSignUpForm.useForm({ initial: {}, problems: noProblems })
  const selfServiceSubmit = signUpForm.submitOf(selfServiceBoxes)
  const accountSubmit = accountSignUpForm.submitOf(accountBoxes)
  const resetSelfService = useAtomSet(selfServiceSubmit)
  const resetAccount = useAtomSet(accountSubmit)
  const selfService: SignUpBoxes = { canCreateOrganization: true, form: selfServiceBoxes }
  const account: SignUpBoxes = { canCreateOrganization: false, form: accountBoxes }
  return canCreateOrganization
    ? {
        signUpBoxes: selfService,
        signUpSubmit: selfServiceSubmit,
        resetSignUp: resetSelfService,
        clearSignUpProblems: () => signUpForm.put(selfServiceBoxes, "onServer", noProblems)
      }
    : {
        signUpBoxes: account,
        signUpSubmit: accountSubmit,
        resetSignUp: resetAccount,
        clearSignUpProblems: () => accountSignUpForm.put(accountBoxes, "onServer", noProblems)
      }
}

function useCredentialForms({
  current,
  canCreateOrganization,
  setShown,
  pressed,
  setPressed
}: {
  readonly current: ShownForm
  readonly canCreateOrganization: boolean
  readonly setShown: (next: ShownForm) => void
  readonly pressed: O.Option<AccountEmail>
  readonly setPressed: (next: O.Option<AccountEmail>) => void
}) {
  const { signInForm } = useAtomValue(readerSignInForms)
  const signInBoxes = signInForm.useForm({ initial: {}, problems: noProblems })
  const { signUpBoxes, clearSignUpProblems, signUpSubmit, resetSignUp } = useSignUpForms(canCreateOrganization)
  // Each form's own submit (`submitOf`): Reset lets go of that form's attempt only.
  const signingIn = useAtomValue(signInForm.submitOf(signInBoxes), isWaiting)
  const signingUp = useAtomValue(signUpSubmit, isWaiting)
  // Better Auth's client did not load (a deploy replaced it): only a reload brings it, so Reload takes the button's place.
  const reloadSignIn = useAtomValue(signInForm.submitOf(signInBoxes), reloadOffered)
  const reloadSignUp = useAtomValue(signUpSubmit, reloadOffered)
  const sendSignIn = useAtomSet(signInForm.submitOf(signInBoxes))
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
    clearSignUpProblems()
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
 * Show the credential form selected by {@link shownForm}. On sign-in, {@link OtherSignInMethods}
 * offers the site's alternatives and {@link SignInViewPanel} replaces the password form when
 * {@link signInView} selects one.
 *
 * @category constructors
 */
export function SignInForms(props: SignInFormsProps) {
  const say = useAtomValue(signInLabels)
  const [current, setShown] = useAtom(shownForm)
  const view = useAtomValue(signInView)
  // One other way of signing in is open in place of the password form; sign-up has none.
  const otherWay = ShownForm.is.SignIn(current) && !SignInView.is.Password(view)
  const [pressed, setPressed] = useAtom(accountPressed)
  const preload = useAtomSet(preloadAuth)
  const { offer, passwordHint, hasTestAccounts, canCreateOrganization } = useSignUpPolicy(props.features)
  const forms = useCredentialForms({ current, canCreateOrganization, setShown, pressed, setPressed })
  const heading = signInHeading({ say, current, view, offer, canCreateOrganization })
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
      className={`mx-auto grid w-full gap-6 max-md:[&_a]:min-h-11 [&_button]:whitespace-normal max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11 ${hasTestAccounts ? "max-w-3xl md:grid-cols-2 md:items-start" : "max-w-sm"}`}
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
