/**
 * The reader's and the file's locale are required services with no default: given, they yield the reader, their
 * formatters, their words and how a file is read; not given, a program that reads them still needs them, by type.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { expectTypeOf } from "vitest"

import { FileLocale } from "@beep/locale/FileLocale"
import { Reader } from "@beep/locale/Reader"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { Words } from "@beep/locale/Words"

const reader = Reader.make({ tag: "es-MX", zone: DateTime.zoneMakeNamedUnsafe("America/Mexico_City") })

layer(Layer.provideMerge(Words.layer, ReaderLocale.layer(reader)))("ReaderLocale and Words", (it) => {
  it.effect(
    "yield the reader's tag, their formatters and their words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ReaderLocale | Words> {
      const locale = yield* ReaderLocale
      const words = yield* Words
      expect([locale.reader.tag, locale.formatters.count(1234), words.tag]).toEqual(["es-MX", "1,234", "es-MX"])
    })
  )
})

layer(FileLocale.asToday)("FileLocale", (it) => {
  it.effect(
    "reads a file's cells as today",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileLocale> {
      const locale = yield* FileLocale
      expect(locale.reading).toBe("as-today")
    })
  )
})

describe("the locales have no default", () => {
  it("leave a program that reads the reader's locale needing it", () => {
    const unprovided = ReaderLocale.useSync((locale) => locale.reader.tag)
    expectTypeOf<Effect.Services<typeof unprovided>>().toEqualTypeOf<ReaderLocale>()
    expect(Effect.isEffect(unprovided)).toBe(true)
  })

  it("leave a program that reads the file's locale needing it", () => {
    const unprovided = FileLocale.useSync((locale) => locale.reading)
    expectTypeOf<Effect.Services<typeof unprovided>>().toEqualTypeOf<FileLocale>()
    expect(Effect.isEffect(unprovided)).toBe(true)
  })

  it("leave the words needing the reader's locale", () => {
    expectTypeOf<Layer.Services<typeof Words.layer>>().toEqualTypeOf<ReaderLocale>()
  })
})
