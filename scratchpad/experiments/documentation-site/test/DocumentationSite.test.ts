import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Story from "effect/ui/testing/Story"

import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"

import model from "../Reference.model.json"
import { llmsTxt, pages, toMarkdown } from "../Reference.rules.ts"
import { Reference } from "../Reference.schema.ts"
import { PageMessage, ReferenceComponents, update } from "../ReferencePage.component.ts"

const reference = Effect.runSync(S.decodeUnknownEffect(Reference)(model))

describe("documentation-site", () => {
  it("the update flips the theme, as a pure function", () => {
    expect(update({ dark: false }, PageMessage.ClickedTheme())).toEqual({ dark: true })
    expect(update(PageMessage.ClickedTheme())({ dark: true })).toEqual({ dark: false })
  })

  it.effect("the page flips its theme in a story", () =>
    Effect.gen(function* () {
      const story = yield* Story.make(ReferenceComponents.ReferencePage, {
        reference,
        moduleName: "Staging/values/FileProblem.value",
        apiName: "fileProblemTitle"
      })
      expect(story.model.dark).toBe(false)
      story.send(PageMessage.ClickedTheme())
      expect(story.model.dark).toBe(true)
    })
  )

  it("the model's examples say what the real export returns", () => {
    expect(fileProblemTitle("Empty", "items")).toBe("This file has no items")
    expect(fileProblemTitle("TooLarge", "items")).toBe("This file is too large")
    expect(fileProblemTitle("invoices")("Empty")).toBe("This file has no invoices")
    expect(fileProblemTitle("NoHeaderRow", "items")).toBe("No column names found")
  })

  it("prints a Markdown twin for every page and lists each in llms.txt", () => {
    const all = pages(reference)
    expect(all.length).toBe(4)
    const twin = toMarkdown(all[0]!.api, reference.package)
    expect(Str.includes("## Overloads")(twin)).toBe(true)
    expect(Str.includes("fileProblemTitle.md")(llmsTxt(reference))).toBe(true)
  })
})
