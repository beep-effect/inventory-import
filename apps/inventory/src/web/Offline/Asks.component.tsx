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

import { leaveQuestion, readSheet } from "./Offline.runtime.ts"
import type { LostDraft, SheetQuestion } from "./Recovery.rules.ts"
import { Question, questionHeading } from "./Recovery.rules.ts"

interface Pressable {
  readonly busy: boolean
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

function WhichSheet({
  asked,
  busy,
  editable
}: Pressable & { readonly asked: SheetQuestion; readonly editable: boolean }) {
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
        Choose another file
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

function Cleared({ busy, editable, lost }: Pressable & { readonly lost: LostDraft; readonly editable: boolean }) {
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
        <p>
          {editable
            ? "Choose the original file to start again."
            : "Starting again needs the original file and edit access."}
        </p>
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
export interface AsksProps extends Pressable {
  readonly asks: Question
  readonly editable: boolean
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
export function Asks({ answered, asks, busy, editable }: AsksProps) {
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
        Sheet: (asked) => <WhichSheet asked={asked} busy={busy} editable={editable} />,
        Lost: (lost) => <Cleared lost={lost} busy={busy} editable={editable} />
      })}
    </section>
  )
}
