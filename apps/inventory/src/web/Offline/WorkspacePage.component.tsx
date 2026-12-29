/**
 * The private file workspace, with the save result and the scope of local removal.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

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

import { Deadline } from "./Deadline.component.tsx"
import { LocalDraft } from "./LocalDraft.component.tsx"
import type { View } from "./Offline.runtime.ts"
import { chooseFile, forgetWorkspace, openWorkspace, say, send } from "./Offline.runtime.ts"

type Workspace = Extract<View, { readonly _tag: "Workspace" }>
function saveMessage({ message, busy, draft }: Workspace) {
  if (O.isSome(message)) return message.value
  if (busy) return "Saving on this device…"
  if (O.isSome(draft)) return "Saved on this device · Pending actions " + draft.value.pending.length
  return "Choose a synthetic CSV. Use items_clean.csv or change only its sku heading to Bin X7."
}

function SaveStatus({ state }: { readonly state: Workspace }) {
  const { access, retry, busy } = state
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 pt-3 text-sm sm:px-9" role="status">
      {saveMessage(state)}
      {O.isSome(retry) && !busy ? (
        <>
          <Button size="sm" disabled={!access.editable} onClick={() => send(retry.value)}>
            Retry save
          </Button>
          <Button size="sm" variant="outline" onClick={() => openWorkspace("Local")}>
            Reopen last save
          </Button>
        </>
      ) : null}
    </div>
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
          <strong>Offline rehearsal</strong>
          <span>This device only · Never shared</span>
          {!access.editable ? <strong>Read only</strong> : null}
          <span className="text-muted-foreground">
            Access ends <Deadline at={access.deadline} />
          </span>
        </div>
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
                work.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose value="cancel">Keep my work</AlertDialogClose>
              <AlertDialogClose value="confirm">Remove offline work</AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </header>
      <SaveStatus state={state} />
      <div className="min-h-0 flex-1">
        {O.isNone(draft) ? (
          <OfflineUpload choose={chooseFile} busy={busy} editable={access.editable} onProblem={say} />
        ) : (
          <LocalDraft
            draft={draft.value}
            retry={retry}
            busy={busy || O.isSome(retry)}
            editable={access.editable}
            feed={access.feed}
          />
        )}
      </div>
    </main>
  )
}
