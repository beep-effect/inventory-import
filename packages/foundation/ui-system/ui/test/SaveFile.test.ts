import { it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { afterEach, expect, vi } from "vitest"

import { saveCsv } from "@inventory/ui/SaveFile.browser"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.effect(
  "hands the filename and CSV blob to the browser before revoking its URL",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:csv")
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
    const link = { href: "", download: "", click: vi.fn() }
    vi.stubGlobal("document", { createElement: () => link })
    const text = "Name,Reason\nBrass,Skipped\n"
    saveCsv("not-imported.csv", text)
    expect(link.href).toBe("blob:csv")
    expect(link.download).toBe("not-imported.csv")
    expect(link.click).toHaveBeenCalledBefore(revoke)
    expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:csv")
    expect(create).toHaveBeenCalledTimes(1)
    const blob = yield* S.decodeUnknownEffect(S.instanceOf(Blob))(create.mock.calls[0]?.[0])
    expect(blob.type).toBe("text/csv;charset=utf-8")
    const read = yield* Effect.promise(() => blob.text())
    expect(read).toBe(text)
  })
)

it("revokes the URL once even if the browser cannot set up the link", () => {
  const unavailable = new TypeError("Cannot create link")
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:csv")
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
  const createElement = vi.fn(() => Result.getOrThrow(Result.fail(unavailable)))
  vi.stubGlobal("document", { createElement })
  expect(() => saveCsv("not-imported.csv", "Name\n")).toThrow(unavailable)
  expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:csv")
})
