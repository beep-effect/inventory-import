/**
 * One emailed-code step, for any purpose: the address box, then the code in the kit's one-time-code input with the
 * address said back, a count-down to the next send, and a way back to the address box with the address kept.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@inventory/ui/components/otp-input"

import { codeStepWords, emailCodeWords } from "../Access/AuthWords.data.ts"
import { codeStepOf } from "./CodeStep.atoms.ts"
import { needsSecond, readAddressOf, readCodeOf } from "./CodeStep.rules.ts"
import * as CodeStepState from "./CodeStep.state.ts"
import { CodePurpose } from "./values/CodePurpose.value.ts"

const codeSlots = A.range(0, 5)

type CodeStepProps = {
  readonly purpose: CodePurpose
  /** The address the code goes to when the step knows it (the signed-in account's own): no address box is shown. */
  readonly address?: Redacted.Redacted<string>
  /** A box shown with the code: the new password, or the new address. Named `second`. */
  readonly second?: React.ReactNode
  /** The step is the only action of its surface, so its send and submit button is the filled one. */
  readonly primary?: boolean
}

function CodeStepProblem({ problem }: { readonly problem: O.Option<string> }) {
  return O.match(problem, {
    onNone: () => null,
    onSome: (sentence) => (
      <p role="alert" className="text-sm text-destructive">
        {sentence}
      </p>
    )
  })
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
  const words = codeStepWords[purpose]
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
          <FieldLabel htmlFor={id}>{words.addressLabel}</FieldLabel>
          <Input
            id={id}
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={O.match(typed, { onNone: () => "", onSome: Redacted.value })}
          />
        </Field>
      ) : null}
      <CodeStepProblem problem={problem} />
      <Button type="submit" variant={primary ? "default" : "outline"} disabled={waiting || wait > 0}>
        {wait > 0 ? `${emailCodeWords.sendIn}${wait}${emailCodeWords.seconds}` : words.send}
      </Button>
    </form>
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
  readonly state: CodeStepState.State.Entering | CodeStepState.State.Checking
  readonly second: React.ReactNode
  readonly primary: boolean
  readonly fixed: boolean
}) {
  const tell = useAtomSet(codeStepOf(purpose))
  const words = codeStepWords[purpose]
  const waiting = CodeStepState.State.guards.Checking(state)
  const wait = CodeStepState.waitOf(state)
  const problem = CodeStepState.State.guards.Entering(state) ? state.problem : O.none()
  const id = `${purpose}-code`
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const read = O.filter(readCodeOf(form), ({ second }) => O.isSome(second) || !needsSecond(purpose))
        O.map(read, ({ code, second }) => {
          form.reset()
          tell(CodeStepState.Message.cases.Submit.make({ code, second }))
        })
      }}
    >
      <p role="status" className="text-sm">
        {words.sentBefore}
        <span className="font-medium">{Redacted.value(state.address)}</span>
        {words.sentAfter}
      </p>
      <Field>
        <FieldLabel htmlFor={id}>{words.codeLabel}</FieldLabel>
        <OTPInput
          id={id}
          name="code"
          maxLength={6}
          autoFocus
          aria-invalid={CodeStepState.State.guards.Entering(state) && state.codeWrong}
          aria-busy={waiting}
        >
          <OTPInputGroup>
            {A.map(codeSlots, (index) => (
              <OTPInputSlot key={index} index={index} />
            ))}
          </OTPInputGroup>
        </OTPInput>
      </Field>
      {second}
      <CodeStepProblem problem={problem} />
      <Button type="submit" variant={primary ? "default" : "outline"} disabled={waiting}>
        {words.submit}
      </Button>
      {CodePurpose.is.NewAddress(purpose) ? null : (
        <Button
          type="button"
          variant="ghost"
          disabled={waiting || wait > 0}
          onClick={() => tell(CodeStepState.Message.cases.Send.make({ address: state.address }))}
        >
          {wait > 0 ? `${emailCodeWords.sendIn}${wait}${emailCodeWords.seconds}` : emailCodeWords.again}
        </Button>
      )}
      {fixed ? null : (
        <Button
          type="button"
          variant="ghost"
          disabled={waiting}
          onClick={() => tell(CodeStepState.Message.cases.Back.make({}))}
        >
          {emailCodeWords.otherAddress}
        </Button>
      )}
    </form>
  )
}

/**
 * One emailed-code step: the address box, the code, and the sentence once it is done.
 *
 * @category constructors
 */
export function CodeStep({ purpose, address, second, primary = false }: CodeStepProps) {
  const state = useAtomValue(codeStepOf(purpose))
  const fixed = O.fromNullishOr(address)
  return CodeStepState.State.match(state, {
    Asking: (asking) => <CodeStepAddress purpose={purpose} state={asking} address={fixed} primary={primary} />,
    Sending: (sending) => <CodeStepAddress purpose={purpose} state={sending} address={fixed} primary={primary} />,
    Entering: (entering) => (
      <CodeStepEntry purpose={purpose} state={entering} second={second} primary={primary} fixed={O.isSome(fixed)} />
    ),
    Checking: (checking) => (
      <CodeStepEntry purpose={purpose} state={checking} second={second} primary={primary} fixed={O.isSome(fixed)} />
    ),
    Done: () => (
      <p role="status" className="text-sm">
        {codeStepWords[purpose].done}
      </p>
    )
  })
}
