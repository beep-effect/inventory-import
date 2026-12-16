import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { LawsPageFinding, lawsPageOrder, listsOf, outOfOrder } from "../src/commands/Docs/LawsPage.check.ts"
import { inTree, printed } from "./support/tree.ts"

const page = (items: ReadonlyArray<string>) =>
  A.join(["# Laws", "", "**What fails the check.**", "", ...items, "", "**Also.**", "", "- **Zeta**: alone."], "\n")

describe("docs check, docs/laws.md in name order", () => {
  it("reads each list's items by their bold names, with the lines under them, and a paragraph ends a list", () => {
    const lists = listsOf(
      page(["- **`laws b`** reads b.", "  more of b.", "", "  - a nested item", "- **A union**: c.", "- no bold name"])
    )
    expect(
      A.map(
        lists,
        A.map((item) => item.name)
      )
    ).toEqual([["`laws b`", "A union", "no bold name"], ["Zeta"]])
  })

  it("holds names in order, in lower case and without backticks, and refuses one that sorts above the item before it", () => {
    expect(outOfOrder(listsOf(page(["- **Absence**: a.", "- **`atom-builds`**: b.", "- **Effect 4 only**."])))).toEqual(
      []
    )
    expect(outOfOrder(listsOf(page(["- **Shapes**: a.", "- **Idioms**: b.", "- **Type assertions**: c."])))).toEqual([
      LawsPageFinding.cases.OutOfOrder.make({ line: 6, name: "Idioms", before: "Shapes" })
    ])
  })

  it.effect(
    "says where the item goes, and holds a page in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const refused = yield* inTree(
        { "docs/laws.md": page(["- **Numbers**: a.", "- **Effect 4 only**: b."]) },
        Effect.map(lawsPageOrder(), render(LawsPageFinding.lawsPageSentence))
      )
      expect(refused.failed).toBe(true)
      expect(printed(refused)[0]).toContain(
        "docs/laws.md:6, 'Effect 4 only', comes after 'Numbers' but sorts before it"
      )
      const held = yield* inTree(
        { "docs/laws.md": page(["- **Effect 4 only**: b.", "- **Numbers**: a."]) },
        Effect.map(lawsPageOrder(), render(LawsPageFinding.lawsPageSentence))
      )
      expect(printed(held)).toEqual([
        "out: docs:check OK  the 3 items of docs/laws.md's 2 lists are each in the order of their names"
      ])
    })
  )
})
