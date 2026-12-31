/**
 * The private file workspace, with the save result and the scope of local removal.
 *
 * @packageDocumentation
 */

import { useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { importAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { OfflineUpload } from "@inventory/catalog-web/Upload/OfflineUpload.screen"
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

import { Asks } from "./Asks.component.tsx"
import { Deadline } from "./Deadline.component.tsx"
import { LocalDraft } from "./LocalDraft.component.tsx"
import type { View } from "./Offline.runtime.ts"
import {
  chooseFile,
  focusArrived,
  forgetWorkspace,
  kept,
  linkToFocus,
  localRegistry,
  onlineLink,
  openWorkspace,
  ownerAccess,
  questionLeft,
  removedOnline,
  resumeSharing,
  sayOfFile,
  send,
  sending,
  sharing,
  sharingTold,
  sheetsAnswered
} from "./Offline.runtime.ts"
import { Question, questionHeading } from "./Recovery.rules.ts"
import { SharedChoices } from "./SharedChoices.component.tsx"
import { SharedOutcome } from "./SharedOutcome.component.tsx"
import {
  changesPaused,
  chooseNote,
  fileChoiceNote,
  importRemoved,
  keptWords,
  nextFileNote,
  noNewFilesNote
} from "./SharedWords.data.ts"
import { savedSentence, sharingSentence, staysOnline, staysPrivate } from "./SharedWords.rules.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

type Workspace = Extract<View, { readonly _tag: "Workspace" }>
/** What the page says of the save: the state, how the draft is shared, and whether only the last save could be opened. */
type Saving = Workspace & { readonly shared: O.Option<SharedDraft>; readonly noRoom: boolean }

/** What a device without room says. A change that waits for its retry is on screen too, so that is no last save. */
const noRoomNote = ({ retry }: Pick<Workspace, "retry">) =>
  `This device has no room to save. ${O.isSome(retry) ? "" : "This is your last save. "}Free some space, then retry.`

/** The words of a save that was refused for want of room. They name the way on themselves. */
const refusedForRoom = OfflineRefusal.explain(OfflineRefusal.make({ reason: "Save" }))

/** A message can outlive the room on the device, and does not hide that there is none. */
const messageNow = ({
  busy,
  noRoom,
  retry,
  said
}: Pick<Saving, "busy" | "noRoom" | "retry"> & { readonly said: string }) =>
  noRoom && !busy && said !== refusedForRoom ? `${said} ${noRoomNote({ retry })}` : said

function restingMessage({ access, asks, draft, shared }: Saving) {
  if (O.isSome(asks)) return null
  if (O.isSome(draft)) return savedSentence({ draft: draft.value, shared })
  return access.noNewFiles ? null : chooseNote
}

function saveMessage(input: Saving) {
  const { busy, draft, message, noRoom, retry } = input
  if (O.isSome(message)) return messageNow({ busy, noRoom, retry, said: message.value })
  if (busy) return O.isSome(draft) ? "Saving on this device…" : "Working on this device…"
  if (noRoom) return noRoomNote({ retry })
  return restingMessage(input)
}

/** The ways on after a save that did not happen. None while the page works. */
function SaveAgain({ noRoom, state }: { readonly noRoom: boolean; readonly state: Workspace }) {
  const { access, busy, retry } = state
  if (busy) return null
  if (O.isSome(retry))
    return (
      <>
        <Button size="sm" disabled={!access.editable} onClick={() => send(retry.value)}>
          Retry save
        </Button>
        <Button size="sm" variant="outline" onClick={() => openWorkspace("Local")}>
          Reopen last save
        </Button>
      </>
    )
  return noRoom ? (
    <Button size="sm" variant="outline" onClick={() => openWorkspace("Local")}>
      Retry
    </Button>
  ) : null
}

function SaveStatus({ state }: { readonly state: Workspace }) {
  const { asks, busy, draft } = state
  // The worker says so by itself too: a write of the feed or of the sender can be refused while nobody presses.
  const noRoom = useAtomValue(ownerAccess) === "Reading" && O.isSome(draft)
  const shared = useAtomValue(sharing)
  const unchanged = useAtomValue(kept)
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 pt-3 text-sm sm:px-9" role="status">
      {saveMessage({ ...state, noRoom, shared })}
      {O.isSome(asks) && !busy ? <span className="sr-only">{questionHeading(asks.value)}</span> : null}
      {O.isSome(unchanged) ? <span>{keptWords[unchanged.value]}</span> : null}
      <SaveAgain noRoom={noRoom} state={state} />
    </div>
  )
}

const stateOf = O.match({
  onNone: () => SharingState.cases.Private.make({}),
  onSome: (shared: SharedDraft) => shared.sharing.state
})

type Shared = Extract<SharingState, { readonly kind: "Shared" }>

/** The way to the online import a shared draft became. */
function SharedImport({ importId, another }: Pick<Shared, "importId"> & { readonly another: boolean }) {
  return (
    <>
      <a className="underline underline-offset-4" href={importAddress(importId, "review")}>
        Open the online Review
      </a>
      {another ? <span className="text-muted-foreground">{nextFileNote}</span> : null}
    </>
  )
}

/** The one way to end a pause. It names sharing only where resuming sends something. */
function Resume({ busy, sends }: Pick<Workspace, "busy"> & { readonly sends: boolean }) {
  return (
    <Button variant="outline" size="sm" disabled={busy} onClick={resumeSharing}>
      {sends ? "Resume sharing" : "Resume changes"}
    </Button>
  )
}

/** The words of a draft whose import is gone. Its choices have nowhere to go, so nothing here speaks of sharing. */
function ImportRemoved({ state: { access, busy } }: { readonly state: Workspace }) {
  return (
    <>
      <span>
        {importRemoved}
        {access.paused ? changesPaused : null}
      </span>
      {access.paused ? <Resume busy={busy} sends={false} /> : null}
    </>
  )
}

/** Before there is a draft a pause holds back the file choice, and the same press ends it. */
function ChoicePaused({ busy }: Pick<Workspace, "busy">) {
  return (
    <>
      <span>{changesPaused}</span>
      <Resume busy={busy} sends={false} />
    </>
  )
}

/** Where the draft is, who sees it, and the way to resume or to the online Review. */
function SharingStatus({ state }: { readonly state: Workspace }) {
  const { access, busy, draft } = state
  const now = stateOf(useAtomValue(sharing))
  const canSend = useAtomValue(sending)
  const opened = useAtomValue(ownerAccess)
  const told = useAtomValue(sharingTold)
  if (O.isNone(draft)) return access.paused ? <ChoicePaused busy={busy} /> : null
  return (
    <>
      <span>
        {sharingSentence({
          access: opened,
          noNewFiles: access.noNewFiles,
          paused: access.paused,
          sending: canSend,
          state: now,
          told
        })}
      </span>
      {access.paused ? <Resume busy={busy} sends={!staysPrivate({ state: now, told })} /> : null}
      {SharingState.guards.Shared(now) ? <SharedImport importId={now.importId} another={!access.noNewFiles} /> : null}
    </>
  )
}

/** Nothing of sharing is said of a draft the browser cleared: the question tells what is left of it, and where. */
function Standing({ state }: { readonly state: Workspace }) {
  const removed = useAtomValue(removedOnline)
  if (O.exists(state.asks, Question.$is("Lost"))) return null
  return removed ? <ImportRemoved state={state} /> : <SharingStatus state={state} />
}

/** The way to remove this organization's offline work, once the person has read what goes and what stays. */
function TurnOffAccess({ busy }: Pick<Workspace, "busy">) {
  const state = stateOf(useAtomValue(sharing))
  const removed = useAtomValue(removedOnline)
  return (
    <AlertDialog
      onOpenChange={(open, details) => {
        if (!open && details.returnValue === "confirm") forgetWorkspace()
      }}
    >
      <AlertDialogTrigger render={<Button variant="outline" size="sm" disabled={busy} />}>
        Turn off offline access
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove this organization’s offline work?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the local file and all unsent changes for this organization. Other organizations keep their
            work.{staysOnline({ state, removed })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose value="cancel">Keep my work</AlertDialogClose>
          <AlertDialogClose value="confirm">Remove offline work</AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// A link takes no focus by an attribute. The page holds its link here, and the link takes the focus once it is both on
// the page and wished for, whichever comes first.
const holdLink = (link: HTMLAnchorElement | null) => localRegistry.set(onlineLink, O.fromNullOr(link))
const focusLink = O.map((link: HTMLAnchorElement) => link.focus())

/** The site offers offline import no more, and this browser holds no file to finish. */
function NoNewFiles() {
  useAtomSubscribe(linkToFocus, focusLink, { immediate: true })
  return (
    <div className="flex max-w-xl flex-col items-start gap-3 px-4 py-6 text-sm sm:px-9">
      <p>{noNewFilesNote}</p>
      <a ref={holdLink} className="underline underline-offset-4" href="/" onFocus={focusArrived}>
        Import online
      </a>
    </div>
  )
}

/** The choice of a file until there is a draft, then the draft. */
function DraftOrUpload({ state }: { readonly state: Workspace }) {
  const { access, asks, draft, retry, busy } = state
  const hasLeft = useAtomValue(questionLeft)
  const answered = useAtomValue(sheetsAnswered)
  if (O.isSome(asks))
    return (
      <Asks
        asks={asks.value}
        answered={answered}
        busy={busy}
        editable={access.editable}
        noNewFiles={access.noNewFiles}
      />
    )
  if (access.noNewFiles && O.isNone(draft)) return <NoNewFiles />
  return O.isNone(draft) ? (
    <OfflineUpload
      choose={chooseFile}
      busy={busy}
      editable={access.editable}
      onProblem={sayOfFile}
      focused={hasLeft}
      onFocused={focusArrived}
      note={O.some(fileChoiceNote)}
    />
  ) : (
    <LocalDraft
      draft={draft.value}
      retry={retry}
      busy={busy || O.isSome(retry)}
      editable={access.editable}
      feed={access.feed}
    />
  )
}

/**
 * A checked membership with the last committed draft and any retryable change.
 *
 * @category models
 */
export interface WorkspacePageProps {
  readonly state: Workspace
}

/**
 * Keep save feedback visible while switching between the private import steps.
 *
 * @category constructors
 */
export function WorkspacePage({ state }: WorkspacePageProps) {
  const { access, draft, retry, busy } = state
  return (
    <main className="flex h-dvh min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/40 px-4 py-3 text-sm sm:px-9">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <strong>Offline import</strong>
          <Standing state={state} />
          {!access.editable ? <strong>Read only</strong> : null}
          <span className="text-muted-foreground">
            Access ends <Deadline at={access.deadline} />
          </span>
        </div>
        <TurnOffAccess busy={busy} />
      </header>
      <SaveStatus state={state} />
      <SharedOutcome editable={access.editable} noNewFiles={access.noNewFiles} />
      {O.isSome(draft) ? (
        <SharedChoices draft={draft.value} disabled={busy || O.isSome(retry) || !access.editable} />
      ) : null}
      {/* The parts above do not shrink. In a short window the draft keeps this height and the page scrolls to it. */}
      <div className="min-h-88 flex-1">
        <DraftOrUpload state={state} />
      </div>
    </main>
  )
}
