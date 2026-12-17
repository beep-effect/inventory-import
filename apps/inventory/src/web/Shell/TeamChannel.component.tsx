/**
 * One Discord channel for the organization's import notices.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as Equal from "effect/Equal"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { Member } from "@inventory/kernel/Member"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { channelEditorOf, savedChannel } from "./TeamChannel.atoms.ts"

/** The signed-in administrator whose edits the form keeps. */
type TeamChannelProps = { readonly member: Member }

/**
 * Let the administrator save a pasted ID or stop notices by clearing the saved channel.
 *
 * @category constructors
 */
export function TeamChannel({ member }: TeamChannelProps) {
  const read = useAtomValue(savedChannel)
  const retry = useAtomRefresh(savedChannel)
  if (AsyncResult.isFailure(read)) {
    const failure = failureOf(read.cause)
    if (O.isSome(failure)) {
      const said = sayError(failure.value, { fields: {} })
      return (
        <ReadFailed
          title="The team channel could not be read"
          sentence={said.sentence}
          reference={said.reference}
          onRetry={retry}
        />
      )
    }
  }
  if (!AsyncResult.isSuccess(read)) return <p role="status">Loading team channel…</p>
  return <ChannelForm member={member} saved={read.value.channelId} />
}

/** What the last Save or Clear did: under way, or, once finished and nothing typed since, whether a channel is set. */
const doneLine = ({
  waiting,
  finished
}: {
  readonly waiting: boolean
  readonly finished: O.Option<boolean>
}): string | null =>
  waiting
    ? "Updating team channel…"
    : O.match(finished, {
        onNone: () => null,
        onSome: (set) => (set ? "Team channel saved." : "Team channel cleared.")
      })

/** Clear, once a channel is saved, then Save, the one filled button, while the typed id differs from the saved one. */
function ChannelButtons({
  saved,
  shown,
  waiting,
  clear
}: {
  readonly saved: O.Option<string>
  readonly shown: O.Option<string>
  readonly waiting: boolean
  readonly clear: () => void
}) {
  return (
    <div className="flex gap-2">
      {O.isSome(saved) ? (
        <Button type="button" size="touch" variant="outline" disabled={waiting} onClick={clear}>
          Clear
        </Button>
      ) : null}
      <Button type="submit" size="touch" disabled={waiting || Equal.equals(saved, shown)}>
        Save
      </Button>
    </div>
  )
}

/** The pasted channel ID, read-only while a Save or Clear is under way. */
function ChannelInput({
  value,
  waiting,
  edit
}: {
  readonly value: string
  readonly waiting: boolean
  readonly edit: (typed: O.Option<string>) => void
}) {
  return (
    <Input
      id="team-channel"
      className="min-h-11"
      inputMode="numeric"
      autoComplete="off"
      placeholder="Not set"
      value={value}
      readOnly={waiting}
      onChange={(event) => edit(O.some(event.currentTarget.value))}
      aria-describedby="channel-help"
    />
  )
}

function ChannelForm({ member, saved }: { readonly member: Member; readonly saved: O.Option<string> }) {
  const editor = channelEditorOf(Member.key(member))
  const [draft, edit] = useAtom(editor.draft)
  const [result, submit] = useAtom(editor.change)
  // The field shows the edit under way, else the saved channel.
  const shown = O.orElse(draft, () => saved)
  const failure = AsyncResult.isFailure(result) && !result.waiting ? failureOf(result.cause) : O.none()
  const finished =
    AsyncResult.isSuccess(result) && O.isNone(draft) ? O.some(O.isSome(result.value.channelId)) : O.none<boolean>()
  return (
    <form
      aria-label="Team channel"
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!result.waiting && O.isSome(shown)) submit(shown)
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Team channel</h2>
        <ChannelButtons saved={saved} shown={shown} waiting={result.waiting} clear={() => submit(O.none())} />
      </div>
      <Field>
        <FieldLabel htmlFor="team-channel">Discord channel ID</FieldLabel>
        {O.match(shown, {
          onNone: () => <ChannelInput value="" waiting={result.waiting} edit={edit} />,
          onSome: (typed) => <ChannelInput value={typed} waiting={result.waiting} edit={edit} />
        })}
        <p id="channel-help" className="text-sm text-muted-foreground">
          To receive import notices, use “Copy Channel ID” in Discord and paste the number here. The app’s bot must be
          in that server.
        </p>
      </Field>
      {O.isSome(failure) ? (
        <p role="alert" className="text-sm text-destructive">
          {sayError(failure.value, { fields: {} }).sentence}
        </p>
      ) : null}
      <p role="status" className="text-sm">
        {doneLine({ waiting: result.waiting, finished })}
      </p>
    </form>
  )
}
