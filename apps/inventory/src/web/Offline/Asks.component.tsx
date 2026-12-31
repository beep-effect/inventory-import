/**
 * The two questions that come before a draft: which sheet of a workbook to read, and whether the person knows that the
 * browser cleared their work.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { importAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { sayRowsInSheet } from "@inventory/catalog-web/Upload/RowCount.rules"
import { Button } from "@inventory/ui/components/button"

import type { TakesFiles } from "./NextFile.rules.ts"
import { leaveQuestion, readSheet } from "./Offline.runtime.ts"
import type { LostDraft, SheetQuestion } from "./Recovery.rules.ts"
import { Question, questionHeading } from "./Recovery.rules.ts"

interface Pressable {
  readonly busy: boolean
}

/** Whether this member may answer the question, and whether this browser takes another file after it. */
interface Answerable extends Pressable, TakesFiles {
  readonly editable: boolean
}

type Sheet = SheetQuestion["sheets"][number]

const rowsOf = ({ rowCount }: Sheet) => sayRowsInSheet(rowCount)

function SheetLine(
  props: Pressable & { readonly sheet: Sheet; readonly isSuggested: boolean; readonly editable: boolean }
) {
  const { busy, editable, isSuggested, sheet } = props
  return (
    <li className="flex items-center justify-between gap-4 border-b py-2 last:border-b-0">
      <span className="min-w-0">
        <span className="font-medium break-words">{sheet.name}</span>
        <span className="text-muted-foreground">
          {sheet.visibility === "visible" ? null : " (hidden)"} · {rowsOf(sheet)}
          {isSuggested ? " · suggested" : null}
        </span>
      </span>
      <Button
        size="sm"
        variant={isSuggested ? "default" : "outline"}
        disabled={busy || !editable}
        aria-label={`Read sheet ${sheet.name}`}
        onClick={() => readSheet(sheet.name)}
      >
        Read this sheet
      </Button>
    </li>
  )
}

function WhichSheet({ asked, busy, editable, noNewFiles }: Answerable & { readonly asked: SheetQuestion }) {
  const { fileName, sheets, suggested } = asked
  return (
    <>
      <p className="text-sm">
        “{fileName}” has {sheets.length} sheets with rows. Only the one you choose is read.
      </p>
      <ul className="w-full border-y text-sm">
        {A.map(sheets, (sheet) => (
          <SheetLine
            key={sheet.position}
            sheet={sheet}
            isSuggested={O.contains(suggested, sheet.name)}
            busy={busy}
            editable={editable}
          />
        ))}
      </ul>
      <Button variant="outline" disabled={busy || !editable} onClick={leaveQuestion}>
        {noNewFiles ? "Remove this file" : "Choose another file"}
      </Button>
    </>
  )
}

/** What the server has of a cleared draft. */
const leftOnline = ({ importId, removed }: LostDraft) => {
  if (removed) return "The shared import was removed online, so the server has no copy of it either."
  return O.isSome(importId)
    ? "The online import had what was shared when this browser last heard of it. It may have been removed since. The server has no copy of a change that was not shared."
    : "The server has no copy of work that was not shared."
}

/** What starting again takes, for a draft of which the server has no import. */
const startAgain = ({ editable, noNewFiles }: Omit<Answerable, "busy">) => {
  if (!editable) return "Starting again needs the original file and edit access."
  return noNewFiles ? "You can import the original file online." : "Choose the original file to start again."
}

function Cleared({ busy, editable, lost, noNewFiles }: Answerable & { readonly lost: LostDraft }) {
  const { fileName, importId } = lost
  return (
    <>
      <p>
        The work on {O.isSome(fileName) ? `“${fileName.value}”` : "your last file"} is no longer on this device.{" "}
        {leftOnline(lost)}
      </p>
      {O.isSome(importId) ? (
        <a className="underline underline-offset-4" href={importAddress(importId.value, "review")}>
          Open the online Review
        </a>
      ) : (
        <p>{startAgain({ editable, noNewFiles })}</p>
      )}
      <Button disabled={busy} onClick={leaveQuestion}>
        I understand
      </Button>
    </>
  )
}

/**
 * The question on screen and whether this member may answer it now.
 *
 * @category models
 */
export interface AsksProps extends Answerable {
  readonly asks: Question
  /** How often a pressed sheet has ended in a question again. */
  readonly answered: number
}

// The control the person used before is gone, so the keyboard starts at the question. React calls this on arrival only,
// and the heading arrives anew where a press on a sheet asked again. A read of the page's own moves no focus.
const focusOnce = (heading: HTMLHeadingElement | null) => {
  if (P.isNotNull(heading)) heading.focus()
}

/**
 * Ask in the place of the draft. Nothing is read, forgotten or cleared before a press.
 *
 * @category constructors
 */
export function Asks({ answered, asks, ...page }: AsksProps) {
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-8 sm:px-9">
      <h1
        key={`${asks._tag} ${answered}`}
        ref={focusOnce}
        tabIndex={-1}
        className="text-xl font-semibold tracking-tight focus:outline-none"
      >
        {questionHeading(asks)}
      </h1>
      {Question.$match(asks, {
        Sheet: (asked) => <WhichSheet asked={asked} {...page} />,
        Lost: (lost) => <Cleared lost={lost} {...page} />
      })}
    </section>
  )
}
