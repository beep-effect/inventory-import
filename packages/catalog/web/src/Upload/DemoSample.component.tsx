/**
 * Subscribe to the one-time sample offer within an upload scope.
 *
 * @packageDocumentation
 */

import { useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { UploadOffer } from "./DemoSample.runtime.ts"
import { DemoSampleScope, demoSampleReady } from "./DemoSample.runtime.ts"

type DemoSampleProps = {
  readonly scope: O.Option<UploadOffer["scope"]>
  readonly canImport: boolean
  readonly viewOnly: boolean
  readonly progress: UploadOffer["progress"]
  readonly start: UploadOffer["start"]
}

/**
 * Start the sample only while this member's upload screen is mounted.
 *
 * @category constructors
 */
export function DemoSample({ canImport, viewOnly, scope, progress, start }: DemoSampleProps) {
  if (!canImport || viewOnly) return null
  return O.match(scope, {
    onNone: () => null,
    onSome: (member) => (
      <DemoSampleScope.Provider key={progressKey(member)} value={{ scope: member, progress, start }}>
        <ReceiveSample />
      </DemoSampleScope.Provider>
    )
  })
}

function ReceiveSample() {
  const receive = useAtomValue(DemoSampleScope.use())
  useAtomSubscribe(demoSampleReady, receive, { immediate: true })
  return null
}
