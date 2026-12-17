/**
 * The reason for a proposal in plain words with its one line of evidence.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { cn } from "cn"

import { sourceAndConfidence } from "@inventory/ui/ProposalSource.rules"

import { whyShown } from "../Draft/DraftWords.rules.ts"
import type { Fix } from "../Region/values/Fix.value.ts"

/**
 * What `Reason` is given.
 *
 * @category models
 */
export type ReasonProps = {
  readonly fix: { readonly by: Fix["by"]; readonly confidence: Fix["confidence"]; readonly why: Fix["why"] }
  readonly brief?: boolean
  readonly className?: string
}

/**
 * The reason for a proposal in plain words with its one line of evidence, and who is behind it as the caller said.
 * `brief` keeps it to one line: who is behind it and the reason, without the evidence.
 *
 * @category constructors
 */
export function Reason(props: ReasonProps) {
  const why = whyShown(props.fix.why)
  return (
    // The whole reason on hover: in a heading of one line it is the part that is cut.
    <span className={cn("text-muted-foreground", props.className)}>
      <span className="font-medium text-foreground">
        {sourceAndConfidence({
          by: props.fix.by,
          confidence: props.fix.confidence
        })}
        {O.match(props.fix.why.scoreLabel, {
          onNone: () => null,
          onSome: (label) => <span className="font-normal text-muted-foreground">{` · ${label}`}</span>
        })}
        .
      </span>{" "}
      {why.basis}
      {props.brief === true ? null : O.match(why.detail, { onNone: () => null, onSome: (detail) => ` ${detail}` })}
    </span>
  )
}
