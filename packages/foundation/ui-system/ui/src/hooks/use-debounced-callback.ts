/**
 * Debounced callbacks share one timer per mounted component.
 *
 * **Details**
 *
 * A pending call uses the callback from the render that scheduled it. Unmounting clears the timer.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import type * as Duration from "effect/Duration"
import { dual } from "effect/Function"

import * as React from "react"

import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"

/**
 * A call of the callback that waits for `delay` after the last call, with `cancel` to drop the one waiting.
 *
 * @category models
 */
export interface DebouncedCallback<T extends (...args: never[]) => unknown> {
  (...args: Parameters<T>): void
  readonly cancel: () => void
}

function useDebouncedCallbackOf<T extends (...args: never[]) => unknown>(
  callback: T,
  delay: Duration.Input
): DebouncedCallback<T> {
  const timer = useAtomValue(oneTimer(React.useId()))

  function debounced(...args: Parameters<T>) {
    timer.start(() => callback(...args), delay)
  }

  debounced.cancel = timer.cancel
  return debounced
}

/**
 * Wrap a callback so closely spaced calls share a delayed invocation.
 *
 * @category combinators
 */
export const useDebouncedCallback: {
  (delay: Duration.Input): <T extends (...args: never[]) => unknown>(callback: T) => DebouncedCallback<T>
  <T extends (...args: never[]) => unknown>(callback: T, delay: Duration.Input): DebouncedCallback<T>
} = dual(2, useDebouncedCallbackOf)
