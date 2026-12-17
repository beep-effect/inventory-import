/**
 * One Discord channel for the organization's import notices.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { Member } from "@inventory/kernel/Member"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { channelEditor, savedChannel } from "./TeamChannel.atoms.ts"

/**
 * Let the administrator save a pasted ID or stop notices by clearing the saved channel.
 *
 * @category constructors
 */
export function TeamChannel({ member }: { readonly member: Member }) {
  const read = useAtomValue(savedChannel)
  const retry = useAtomRefresh(savedChannel)
  const editor = channelEditor(Member.key(member))
  const [draft, edit] = useAtom(editor.draft)
  const [result, submit] = useAtom(editor.change)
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
  const saved = read.value.channelId
  const value = O.getOrElse(draft, () => O.getOrElse(saved, () => ""))
  const failure = AsyncResult.isFailure(result) && !result.waiting ? failureOf(result.cause) : O.none()
  return (
    <form
      aria-label="Team channel"
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!result.waiting) submit(O.some(value))
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Team channel</h2>
        <div className="flex gap-2">
          {O.isSome(saved) ? (
            <Button
              type="button"
              size="touch"
              variant="outline"
              disabled={result.waiting}
              onClick={() => submit(O.none())}
            >
              Clear
            </Button>
          ) : null}
          <Button type="submit" size="touch" disabled={result.waiting || O.contains(saved, value)}>
            Save
          </Button>
        </div>
      </div>
      <Field>
        <FieldLabel htmlFor="team-channel">Discord channel ID</FieldLabel>
        <Input
          id="team-channel"
          className="min-h-11 font-mono"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Not set"
          value={value}
          readOnly={result.waiting}
          onChange={(event) => edit(O.some(event.currentTarget.value))}
          aria-describedby="channel-help"
        />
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
        {result.waiting
          ? "Updating team channel…"
          : AsyncResult.isSuccess(result) && O.isNone(draft)
            ? O.isSome(result.value.channelId)
              ? "Team channel saved."
              : "Team channel cleared."
            : null}
      </p>
    </form>
  )
}
