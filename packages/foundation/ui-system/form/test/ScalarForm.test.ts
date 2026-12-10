/**
 * Loading a native submission reader on the server never resolves a DOM constructor.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

it("prepares a decoder during server import without an HTMLFormElement global", () => {
  expect(typeof globalThis.HTMLFormElement).toBe("undefined")
  expect(typeof readScalarForm(S.Struct({ name: S.String }))).toBe("function")
})
