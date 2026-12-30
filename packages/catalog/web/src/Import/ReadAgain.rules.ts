/**
 * Which failed reads of an import are made again by themselves, and how the page says so. The one thing not to break:
 * the sentence promises another read only where one is made.
 *
 * @packageDocumentation
 */

import { isBrokenOff, isTransient } from "@inventory/client/SayError.rules"
import { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * Whether a read of an import that failed is made again by itself: the network, the server's own failure, and records
 * that could not be reached, which the server names itself and says to try again in a moment. Not so for a write: a
 * press is sent again only as its own rule says.
 *
 * @category predicates
 */
export const readAgainByItself = (error: unknown): boolean => isTransient(error) || StorageUnavailable.is(error)

/**
 * Whether the import page's own read of an import, its view, its rows or its review, is made again by itself: those of
 * `readAgainByItself`, and an answer the connection broke off, which another try can bring whole.
 *
 * @category predicates
 */
export const viewReadAgain = (error: unknown): boolean => readAgainByItself(error) || isBrokenOff(error)

/**
 * When an import that could not be read is read again by itself; empty for a failure that would only be met again.
 *
 * @category formatting
 */
export const readAgainSentence = (error: unknown): string =>
  viewReadAgain(error)
    ? " It is read again by itself every half minute, and at once when the connection comes back."
    : ""
