/**
 * The dimensions and vendor editors follow the reader’s chosen language.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { readerWording } from "@inventory/client/Reader.atoms"

import { dimensionsFormFor } from "./Dimensions.form.ts"
import { vendorsFormFor } from "./Vendors.form.ts"

/**
 * The dimensions form with validation messages in the reader’s language.
 *
 * @category constants
 */
export const readerDimensionsForm = Atom.map(readerWording, dimensionsFormFor)

/**
 * The vendors form with validation messages in the reader’s language.
 *
 * @category constants
 */
export const readerVendorsForm = Atom.map(readerWording, vendorsFormFor)
