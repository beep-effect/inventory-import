/**
 * The lines between the Result step's header and its table: whether Take back is ready, the items changed since the
 * import, a take-back that was cut off and finished later, the items a take-back kept, what was not imported, and the
 * import's history.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { ChangedList } from "./ChangedList.component.tsx"
import type { takeBackAvailability } from "./ResultStep.rules.ts"
import {
  eventLine,
  finishedLateSentence,
  items,
  noLongerTakenBack,
  omittedSentence,
  undoesSentence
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
 * The taken-back import whose take-back was cut off and finished later; nothing is drawn otherwise.
 *
 * @category models
 */
type FinishedLateProps = { readonly view: ImportView }

function FinishedLate(props: FinishedLateProps) {
  return O.match(finishedLateSentence(props.view), {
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
 * The import whose confirms and take-backs are listed.
 *
 * @category models
 */
type HistoryProps = { readonly view: ImportView }

function History(props: HistoryProps) {
  const registry = useAtomValue(registryOf)
  const showEvent = eventLine(apiNow(registry))
  return (
    <ol
      aria-label="History of this import"
      className="flex flex-wrap gap-x-4 gap-y-0.5 px-4 pb-2 text-sm text-muted-foreground sm:px-9"
    >
      {A.map(props.view.history, (event, index) => (
        <li key={`${event.batchId}:${event._tag}`} className="tabular-nums">
          {index === 0 ? "" : "Then: "}
          {showEvent(event)}
        </li>
      ))}
    </ol>
  )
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
      <FinishedLate view={view} />
      <ChangedSince view={view} />
      <KeptItems view={view} />
      {Str.isEmpty(omitted) ? null : <p className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">{omitted}</p>}
      {view.history.length > 1 ? <History view={view} /> : null}
    </>
  )
}
