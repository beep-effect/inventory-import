/**
 * The signing page's proposal as read: loading, failed with Try again, no longer waiting, or the claim to sign. The
 * one thing a reader must not break: a failed read says why and offers Try again, never an empty page.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { Empty, EmptyHeader, EmptyTitle } from "@inventory/ui/components/empty"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { PendingClaim } from "./PendingClaim.component.tsx"
import { signingWords } from "./Signing.data.ts"
import { signingFailureSaid } from "./Signing.rules.ts"

/** Shows the words for loading, and placeholders where the claim will be. */
function SigningBodySkeleton() {
  return (
    <div className="flex flex-col gap-3" role="status">
      <p className="text-sm text-muted-foreground">{signingWords.loading}</p>
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  )
}

/** Says the proposal is no longer waiting for a ruling. */
function NoLongerPending() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{signingWords.notPending}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}

/**
 * What `SigningBody` takes: the read's failure, its answer, the pending claim in it, and what Try again does.
 *
 * @category models
 */
type SigningBodyProps = {
  readonly failed: O.Option<unknown>
  readonly answer: O.Option<PendingProposalAnswer>
  readonly pending: O.Option<PendingProposalAnswer.Pending>
  readonly onRetry: () => void
}

/**
 * Shows the proposal as read: loading, failed, no longer waiting, or the claim to sign.
 *
 * @category constructors
 */
export function SigningBody(props: SigningBodyProps) {
  if (O.isSome(props.failed)) {
    const words = signingFailureSaid(props.failed.value)
    return (
      <ReadFailed
        title={signingWords.readFailed}
        sentence={words.sentence}
        reference={words.reference}
        onRetry={props.onRetry}
      />
    )
  }
  if (O.isNone(props.answer)) return <SigningBodySkeleton />
  return O.match(props.pending, {
    onNone: () => <NoLongerPending />,
    onSome: (one) => <PendingClaim pending={one} />
  })
}
