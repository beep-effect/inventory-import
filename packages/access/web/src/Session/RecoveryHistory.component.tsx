/**
 * Private authenticator recovery and its history in account settings.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { readerFormatters } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"

import {
  operatorReview,
  recoveryHistory,
  recoveryVerified,
  reviewAddress,
  reviewedRecoveryOf
} from "./Authenticator.atoms.ts"

type ReviewAccount = Atom.Success<typeof operatorReview>
type Attempt = { readonly failed: boolean; readonly waiting: boolean }

function ConfirmRecovery({
  actions,
  factorId,
  name
}: {
  readonly factorId: string
  readonly actions: ReturnType<typeof reviewedRecoveryOf>
  readonly name: string
}) {
  const [verified, setVerified] = useAtom(recoveryVerified)
  const [result, reset] = useAtom(actions.reset)
  const confirm = (attempt: Attempt) => (
    <div className="grid gap-2">
      <p>Resetting signs {name} out on every browser and clears their trusted browsers.</p>
      <div className="flex items-start gap-2">
        <Checkbox
          id="verified-recovery-member"
          checked={verified}
          onCheckedChange={(next) => setVerified(next === true)}
        />
        <Label htmlFor="verified-recovery-member">
          I verified this member’s identity and confirmed they lost their authenticator and recovery codes.
        </Label>
      </div>
      <Button
        variant="destructive"
        disabled={!verified || attempt.waiting}
        onClick={() => reset({ factorId, identityVerified: verified })}
      >
        Reset authenticator for {name}
      </Button>
      {attempt.failed ? (
        <p role="alert">Could not confirm the reset. Check the account activity, then review the account again.</p>
      ) : null}
    </div>
  )
  return AsyncResult.match(result, {
    onInitial: (initial) => confirm({ failed: false, waiting: initial.waiting }),
    onFailure: (failure) => confirm({ failed: true, waiting: failure.waiting }),
    onSuccess: () => <p role="status">{name}’s authenticator was reset.</p>
  })
}

function ReviewedAccount({ account, back }: { readonly account: ReviewAccount; readonly back: () => void }) {
  const actions = reviewedRecoveryOf(account.id)
  return (
    <section className="grid gap-3" aria-label="Reviewed account">
      <h4>{account.name}</h4>
      <p>{Redacted.value(account.email)}</p>
      <AccountHistory history={actions.activity} own={false} />
      {O.match(account.factorId, {
        onSome: (factorId) => <ConfirmRecovery actions={actions} name={account.name} factorId={factorId} />,
        onNone: () => <p>This account has no enrolled authenticator.</p>
      })}
      <Button variant="outline" onClick={back}>
        Choose another account
      </Button>
    </section>
  )
}

function OperatorRecovery() {
  const [result, find] = useAtom(operatorReview)
  const [email, setEmail] = useAtom(reviewAddress)
  const lookup = (attempt: Attempt) => (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        find(Redacted.make(email))
      }}
    >
      <h3 className="font-medium">Review another member’s authenticator</h3>
      <Field>
        <FieldLabel htmlFor="recovery-member-email">Member’s account email</FieldLabel>
        <Input
          id="recovery-member-email"
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={attempt.waiting}>
        Review account
      </Button>
      {attempt.failed ? <p role="alert">Could not open another member’s account at this address.</p> : null}
    </form>
  )
  return AsyncResult.match(result, {
    onInitial: (initial) => lookup({ failed: false, waiting: initial.waiting }),
    onFailure: (failure) => lookup({ failed: true, waiting: failure.waiting }),
    onSuccess: (success) => (
      <ReviewedAccount key={success.value.id} account={success.value} back={() => find(Atom.Reset)} />
    )
  })
}

function AccountHistory({ history, own }: { readonly history: typeof recoveryHistory; readonly own: boolean }) {
  const result = useAtomValue(history)
  const retry = useAtomRefresh(history)
  const format = useAtomValue(readerFormatters)
  return AsyncResult.match(result, {
    onInitial: () => <p role="status">Loading account activity…</p>,
    onFailure: () => (
      <p role="alert">
        Could not read account activity.{" "}
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </p>
    ),
    onSuccess: (success) => (
      <>
        <section aria-label="Account activity" className="grid gap-2">
          <h3 className="font-medium">Account activity</h3>
          {A.isReadonlyArrayEmpty(success.value.entries) ? (
            <p>No authenticator resets recorded.</p>
          ) : (
            <ul className="grid max-h-48 gap-2 overflow-y-auto">
              {A.map(success.value.entries, (entry) => {
                const time = DateTime.formatIso(entry.createdAt)
                return (
                  <li key={entry.actorId + time}>
                    {entry.actorName} reset the authenticator.{" "}
                    <time dateTime={time}>{format.moment(entry.createdAt)}</time>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        {own && success.value.canReview ? <OperatorRecovery /> : null}
      </>
    )
  })
}

/**
 * Show the member's recovery activity, with review controls for a currently named operator.
 *
 * @category constructors
 */
export function RecoveryHistory() {
  return <AccountHistory history={recoveryHistory} own={true} />
}
