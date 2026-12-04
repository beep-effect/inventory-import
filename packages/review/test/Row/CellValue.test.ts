import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { appliedMark, proposalMark } from "@inventory/review/Draft/values/CellMark.value"
import { FixGroup } from "@inventory/review/Draft/values/FixGroup.value"
import { GroupHeading } from "@inventory/review/Draft/values/GroupHeading.value"
import { GridBandGroup } from "@inventory/review/Grid/GridBand.component"
import type { RegionReader } from "@inventory/review/Region/RegionReader.atoms"
import { ReaderScope } from "@inventory/review/Region/RegionReader.atoms"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { Why } from "@inventory/review/Region/values/Why.value"
import { CellValue } from "@inventory/review/Row/CellValue.component"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { RegionControl, regionControls } from "../../src/Region/RegionControls.catalog.ts"

vi.mock("@inventory/review/Region/RegionLayout.atoms", () => ({
  get regionLayout() {
    return wideLayout
  }
}))

const wideLayout = Atom.make("Wide")

vi.mock("@inventory/ui/TextWidth.browser", () => ({ textWidth: (text: string) => text.length * 7.5 }))

const h = React.createElement
const formatters = Formatters.make(
  Reader.make({ tag: readerTags.preview, zone: DateTime.zoneMakeNamedUnsafe("Europe/Madrid") })
)
const reader = { formatters, words: wordsFor(formatters) }
const say = reader.words.say(regionControls)
const c = RegionControl.cases
const from = "maybe"
const to = "true"

const draw =
  (given: RegionReader) =>
  (children: React.ReactNode): string => {
    const registry = AtomRegistry.make()
    const body = h(ReaderScope.Context.Provider, { value: Atom.make(given) }, children)
    const markup = ReactDOMServer.renderToStaticMarkup(
      h(RegistryContext.Provider, { value: registry }, h(TooltipProvider, null, body))
    )
    registry.dispose()
    return markup
  }

describe("accessible change wording", () => {
  it.each(["Rule", "Model"] as const)("localizes proposed and accepted marks attributed to %s", (by) => {
    const fix = Fix.make({
      by: O.some(by),
      confidence: O.some("High"),
      kind: "boolean",
      column: "active",
      to,
      why: Why.make({ basis: "Evidence." })
    })
    const proposed = draw(reader)(h(CellValue, { value: from, mark: O.some(proposalMark(fix, from)) }))
    const accepted = draw(reader)(
      h(CellValue, { value: to, mark: O.some(appliedMark(fix, from, true)), accepted: true })
    )
    const source = say(by === "Rule" ? c.ReadByRule.make({}) : c.SuggestedByModel.make({}))
    expect(proposed).toContain(say(c.ProposedValue.make({})))
    expect(accepted).toContain(say(c.AcceptedValue.make({})))
    for (const markup of [proposed, accepted]) {
      expect(markup).toContain(`(${source})`)
      expect(markup).toContain(from)
      expect(markup).toContain(to)
    }
    const english = draw(English)(h(CellValue, { value: from, mark: O.some(proposalMark(fix, from)) }))
    expect(english).toContain(by === "Rule" ? "(read by a rule)" : "(suggested by the model)")
  })

  it("words a row's Why context without rewriting the cell or item name", () => {
    const name = "Brass Label Roll"
    const context = c.ValueForName.make({ value: to, name })
    const english = English.words.say(regionControls)(context)
    expect(english).toBe("true for Brass Label Roll")
    expect(say(context)).not.toBe(english)
    expect(say(context)).toContain(to)
    expect(say(context)).toContain(name)
  })

  it("words a desktop group's More answers when both actions cannot fit inline", () => {
    const formatters = Formatters.make(
      Reader.make({ tag: readerTags.spanish, zone: DateTime.zoneMakeNamedUnsafe("Europe/Madrid") })
    )
    const ignore = vi.fn()
    const group = FixGroup.fromFix(
      Fix.make({
        by: O.some("Rule"),
        confidence: O.some("Low"),
        kind: "boolean",
        column: "active",
        to,
        why: Why.make({ basis: "Evidence.", alternatives: ["false"] })
      }),
      { id: "active", heading: GroupHeading.cases.Value.make({}), variants: [], rowIds: ["a", "b"] }
    )
    const band = h(GridBandGroup, {
      group,
      applied: false,
      lead: false,
      span: 1,
      index: 0,
      excluded: HashSet.empty(),
      ticks: true,
      labels: HashMap.empty(),
      actions: {
        accept: ignore,
        choose: ignore,
        toggle: ignore,
        acceptRows: ignore,
        fold: ignore,
        leaveOut: ignore,
        revert: ignore
      },
      readOnly: false,
      indent: false,
      actionsWidth: 120,
      measure: ignore
    })
    const table = (heading: React.ReactNode) => h("table", null, h("tbody", null, heading))
    const oneTicked = React.cloneElement(band, { excluded: HashSet.make("b") })
    const spanishReader = { formatters, words: wordsFor(formatters) }
    const english = draw(English)
    const spanish = draw(spanishReader)
    const twoRows = spanish(table(band))
    expect(english(table(band))).toContain("More answers")
    expect(twoRows).toContain("Más respuestas")
    expect(twoRows).toContain("Usar true")
    expect(twoRows).toContain("Usar false")
    expect(twoRows).toContain('aria-label="Seleccione para las 2 filas marcadas"')
    expect(spanish(table(oneTicked))).toContain('aria-label="Seleccione para la fila marcada"')
    expect(english(table(band))).toContain('aria-label="Choose for the 2 ticked rows"')
    expect(english(table(oneTicked))).toContain('aria-label="Choose for the ticked row"')
  })

  it("words the phone's grouped decision action without losing its count", () => {
    const action = c.ReviewIndividually.make({ count: 2 })
    expect(English.words.say(regionControls)(action)).toBe("Review 2 one by one")
    expect(say(action)).not.toBe("Review 2 one by one")
    expect(say(action)).toContain("2")
  })
})
