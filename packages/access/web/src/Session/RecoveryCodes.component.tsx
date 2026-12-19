/**
 * Save the original recovery codes with {@link RecoveryCodesSheet} or confirm and save a replacement
 * set with {@link RecoveryCodes}.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/regenerate-backup-codes-dialog.tsx
// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/backup-codes.tsx

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { AuthenticatorCopy } from "./AuthenticatorCopy.component.tsx"
import { AuthenticatorProof } from "./AuthenticatorProof.component.tsx"
import { RecoveryCodesScope } from "./RecoveryCodes.atoms.ts"
import { RecoveryCodesCopy, recoveryCodesBook } from "./RecoveryCodes.catalog.ts"
import * as RecoveryCodesState from "./RecoveryCodes.state.ts"

const copy = RecoveryCodesCopy.cases
const { Message, State } = RecoveryCodesState

type RecoveryCodesSheetProps = {
  readonly codes: ReadonlyArray<Redacted.Redacted<string>>
  readonly replaced?: boolean
  readonly onDone: () => void
}
type RecoveryCodesProps = { readonly hasPassword: boolean; readonly userId: string }
type ReplaceCodesProps = Pick<RecoveryCodesProps, "hasPassword">

/**
 * Display newly issued codes until the person is done saving them. {@link AuthenticatorCopy} copies all
 * the codes at once. The replacement flow in {@link RecoveryCodes} sets `replaced` so the title identifies the new codes.
 *
 * @category constructors
 */
export function RecoveryCodesSheet({ codes, replaced, onDone }: RecoveryCodesSheetProps) {
  const say = useAtomValue(readerWording).say(recoveryCodesBook)
  const lines = A.map(codes, Redacted.value)
  return (
    <section className="grid gap-3">
      <h3 className="font-medium">
        {say(replaced === true ? copy.ReplacedTitle.make({}) : copy.OriginalTitle.make({}))}
      </h3>
      <p role="status">{say(copy.Save.make({}))}</p>
      <ul className="grid grid-cols-2 gap-1 font-mono select-all">
        {A.map(lines, (code, index) => (
          <li key={index}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-start gap-2">
        <AuthenticatorCopy secret={Redacted.make(A.join(lines, "\n"))} label={say(copy.Copy.make({}))} />
        <Button size="touch" onClick={onDone}>
          {say(copy.Done.make({}))}
        </Button>
      </div>
    </section>
  )
}

function ReplaceCodes({ hasPassword }: ReplaceCodesProps) {
  const [state, tell] = useAtom(RecoveryCodesScope.use())
  const say = useAtomValue(readerWording).say(recoveryCodesBook)
  const start = () => tell(Message.cases.Start.make({}))
  const cancel = () => tell(Message.cases.Cancel.make({}))
  const confirm = (password: O.Option<Redacted.Redacted<string>>) => tell(Message.cases.Confirm.make({ password }))
  const replace = say(copy.Replace.make({}))
  const cancelLabel = say(copy.Cancel.make({}))
  const warning = say(copy.Warning.make({}))
  return State.match(state, {
    Ready: () => (
      <Button size="touch" variant="outline" onClick={start}>
        {replace}
      </Button>
    ),
    Confirming: ({ refused }) => (
      <>
        <p>{warning}</p>
        {refused ? (
          <p role="alert" className="text-sm text-destructive">
            {say(copy.Refused.make({}))}
          </p>
        ) : null}
        {hasPassword ? (
          <AuthenticatorProof
            password
            cancel={cancelLabel}
            onCancel={cancel}
            label={say(copy.Password.make({}))}
            submit={replace}
            onSubmit={(password) => password.pipe(O.some, confirm)}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="touch" variant="outline" onClick={cancel}>
              {cancelLabel}
            </Button>
            <Button size="touch" onClick={() => confirm(O.none())}>
              {replace}
            </Button>
          </div>
        )}
      </>
    ),
    Replacing: () => <p role="status">{say(copy.Replacing.make({}))}</p>,
    Codes: ({ codes }) => <RecoveryCodesSheet codes={codes} replaced onDone={() => tell(Message.cases.Done.make({}))} />
  })
}

/**
 * Replace codes from the account's enrolled authenticator. {@link RecoveryCodesScope} tracks the request and
 * {@link RecoveryCodesSheet} displays the new codes.
 *
 * @category constructors
 */
export function RecoveryCodes({ hasPassword, userId }: RecoveryCodesProps) {
  const say = useAtomValue(readerWording).say(recoveryCodesBook)
  return (
    <section className="grid justify-items-start gap-3">
      <h3 className="font-medium">{say(copy.Title.make({}))}</h3>
      <RecoveryCodesScope.Provider value={userId}>
        <ReplaceCodes hasPassword={hasPassword} />
      </RecoveryCodesScope.Provider>
    </section>
  )
}
