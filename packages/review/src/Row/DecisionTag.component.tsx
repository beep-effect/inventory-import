/**
 * What happened to a row that no longer needs the person.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { UserCheckIcon, WandSparklesIcon } from "lucide-react"

import { StatusPill } from "@inventory/ui/StatusPill.component"

import { decidedWord, pickedChoice } from "../Draft/DraftWords.rules.ts"
import { Decided } from "../Draft/values/Decided.value.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { defaultReviewWords } from "../Region/ReviewWords.data.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"

/**
 * What `DecisionTag` is given.
 *
 * @category models
 */
export type DecisionTagProps = { readonly view: RowView; readonly words?: ReviewWords }

/**
 * What happened to a row that no longer needs the person. The person's own decisions carry a person and an outline;
 * what a rule did carries a wand and a grey fill; an untouched row says Ready.
 *
 * @category constructors
 */
export function DecisionTag(props: DecisionTagProps) {
  const { words = defaultReviewWords } = props
  const ready = <span className="text-muted-foreground">{words.ready}</span>
  return RowView.match(props.view, {
    Stored: () => (
      <StatusPill tone="Neutral" className="flex-none">
        {words.stored}
      </StatusPill>
    ),
    Out: () => (
      <StatusPill tone="Neutral" className="flex-none">
        {words.out}
      </StatusPill>
    ),
    Ready: (view) =>
      O.match(view.decided, {
        onNone: () => ready,
        onSome: (decided) =>
          Decided.is.Auto(decided) ? (
            <StatusPill tone="Neutral" icon={<WandSparklesIcon aria-hidden />} className="flex-none">
              {words.auto}
            </StatusPill>
          ) : (
            <StatusPill tone="Outline" icon={<UserCheckIcon aria-hidden />} className="flex-none">
              {/* A value picked from the row's choices was chosen, not edited. */}
              {Decided.is.Edited(decided) && O.isSome(pickedChoice(view)) ? words.chosen : decidedWord(words, decided)}
            </StatusPill>
          )
      }),
    // A row that still needs the person carries its problem's tag, not this one.
    Needs: () => ready,
    Cannot: () => ready
  })
}
