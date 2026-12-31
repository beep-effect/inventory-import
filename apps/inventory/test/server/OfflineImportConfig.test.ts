/**
 * How the site's Worker reads the setting that offers importing without a connection.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { OfflineImportSetting } from "../../src/server/OfflineImport.config.ts"

// Breaks when a missing or mistyped setting turns the offer on.
it("is on only where the setting says exactly so", () => {
  const read = A.filter(["on", "off", undefined, "", "ON", "true", " on", true], OfflineImportSetting.isOn)
  expect(read).toEqual(["on"])
})
