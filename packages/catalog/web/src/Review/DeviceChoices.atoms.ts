/**
 * Choices the person made offline on this device for an import they now review online.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

/**
 * How many offline choices of this device one import still lacks
 *
 * @category models
 */
export interface DeviceChoices {
  readonly importId: ImportId
  /** Choices that wait, are held, are refused or have an unknown outcome. Any of them holds Confirm back here. */
  readonly left: number
  /** Every choice or undo the import does not have, also the ones that came too late for it. */
  readonly omitted: number
  /** Whether sharing is on, so that the choices can still be sent. */
  readonly offered: boolean
}

/**
 * What the app read from this browser's offline workspace. None where no offline draft belongs to the import on screen.
 *
 * @category constants
 */
export const deviceChoices = Atom.make<O.Option<DeviceChoices>>(O.none()).pipe(Atom.keepAlive)

/**
 * How many choices of this device hold the import's Confirm back. Another device's press is not held back by them.
 *
 * @category constructors
 */
export const deviceWaitingOf = perKey((id: ImportId) =>
  Atom.map(deviceChoices, O.match({ onNone: () => 0, onSome: ({ importId, left }) => (importId === id ? left : 0) }))
)
