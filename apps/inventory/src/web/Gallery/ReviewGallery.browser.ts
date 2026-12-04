/**
 * The case in a bookmarked review gallery address.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"
import * as S from "effect/Schema"

import { GallerySelection } from "./values/GallerySelection.value.ts"
import { GalleryState } from "./values/GalleryState.value.ts"

/**
 * Read the gallery case named by the URL, with the starting case for unknown names.
 *
 * @category getters
 */
export const readState = (): GalleryState =>
  GallerySelection.make(
    R.getSomes({
      state: S.decodeUnknownOption(GalleryState)(new URLSearchParams(window.location.search).get("state"))
    })
  ).state

/**
 * Write the case chosen in the gallery menu without adding a history entry.
 *
 * @category programs
 */
export const replaceState = (next: GalleryState): void => window.history.replaceState(null, "", `?state=${next}`)
