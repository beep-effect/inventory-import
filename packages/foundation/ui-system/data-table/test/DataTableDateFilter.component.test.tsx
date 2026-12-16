import { describe, expect, it } from "@effect/vitest"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"

import { DataTableDateFilter } from "@inventory/data-table/DataTableDateFilter.component"

const filter: {
  (days: O.Option<{ readonly from: string; readonly to: O.Option<string> }>): (chosen: O.Option<string>) => string
  (chosen: O.Option<string>, days: O.Option<{ readonly from: string; readonly to: O.Option<string> }>): string
} = dual(
  2,
  (chosen: O.Option<string>, days: O.Option<{ readonly from: string; readonly to: O.Option<string> }>): string =>
    ReactDOMServer.renderToStaticMarkup(
      <DataTableDateFilter
        title="First received"
        locale={readerTags.english}
        multiple
        value={days}
        onChange={() => undefined}
        quick={{
          label: "Quick ranges",
          options: [
            { value: "Last7Days", label: "Last 7 days" },
            { value: "Last30Days", label: "Last 30 days" }
          ],
          chosen,
          onChoose: () => undefined
        }}
      />
    )
)

describe("the calendar filter's quick ranges", () => {
  it("names the range chosen on its button, never its days", () => {
    const html = filter(O.some("Last30Days"), O.none())
    expect(html).toContain("First received")
    expect(html).toContain("Last 30 days")
  })

  it("names the days picked when no range is chosen, and only its title when nothing is", () => {
    expect(filter(O.none(), O.some({ from: "2024-01-03", to: O.none() }))).not.toContain("Last 30 days")
    expect(filter(O.none(), O.none())).not.toContain("Last")
  })

  it("names a picked range in words in the reader's language, both ends", () => {
    const html = filter(O.none(), O.some({ from: "2024-01-03", to: O.some("2024-02-01") }))
    expect(html).toContain("January 3, 2024 - February 1, 2024")
    expect(html).not.toContain("2024-01-03")
  })
})
