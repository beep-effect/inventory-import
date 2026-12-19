/**
 * One emailed-code step, for any {@link CodePurpose}: the address box, then the code in the kit's {@link OTPInput}
 * with the address said back, a count-down to the next send, and a way back to the address box with the address
 * kept.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/email-otp/email-otp.tsx

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type * as React from "react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@inventory/ui/components/otp-input"

import { codeStepOf } from "./CodeStep.atoms.ts"
import { CodeStepStatus, codeStepBook, codeStepStatusBook } from "./CodeStep.catalog.ts"
import { needsSecond, readAddressOf, readCodeOf } from "./CodeStep.rules.ts"
import * as CodeStepState from "./CodeStep.state.ts"
import { CodeStepProblem } from "./CodeStepProblem.component.tsx"
import { CodePurpose } from "./values/CodePurpose.value.ts"

const codeSlots = A.range(0, 5)

type CodeStepProps = {
  readonly purpose: CodePurpose
  /** The address the code goes to when the step knows it (the signed-in account's own): no address box is shown. */
  readonly address?: Redacted.Redacted<string>
  /** {@link readCodeOf} reads the new password or address as `second`.
   * {@link needsSecond} identifies which purposes require that value on submission. */
  readonly second?: React.ReactNode
  /** The step is the only action of its surface, so its send and submit button is the filled one. */
  readonly primary?: boolean
}

function CodeStepAddress({
  purpose,
  state,
  address,
  primary
}: {
  readonly purpose: CodePurpose
  readonly state: CodeStepState.State.Asking | CodeStepState.State.Sending
  readonly address: O.Option<Redacted.Redacted<string>>
  readonly primary: boolean
}) {
  const tell = useAtomSet(codeStepOf(purpose))
  const words = useAtomValue(readerWording)
  const say = words.say(codeStepBook)
  const waiting = CodeStepState.State.guards.Sending(state)
  const wait = CodeStepState.waitOf(state)
  const problem = CodeStepState.State.guards.Asking(state) ? state.problem : O.none()
  const typed = CodeStepState.State.guards.Asking(state) ? state.address : O.some(state.address)
  const id = `${purpose}-address`
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const read = O.orElse(address, () => readAddressOf(event.currentTarget))
        O.map(read, (to) => tell(CodeStepState.Message.cases.Send.make({ address: to })))
      }}
    >
      {O.isNone(address) ? (
        <Field>
          <FieldLabel htmlFor={id}>{say(`${purpose}Address`)}</FieldLabel>
          <Input
            id={id}
            name="email"
            type="email"
            autoComplete="email"
            className="min-h-11"
            readOnly={waiting}
            required
            defaultValue={O.match(typed, { onNone: () => "", onSome: Redacted.value })}
          />
        </Field>
      ) : null}
      <CodeStepProblem problem={problem} />
      <Button
        type="submit"
        variant={primary ? "default" : "outline"}
        size="touch"
        className="h-auto min-h-11 whitespace-normal"
        disabled={waiting || wait > 0}
      >
        {wait > 0
          ? words.say(CodeStepStatus.cases.ResendIn.make({ seconds: wait }), codeStepStatusBook)
          : say(`${purpose}Send`)}
      </Button>
    </form>
  )
}

function ResendCode({
  purpose,
  state
}: {
  readonly purpose: CodePurpose
  readonly state: CodeStepState.State.Entering | CodeStepState.State.Checking | CodeStepState.State.Sending
}) {
  const tell = useAtomSet(codeStepOf(purpose))
  const words = useAtomValue(readerWording)
  const say = words.say(codeStepBook)
  const wait = CodeStepState.waitOf(state)
  if (CodePurpose.is.NewAddress(purpose)) return null
  return (
    <Button
      type="button"
      variant="ghost"
      size="touch"
      className="h-auto min-h-11 whitespace-normal"
      disabled={!CodeStepState.State.guards.Entering(state) || wait > 0}
      onClick={() => tell(CodeStepState.Message.cases.Send.make({ address: state.address }))}
    >
      {wait > 0 ? words.say(CodeStepStatus.cases.ResendIn.make({ seconds: wait }), codeStepStatusBook) : say("Resend")}
    </Button>
  )
}

function CodeStepEntry({
  purpose,
  state,
  second,
  primary,
  fixed
}: {
  readonly purpose: CodePurpose
  readonly state: CodeStepState.State.Entering | CodeStepState.State.Checking | CodeStepState.State.Sending
  readonly second: React.ReactNode
  readonly primary: boolean
  readonly fixed: boolean
}) {
  const tell = useAtomSet(codeStepOf(purpose))
  const words = useAtomValue(readerWording)
  const say = words.say(codeStepBook)
  const waiting = !CodeStepState.State.guards.Entering(state)
  const problem = CodeStepState.State.guards.Entering(state) ? state.problem : O.none()
  const id = `${purpose}-code`
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const read = O.filter(readCodeOf(form), ({ second }) => O.isSome(second) || !needsSecond(purpose))
        if (O.isSome(read)) {
          form.reset()
          tell(CodeStepState.Message.cases.Submit.make(read.value))
        }
      }}
    >
      <p role="status" className="text-sm wrap-anywhere">
        {words.say(CodeStepStatus.cases[purpose].make({ address: Redacted.value(state.address) }), codeStepStatusBook)}
      </p>
      <Field>
        <FieldLabel htmlFor={id}>{say(`${purpose}Code`)}</FieldLabel>
        <OTPInput
          id={id}
          name="code"
          maxLength={6}
          pattern="digits"
          required
          readOnly={waiting}
          autoFocus
          aria-invalid={CodeStepState.State.guards.Entering(state) && state.codeWrong}
          aria-busy={waiting}
        >
          <OTPInputGroup>
            {A.map(codeSlots, (index) => (
              <OTPInputSlot key={index} index={index} className="h-11" />
            ))}
          </OTPInputGroup>
        </OTPInput>
      </Field>
      {second}
      <CodeStepProblem problem={problem} />
      <Button
        type="submit"
        variant={primary ? "default" : "outline"}
        size="touch"
        className="h-auto min-h-11 whitespace-normal"
        disabled={waiting}
      >
        {say(`${purpose}Submit`)}
      </Button>
      <ResendCode purpose={purpose} state={state} />
      {fixed ? null : (
        <Button
          type="button"
          variant="ghost"
          size="touch"
          className="h-auto min-h-11 whitespace-normal"
          disabled={waiting}
          onClick={() => tell(CodeStepState.Message.cases.Back.make({}))}
        >
          {say("UseAnotherAddress")}
        </Button>
      )}
    </form>
  )
}

/**
 * One emailed-code step driven by {@link codeStepOf} for the given {@link CodePurpose}: the address box, the code,
 * and the sentence once it is done.
 *
 * @category constructors
 */
export function CodeStep({ purpose, address, second, primary = false }: CodeStepProps) {
  const state = useAtomValue(codeStepOf(purpose))
  const words = useAtomValue(readerWording)
  const fixed = O.fromNullishOr(address)
  return CodeStepState.State.match(state, {
    Asking: (asking) => <CodeStepAddress purpose={purpose} state={asking} address={fixed} primary={primary} />,
    Sending: (sending) =>
      sending.again ? (
        <CodeStepEntry purpose={purpose} state={sending} second={second} primary={primary} fixed={O.isSome(fixed)} />
      ) : (
        <CodeStepAddress purpose={purpose} state={sending} address={fixed} primary={primary} />
      ),
    Entering: (entering) => (
      <CodeStepEntry purpose={purpose} state={entering} second={second} primary={primary} fixed={O.isSome(fixed)} />
    ),
    Checking: (checking) => (
      <CodeStepEntry purpose={purpose} state={checking} second={second} primary={primary} fixed={O.isSome(fixed)} />
    ),
    Done: () => (
      <p role="status" className="text-sm">
        {words.say(`${purpose}Done`, codeStepBook)}
      </p>
    )
  })
}
