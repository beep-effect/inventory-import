/**
 * The lines between the Result step's header and its table: whether Take back is ready, why an import our own write has
 * not finished cannot be taken back, the items changed since the import, an import or a take-back that the server
 * finished late, the items a take-back kept, what was not imported, and the import's history.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { ChangedList } from "./ChangedList.component.tsx"
import { importHistoryOf } from "./ResultStep.atoms.ts"
import type { HistoryEntry, HistoryLine, takeBackAvailability } from "./ResultStep.rules.ts"
import {
  eventLine,
  finishedLateSentence,
  historyLines,
  historyShown,
  importFinishedLateSentence,
  items,
  noLongerTakenBack,
  omittedSentence,
  undoesSentence,
  unfinishedSentence
} from "./ResultStep.rules.ts"

/**
 * The import and its result, and where its take-back stands when Take back is offered.
 *
 * @category models
 */
export type ResultNoticesProps = {
  readonly view: ImportView
  readonly result: ImportResult
  readonly offered: boolean
  readonly availability: ReturnType<typeof takeBackAvailability>
}

const waitingCase = {
  Writing: ReviewScreen.cases.TakeBackWriting,
  Unavailable: ReviewScreen.cases.TakeBackUnavailable
} as const

/**
 * Why Take back is not ready yet.
 *
 * @category models
 */
type TakeBackWaitProps = { readonly availability: Exclude<ResultNoticesProps["availability"], "Ready"> }

function TakeBackWait(props: TakeBackWaitProps) {
  const say = useAtomValue(readerWording).say(reviewScreen)
  const { availability } = props
  const said =
    availability === "Writing" || availability === "Unavailable"
      ? say(waitingCase[availability].make({}))
      : say(ReviewScreen.cases.TakeBackChecking.make({}))
  return (
    <p role="status" className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">
      {said}
    </p>
  )
}

/**
 * The import whose items are in and that our own write has not finished; nothing is drawn within the first hour.
 *
 * @category models
 */
type UnfinishedProps = Pick<ResultNoticesProps, "view" | "result">

function Unfinished(props: UnfinishedProps) {
  const registry = useAtomValue(registryOf)
  return O.match(unfinishedSentence({ view: props.view, result: props.result, now: apiNow(registry) }), {
    onNone: () => null,
    onSome: (sentence) => (
      <p role="status" className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">
        {sentence}
      </p>
    )
  })
}

/**
 * The import whose confirm, or whose take-back, the server finished late; nothing is drawn otherwise.
 *
 * @category models
 */
type FinishedLateProps = { readonly view: ImportView }

function FinishedLate(props: FinishedLateProps) {
  const sentence = O.orElse(finishedLateSentence(props.view), () => importFinishedLateSentence(props.view))
  return O.match(sentence, {
    onNone: () => null,
    onSome: (sentence) => (
      <div className="px-4 pb-3 sm:px-9">
        <Alert>
          <AlertTitle>{sentence}</AlertTitle>
        </Alert>
      </div>
    )
  })
}

/**
 * The import whose items changed after it; nothing is drawn when none did or it was taken back.
 *
 * @category models
 */
type ChangedSinceProps = { readonly view: ImportView }

function ChangedSince(props: ChangedSinceProps) {
  const { changed, changedCount } = props.view.takeBack
  const noLonger = noLongerTakenBack(props.view)
  if (changedCount === 0 || ImportStatus.is.TakenBack(props.view.status)) return null
  return (
    <div className="px-4 pb-3 sm:px-9">
      <Alert>
        <AlertTitle>
          {noLonger
            ? "This import can no longer be taken back"
            : `${changedCount === 1 ? "One item" : `${changedCount} items`} changed after this import`}
        </AlertTitle>
        <AlertDescription>
          <p>
            {noLonger
              ? "Every item it created or replaced has been changed since:"
              : `Taking it back ${undoesSentence(props.view)} and keeps ${changedCount === 1 ? "this one" : "these"}:`}
          </p>
          <ChangedList items={changed} count={changedCount} />
        </AlertDescription>
      </Alert>
    </div>
  )
}

/**
 * The taken-back import whose take-back kept changed items; nothing is drawn otherwise.
 *
 * @category models
 */
type KeptItemsProps = { readonly view: ImportView }

function KeptItems(props: KeptItemsProps) {
  const { kept, keptCount } = props.view.takeBack
  if (keptCount === 0 || !ImportStatus.is.TakenBack(props.view.status)) return null
  return (
    <div className="px-4 pb-3 sm:px-9">
      <Alert>
        <AlertTitle>
          Kept {items(keptCount)} that {keptCount === 1 ? "was" : "were"} changed after the import
        </AlertTitle>
        <AlertDescription>
          <ChangedList items={kept} count={keptCount} />
        </AlertDescription>
      </Alert>
    </div>
  )
}

/**
 * The lines of an import's history, oldest first; nothing is drawn for fewer than two.
 *
 * @category models
 */
type HistoryProps = { readonly lines: ReadonlyArray<HistoryLine> }

function History(props: HistoryProps) {
  if (!historyShown(props.lines)) return null
  return (
    <ol
      aria-label="History of this import"
      className="flex flex-wrap gap-x-4 gap-y-0.5 px-4 pb-2 text-sm text-muted-foreground sm:px-9"
    >
      {A.map(props.lines, (line, index) => (
        <li key={line.key} className="tabular-nums">
          {index === 0 ? "" : "Then: "}
          {line.text}
        </li>
      ))}
    </ol>
  )
}

/**
 * The import whose history is listed.
 *
 * @category models
 */
type HistoryOfProps = { readonly view: ImportView }

/** The history of an import on the model: the lines its history stream holds, followed while the step is open. Nothing is drawn until it has answered. */
function ModelHistory(props: HistoryOfProps) {
  const registry = useAtomValue(registryOf)
  const read = useAtomValue(importHistoryOf(props.view.id))
  const entries = AsyncResult.match(read, {
    onInitial: (): ReadonlyArray<HistoryEntry> => [],
    onFailure: (): ReadonlyArray<HistoryEntry> => [],
    onSuccess: (success): ReadonlyArray<HistoryEntry> => success.value
  })
  return <History lines={historyLines({ entries, now: apiNow(registry) })} />
}

/** The history of an import staged before the model, which holds no stream: read from what its confirms stored. */
function StoredHistory(props: HistoryOfProps) {
  const registry = useAtomValue(registryOf)
  const showEvent = eventLine(apiNow(registry))
  const lines = A.map(props.view.history, (event) => ({
    key: `${event.batchId}:${event._tag}`,
    text: showEvent(event)
  }))
  return <History lines={lines} />
}

/**
 * Everything the Result step says between its header and its table, each only when it has something to say.
 *
 * @category constructors
 */
export function ResultNotices(props: ResultNoticesProps) {
  const { view, availability } = props
  const omitted = omittedSentence({ view, result: props.result })
  return (
    <>
      {props.offered && availability !== "Ready" ? <TakeBackWait availability={availability} /> : null}
      <Unfinished view={view} result={props.result} />
      <FinishedLate view={view} />
      <ChangedSince view={view} />
      <KeptItems view={view} />
      {Str.isEmpty(omitted) ? null : <p className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">{omitted}</p>}
      {view.legacyReview ? <StoredHistory view={view} /> : <ModelHistory view={view} />}
    </>
  )
}
