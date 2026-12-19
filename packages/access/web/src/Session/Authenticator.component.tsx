/**
 * {@link AuthenticatorSettings} lets signed-in members enroll an authenticator and manage recovery codes.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/two-factor-settings.tsx
// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/enable-two-factor-dialog.tsx

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { TurnstileChallenge } from "../SignIn/TurnstileChallenge.component.tsx"
import { AuthenticatorStatusScope, EnrollmentScope } from "./Authenticator.atoms.ts"
import { AuthenticatorCopy, authenticatorBook } from "./Authenticator.catalog.ts"
import * as AuthenticatorState from "./Authenticator.state.ts"
import { AuthenticatorProof } from "./AuthenticatorProof.component.tsx"
import { AuthenticatorQr } from "./AuthenticatorQr.component.tsx"
import { RecoveryCodes, RecoveryCodesSheet } from "./RecoveryCodes.component.tsx"
import { RecoveryHistory } from "./RecoveryHistory.component.tsx"
import { sessionView } from "./Session.atoms.ts"

type AuthenticatorSettingsProps = { readonly features: O.Option<SignInFeatures> }
type EnrollmentProps = AuthenticatorSettingsProps & {
  readonly userId: string
  readonly enabled: boolean
  readonly hasPassword: boolean
  readonly email: Redacted.Redacted<string>
}
type SettingsStatusProps = AuthenticatorSettingsProps

const copy = AuthenticatorCopy.cases
const { Message, State } = AuthenticatorState
const cancelEnrollment = Message.cases.Cancel.make({})

function Enrollment({ features, enabled, hasPassword, email, userId }: EnrollmentProps) {
  const [state, tell] = useAtom(EnrollmentScope.use())
  const say = useAtomValue(readerWording).say(authenticatorBook)
  const cancel = () => tell(cancelEnrollment)
  const cancelLabel = say(copy.Cancel.make({}))
  const enrolled = () => (
    <>
      <p role="status">{say(copy.Enabled.make({}))}</p>
      <RecoveryCodes hasPassword={hasPassword} userId={userId} />
    </>
  )
  const scan = ({
    totpURI,
    refused,
    waiting
  }: {
    readonly totpURI: Redacted.Redacted<string>
    readonly refused: boolean
    readonly waiting: boolean
  }) => (
    <>
      <AuthenticatorQr uri={totpURI} />
      <AuthenticatorProof
        waiting={waiting}
        {...(refused ? { problem: say(copy.TotpRefused.make({})) } : {})}
        label={say(copy.TotpCode.make({}))}
        submit={say(waiting ? copy.Saving.make({}) : copy.Activate.make({}))}
        cancel={cancelLabel}
        onCancel={cancel}
        onSubmit={(code) => tell(Message.cases.TotpGiven.make({ code }))}
      />
    </>
  )
  const step = State.match(state, {
    Ready: () => {
      if (enabled) return enrolled()
      if (!hasPassword && !O.exists(features, ({ emailCode }) => O.contains(emailCode, true)))
        return <p>{say(copy.EmailUnavailable.make({}))}</p>
      const start = hasPassword ? Message.cases.ChoosePassword.make({}) : Message.cases.ChooseEmail.make({ email })
      return (
        <Button size="touch" onClick={() => tell(start)}>
          {say(copy.Start.make({}))}
        </Button>
      )
    },
    Password: ({ refused }) => (
      <AuthenticatorProof
        password
        {...(refused ? { problem: say(copy.PasswordRefused.make({})) } : {})}
        label={say(copy.Password.make({}))}
        submit={say(copy.SetUp.make({}))}
        cancel={cancelLabel}
        onCancel={cancel}
        onSubmit={(password) => tell(Message.cases.PasswordGiven.make({ password }))}
      />
    ),
    StartingWithPassword: () => <p role="status">{say(copy.Enabling.make({}))}</p>,
    Email: ({ email, sent, refused }) => (
      <>
        <p>{say(copy.EmailLine.make({}))}</p>
        <p className="wrap-anywhere">{Redacted.value(email)}</p>
        {refused ? (
          <p role="alert" className="text-sm text-destructive">
            {say(copy.EmailRefused.make({}))}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {sent ? null : (
            <Button size="touch" variant="outline" onClick={cancel}>
              {cancelLabel}
            </Button>
          )}
          <Button
            size="touch"
            variant={sent ? "outline" : "default"}
            onClick={() => tell(Message.cases.SendCode.make({}))}
          >
            {say(sent ? copy.ResendCode.make({}) : copy.SendCode.make({}))}
          </Button>
        </div>
        {sent ? (
          <AuthenticatorProof
            label={say(copy.EmailCode.make({}))}
            submit={say(copy.SetUp.make({}))}
            cancel={cancelLabel}
            onCancel={cancel}
            onSubmit={(code) => tell(Message.cases.EmailCodeGiven.make({ code }))}
          />
        ) : null}
      </>
    ),
    Sending: () => <p role="status">{say(copy.Sending.make({}))}</p>,
    StartingWithEmail: () => <p role="status">{say(copy.Enabling.make({}))}</p>,
    Scan: ({ totpURI, refused }) => scan({ totpURI, refused, waiting: false }),
    Verifying: ({ totpURI }) => scan({ totpURI, refused: false, waiting: true }),
    Codes: ({ backupCodes }) => (
      <RecoveryCodesSheet codes={backupCodes} onDone={() => tell(Message.cases.Done.make({}))} />
    ),
    Enabled: enrolled
  })
  const requiresChallenge =
    State.guards.Email(state) || State.guards.Sending(state) || State.guards.StartingWithEmail(state)
  return (
    <>
      {requiresChallenge ? <TurnstileChallenge features={features} /> : null}
      {step}
    </>
  )
}

function SettingsStatus({ features }: SettingsStatusProps) {
  const status = AuthenticatorStatusScope.use()
  const result = useAtomValue(status)
  const retry = useAtomRefresh(status)
  const pageEmail = useAtomValue(sessionView).email
  const say = useAtomValue(readerWording).say(authenticatorBook)
  const loadFailed = () => (
    <div className="grid justify-items-start gap-2">
      <p role="alert">{say(copy.LoadFailed.make({}))}</p>
      <Button size="touch" variant="outline" onClick={retry}>
        {say(copy.Retry.make({}))}
      </Button>
    </div>
  )
  return AsyncResult.match(result, {
    onInitial: () => <p role="status">{say(copy.Loading.make({}))}</p>,
    onFailure: loadFailed,
    onSuccess: ({ value }) =>
      O.exists(pageEmail, (email) => Redacted.value(email) === Redacted.value(value.email)) ? (
        <EnrollmentScope.Provider value={value.userId}>
          <Enrollment features={features} {...value} />
        </EnrollmentScope.Provider>
      ) : (
        loadFailed()
      )
  })
}

/**
 * The current account's authenticator and recovery settings, inline on the Security page.
 *
 * **Details**
 *
 * {@link RecoveryCodes} handles replacement codes and {@link RecoveryHistory} shows recovery activity.
 * Accounts without a password can enroll only if {@link SignInFeatures} enables email codes.
 * The email steps use {@link TurnstileChallenge} when a widget is configured.
 *
 * @category constructors
 */
export function AuthenticatorSettings({ features }: AuthenticatorSettingsProps) {
  const say = useAtomValue(readerWording).say(authenticatorBook)
  return (
    <section className="grid gap-3" aria-labelledby="security-authenticator">
      <div className="grid gap-1">
        <h2 id="security-authenticator" className="font-semibold">
          {say(copy.Title.make({}))}
        </h2>
        <p className="text-sm text-muted-foreground">{say(copy.Description.make({}))}</p>
      </div>
      <AuthenticatorStatusScope.Provider>
        <SettingsStatus features={features} />
      </AuthenticatorStatusScope.Provider>
      <RecoveryHistory />
    </section>
  )
}
