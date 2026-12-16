/**
 * Compares the sample files the app offers at upload with the
 * catalog screens' own test fixtures. A package cannot import its fixtures from the app. They must be the
 * same files, name for name and character for character, or those tests prove something about a file nobody is
 * offered. Both folders are read by the build's own import of text (`?raw`), so no test reads the disk itself.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as R from "effect/Record"
import * as Str from "effect/String"

const served = import.meta.glob<string>("../../../public/samples/*", { query: "?raw", import: "default", eager: true })
const copies = import.meta.glob<string>("../../../../../packages/catalog/web/test/fixtures/samples/*", {
  query: "?raw",
  import: "default",
  eager: true
})

/** The files of a folder by their names, without the path they were found by. */
const byName = (files: R.ReadonlyRecord<string, string>): R.ReadonlyRecord<string, string> =>
  R.mapKeys(files, Str.replace(/^.*\//, ""))

describe("the sample files", () => {
  it("are the same in the app and in the catalog screens' fixtures", () => {
    const samples = byName(served)
    expect(R.isEmptyReadonlyRecord(samples), "Expected the app to serve at least one sample file").toBe(false)
    expect(byName(copies)).toEqual(samples)
  })
})
