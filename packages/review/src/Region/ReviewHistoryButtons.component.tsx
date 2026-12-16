/**
 * Undo and redo controls for the review table and phone queue.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Redo2Icon, Undo2Icon } from "lucide-react"

import { platform } from "@beep/browser/Window"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ReviewText } from "../Draft/ReviewText.rules.ts"
import { Action } from "../Draft/values/Action.value.ts"
import { RegionControl } from "./RegionControls.catalog.ts"
import { useControls } from "./RegionReader.hook.ts"
import type { RegionTable } from "./RegionTable.runtime.ts"
import { ToolButton } from "./ToolButton.component.tsx"

/** The keys for undo and redo as the person's keyboard says them: Command on a Mac, Ctrl elsewhere. */
// An Apple platform names its keys with symbols. A schema of the platform's name, read with its guard.
const ApplePlatform = S.String.check(S.isPattern(/Mac|iPhone|iPad/)).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)
const onMac = O.exists(platform(), ApplePlatform.is)
const undoKeys = onMac ? "\u2318Z" : "Ctrl+Z"
const redoKeys = onMac ? "\u21e7\u2318Z" : "Ctrl+Shift+Z"

type HistoryStep = { readonly label: string; readonly notice: O.Option<RegionControl> }

type ReviewHistoryButtonsProps = {
  readonly narrow: boolean
  readonly run: RegionTable["run"]
  readonly undo: O.Option<HistoryStep>
  readonly redo: O.Option<HistoryStep>
}

/**
 * Show the next undo and redo steps with their localized notices and keyboard shortcuts.
 *
 * @category constructors
 */
export function ReviewHistoryButtons({ narrow, run, undo, redo }: ReviewHistoryButtonsProps) {
  const say = useControls()
  const c = RegionControl.cases
  const wordStep = (step: HistoryStep): string => O.match(step.notice, { onNone: () => step.label, onSome: say })
  const lastStep = O.map(undo, wordStep)
  const nextRedo = O.map(redo, wordStep)
  return (
    <>
      <ToolButton
        label={O.match(lastStep, {
          onNone: () => say(c.Undo.make({})),
          onSome: (step) => say(c.UndoStep.make({ step }))
        })}
        tip={O.match(lastStep, {
          onNone: () => say(c.CannotUndo.make({})),
          onSome: (step) => say(c.UndoShortcut.make({ step: ReviewText.word(step), keys: undoKeys }))
        })}
        narrow={narrow}
        disabled={O.isNone(lastStep)}
        onClick={() => run(Action.cases.Undo.make({}), O.none())}
      >
        <Undo2Icon aria-hidden />
      </ToolButton>
      <ToolButton
        label={O.match(nextRedo, {
          onNone: () => say(c.Redo.make({})),
          onSome: (step) => say(c.RedoStep.make({ step }))
        })}
        tip={O.match(nextRedo, {
          onNone: () => say(c.CannotRedo.make({})),
          onSome: (step) => say(c.RedoShortcut.make({ step: ReviewText.word(step), keys: redoKeys }))
        })}
        narrow={narrow}
        disabled={O.isNone(nextRedo)}
        onClick={() => run(Action.cases.Redo.make({}), O.none())}
      >
        <Redo2Icon aria-hidden />
      </ToolButton>
    </>
  )
}
