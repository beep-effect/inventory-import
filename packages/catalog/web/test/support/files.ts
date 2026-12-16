/**
 * Files made in a test: the samples the app serves, as the browser holds them once chosen, and a CSV written in the
 * test. The samples are read byte for byte, so a test reads what a person would upload.
 *
 * @packageDocumentation
 */

// The upload fixtures match the samples served by the app byte for byte.
import { readBytes } from "./fixture.ts"

/** A sample file, as the browser would hold it after the person chose it. */
export const sample = (name: string): File =>
  new File([readBytes(new URL(`../fixtures/samples/${name}`, import.meta.url))], name)

/** A CSV made in the test, named items.csv. */
export const textFile = (text: string): File => new File([text], "items.csv")
