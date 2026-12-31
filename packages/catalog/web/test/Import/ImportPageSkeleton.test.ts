/**
 * What the page says while an import is read, which on a large file takes seconds: the file's name and its rows when
 * the tab knows them, in a line that is read out.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"

import { ImportPageSkeleton } from "@inventory/catalog-web/Import/ImportPageSkeleton.component"
import { readerLanguage } from "@inventory/client/Reader.atoms"

vi.hoisted(() => {
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})
afterAll(() => vi.unstubAllGlobals())

const listed = (rowCount: number) => O.some({ fileName: "stock.csv", rowCount })

it.each([
  [readerTags.english, listed(3500), "Reading the 3,500 rows of stock.csv"],
  [readerTags.english, listed(1), "Reading the 1 row of stock.csv"],
  [readerTags.english, O.none(), "Reading the import"],
  [readerTags.spanish, listed(3500), "Leyendo las 3500 filas de stock.csv"],
  [readerTags.spanish, O.none(), "Leyendo la importación"]
] as const)("says in %s what is being read", (tag, file, sentence) => {
  const registry = AtomRegistry.make()
  registry.set(readerLanguage, tag)
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      RegistryContext.Provider,
      { value: registry },
      React.createElement(ImportPageSkeleton, { step: "review", file })
    )
  )
  registry.dispose()
  expect(markup).toMatch(new RegExp(`<p role="status"[^>]*>[^<]*${sentence}`))
})
