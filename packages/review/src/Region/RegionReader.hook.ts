/**
 * Read the message controls of the nearest review region, including its open menus and dialogs.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { regionControls } from "./RegionControls.catalog.ts"
import { ReaderScope } from "./RegionReader.atoms.ts"

/**
 * Read the control messages of the current review region.
 *
 * @category getters
 */
export const useControls = () => useRegionReader().words.say(regionControls)

/**
 * Read the current review region's reader.
 *
 * @category getters
 */
export const useRegionReader = () => useAtomValue(ReaderScope.use())
