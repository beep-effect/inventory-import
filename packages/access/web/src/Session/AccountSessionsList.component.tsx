/**
 * Inline list with a confirmation and outcome for each account settings row.
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"

import * as AccountSessionsListState from "./AccountSessionsList.state.ts"

interface Row {
  readonly id: string
}

interface AccountSessionsListProps<R> {
  readonly title: string
  readonly list: Atom.Writable<AccountSessionsListState.State<R>, AccountSessionsListState.Message<R>>
  readonly words: {
    readonly loading: string
    readonly empty: string
    readonly loadFailed: string
    readonly retry: string
    readonly remove: string
    readonly removing: string
    readonly cancel: string
    readonly removed: string
    readonly removeFailed: string
  }
  readonly describe: (row: R) => {
    readonly title: string
    readonly details: React.ReactNode
    readonly confirm: string
    readonly consequence: string
    /** What the confirmation does in place of removing the row. */
    readonly instead: O.Option<() => void>
  }
}

/** Draw rows from {@link AccountSessionsListState.State} and send each action as an
 * {@link AccountSessionsListState.Message}. Keep the page usable during fresh sign-in. @category constructors */
export function AccountSessionsList<R extends Row>(props: AccountSessionsListProps<R>) {
  return (
    <section className="grid gap-3">
      <h2 className="font-semibold">{props.title}</h2>
      <ListRows {...props} />
    </section>
  )
}

function ListRows<R extends Row>({ list, words, describe }: AccountSessionsListProps<R>) {
  const [state, send] = useAtom(list)
  const { State, Message, Notice } = AccountSessionsListState
  if (State.$is("Loading")(state)) return <p role="status">{words.loading}</p>
  if (State.$is("LoadFailed")(state))
    return (
      <div className="grid justify-items-start gap-2">
        <p role="alert">{words.loadFailed}</p>
        <Button size="touch" variant="outline" onClick={() => send(Message.Retry())}>
          {words.retry}
        </Button>
      </div>
    )

  const removing = State.$is("Removing")(state)
  const confirming = State.$is("Confirming")(state)
  const { rows: items } = state
  const rows = A.isReadonlyArrayEmpty(items) ? (
    <p className="text-sm text-muted-foreground">{words.empty}</p>
  ) : (
    <ul className="divide-y border-y">
      {A.map(items, (row) => {
        const { title, details, confirm, consequence, instead } = describe(row)
        const pending = removing && state.row.id === row.id
        return (
          <li
            key={row.id}
            className="flex flex-col items-start gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 break-words">
              <p className="font-medium">{title}</p>
              {details}
            </div>
            <AlertDialog
              open={confirming && state.row.id === row.id}
              onOpenChange={(open, { returnValue }) => {
                if (open) send(Message.Choose({ id: row.id }))
                else if (returnValue !== "confirm") send(Message.Cancel())
                else if (O.isNone(instead)) send(Message.Confirm())
                else {
                  send(Message.Cancel())
                  instead.value()
                }
              }}
            >
              <AlertDialogTrigger
                aria-label={confirm}
                render={<Button size="touch" variant="outline" className="shrink-0" disabled={removing} />}
              >
                {pending ? words.removing : words.remove}
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{confirm}</AlertDialogTitle>
                  <AlertDialogDescription render={<div />}>
                    <div className="grid gap-2">
                      <p>{consequence}</p>
                      {details}
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogClose size="touch" value="cancel">
                    {words.cancel}
                  </AlertDialogClose>
                  <AlertDialogClose size="touch" variant="destructive" value="confirm" data-agent-confirm={confirm}>
                    {words.remove}
                  </AlertDialogClose>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </li>
        )
      })}
    </ul>
  )

  return (
    <>
      {State.$is("Ready")(state)
        ? O.match(state.notice, {
            onNone: () => null,
            onSome: Notice.$match({
              Removed: () => <p role="status">{words.removed}</p>,
              RemoveFailed: () => <p role="alert">{words.removeFailed}</p>
            })
          })
        : null}
      {removing ? (
        <p role="status" className="sr-only">
          {words.removing}
        </p>
      ) : null}
      {rows}
    </>
  )
}
