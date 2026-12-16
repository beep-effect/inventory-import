/**
 * Subscribe to the one-time sample offer within an upload scope.
 *
 * @packageDocumentation
 */

import { useAtomSubscribe, useAtomValue } from "@effect/atom-react"

import { DemoSampleScope, demoSampleReady } from "./DemoSample.runtime.ts"

/**
 * Start the sample only while this member's upload screen is mounted.
 *
 * @category constructors
 */
export function DemoSample() {
  const receive = useAtomValue(DemoSampleScope.use())
  useAtomSubscribe(demoSampleReady, receive, { immediate: true })
  return null
}
