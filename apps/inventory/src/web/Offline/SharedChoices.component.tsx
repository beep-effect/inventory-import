/**
 * Every choice of a shared draft with how it stands, and the two answers to one that is held against a colleague's.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import type { Draft } from "@inventory/catalog-local/Draft"
import { SharingCommand } from "@inventory/catalog-local/Draft"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Button } from "@inventory/ui/components/button"

import { share, sharing } from "./Offline.runtime.ts"
import type { ChoiceLine } from "./SharedWords.rules.ts"
import { choiceLines } from "./SharedWords.rules.ts"

/**
 * The draft whose choices are listed, and whether the person may answer a held one now.
 *
 * @category models
 */
export interface SharedChoicesProps {
  readonly draft: Draft
  readonly disabled: boolean
}

function Answers({
  id,
  line,
  disabled
}: {
  readonly id: string
  readonly line: ChoiceLine
  readonly disabled: boolean
}) {
  if (O.isNone(line.hold)) return null
  const answer = { id, choice: line.id, hold: line.hold.value }
  return (
    <span className="flex gap-2">
      {O.isSome(answer.hold.shown) ? (
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          aria-label={`Use mine for ${line.label}`}
          onClick={() => share(SharingCommand.cases.UseMine.make(answer))}
        >
          Use mine
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        disabled={disabled}
        aria-label={`Use theirs for ${line.label}`}
        onClick={() => share(SharingCommand.cases.UseTheirs.make(answer))}
      >
        Use theirs
      </Button>
    </span>
  )
}

/**
 * The list stays on screen after a choice is settled, so the person can see what became of each.
 *
 * @category constructors
 */
export function SharedChoices({ draft, disabled }: SharedChoicesProps) {
  const shared = useAtomValue(sharing)
  const lines = O.match(shared, { onNone: () => [], onSome: (record) => choiceLines({ draft, shared: record }) })
  if (A.isReadonlyArrayEmpty(lines)) return null
  return (
    <section aria-label="Your choices" className="max-h-48 shrink-0 overflow-y-auto border-b px-4 py-3 text-sm sm:px-9">
      <h2 className="font-medium">Your choices and the shared import</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {A.map(lines, (line) => (
          <li key={line.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusPill tone={line.tone}>{line.word}</StatusPill>
            <span className="tabular-nums">{line.label}</span>
            {O.isSome(line.reason) ? <span className="text-muted-foreground">{line.reason.value}</span> : null}
            <Answers id={draft.source.id} line={line} disabled={disabled} />
          </li>
        ))}
      </ul>
    </section>
  )
}
