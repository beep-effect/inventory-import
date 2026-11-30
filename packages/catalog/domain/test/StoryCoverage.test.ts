/**
 * Every command of the model is sent in a story and every refusal it can give is named by one (Benjamin, 2026-11-22:
 * "Yes, tests hold it, said plainly" and "Yes, one per command"). The model is the list: a command or a rejection
 * added to it with no story fails here, naming it. The one thing not to break: no list of names is written in this file.
 *
 * What it holds, and what it does not: that a name is written in a story file, not which story or which step. A
 * command counts once its `<Tag>.make(` is in a story file (`<Tag>.Command.make(` for a command in a file of its
 * own, read as a namespace), directly in `Story.when(` or in a helper a story sends
 * (`act`, `undo`, `group` and `confirm` build four of them). A rejection counts once a `Story.rejected(<Tag>` is
 * there, held once for the model, so a rejection one command already has a story for is not asked again of a twelfth
 * command that declares it: that needs the stories' steps as data. That a step ran and stated every event is the
 * story's own doing (`Review.story.test.ts`, its header).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Catalog } from "@inventory/catalog-domain/Catalog.model"

import expiryStories from "./ConfirmPlanExpiry.story.test.ts?raw"
import groupStories from "./Group.story.test.ts?raw"
import itemStories from "./Item.story.test.ts?raw"
import reviewStories from "./Review.story.test.ts?raw"

/** What a command of a model shows of itself to this check: its tag and the tags of the refusals it can give. */
type Told = { readonly tag: string; readonly rejects: ReadonlyArray<{ readonly tag: string }> }

/**
 * The commands no story sends and the rejections no story names, given a model's commands and its story files. A tag
 * counts only as a whole name: `Import.make(` is not found inside `StageImport.Command.make(`, nor `History` inside
 * `Story.rejected(HistoryEnds`. A tag is a class name, so it holds no character a pattern would read.
 */
interface Untold {
  readonly commands: ReadonlyArray<string>
  readonly rejections: ReadonlyArray<string>
}

const untold: {
  (stories: ReadonlyArray<string>): (commands: ReadonlyArray<Told>) => Untold
  (commands: ReadonlyArray<Told>, stories: ReadonlyArray<string>): Untold
} = dual(2, (commands: ReadonlyArray<Told>, stories: ReadonlyArray<string>): Untold => {
  const said = (pattern: RegExp) => A.some(stories, (story) => pattern.test(story))
  return {
    commands: A.filter(
      A.map(commands, (command) => command.tag),
      (tag) => !said(new RegExp(`(?<![\\w$])${tag}(?:\\.Command)?\\.make\\(`))
    ),
    rejections: A.filter(
      A.dedupe(A.flatMap(commands, (command) => A.map(command.rejects, (rejection) => rejection.tag))),
      (tag) => !said(new RegExp(`Story\\.rejected\\(${tag}(?![\\w$])`))
    )
  }
})

const stories = [reviewStories, groupStories, itemStories, expiryStories]

describe("every command and every refusal has a story", () => {
  it("the model's eighteen commands and all their rejections are in the story files", () => {
    expect(untold([...Catalog.commands], stories)).toEqual({ commands: [], rejections: [] })
  })

  it("names a rejection whose only story is taken out", () => {
    const without = A.map(stories, Str.replaceAll("Story.rejected(HistoryEnds", "Story.rejected(Elsewhere"))
    expect(untold([...Catalog.commands], without).rejections).toEqual(["HistoryEnds"])
  })

  it("names a command and a rejection added to the model with no story", () => {
    const added: ReadonlyArray<Told> = [
      ...Catalog.commands,
      { tag: "ArchiveImport", rejects: [{ tag: "NotOpen" }, { tag: "StillInUse" }] }
    ]
    expect(untold(added, stories)).toEqual({ commands: ["ArchiveImport"], rejections: ["StillInUse"] })
  })

  it("does not credit a name to a longer one that ends or starts with it", () => {
    const added: ReadonlyArray<Told> = [...Catalog.commands, { tag: "Import", rejects: [{ tag: "History" }] }]
    expect(untold(added, stories)).toEqual({ commands: ["Import"], rejections: ["History"] })
  })
})
/** The model's reads by kind, each named by the step a story asserts it with. A model may leave out its queries. */
const readSteps = (): ReadonlyArray<{ readonly step: string; readonly name: string }> => {
  const { views, streams, queries } = Catalog.definitions
  assertDefined(queries)
  return [
    ...A.map(views, (view) => ({ step: "view", name: view.viewName })),
    ...A.map(streams, (stream) => ({ step: "streamed", name: stream.streamName })),
    ...A.map(queries, (query) => ({ step: "query", name: query.queryName }))
  ]
}

/**
 * The reads no story asserts: a view with no `Story.view`, a stream with no `Story.streamed`, a query with no
 * `Story.query`.
 */
type ReadStep = ReturnType<typeof readSteps>[number]

const unread: {
  (stories: ReadonlyArray<string>): (reads: ReadonlyArray<ReadStep>) => ReadonlyArray<string>
  (reads: ReadonlyArray<ReadStep>, stories: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, (reads: ReadonlyArray<ReadStep>, stories: ReadonlyArray<string>) =>
  A.filterMap(reads, ({ step, name }) =>
    A.some(stories, (story) => new RegExp(`Story\\.${step}\\(${name}(?![\\w$])`).test(story))
      ? Result.failVoid
      : Result.succeed(`Story.${step}(${name}`)
  )
)

describe("every read of the model has a story step", () => {
  it("each view, stream and query of the model is asserted by its own step in a story file", () => {
    // The model declares at least one read of each kind, so none of the three steps is held vacuously.
    expect(A.dedupe(A.map(readSteps(), ({ step }) => step))).toEqual(["view", "streamed", "query"])
    expect(unread(readSteps(), stories)).toEqual([])
  })

  it("names a read whose only step is taken out, and a read added with none", () => {
    const without = A.map(stories, Str.replaceAll("Story.query(ImportReview", "Story.query(Elsewhere"))
    expect(unread(readSteps(), without)).toEqual(["Story.query(ImportReview"])
    const added = [...readSteps(), { step: "query", name: "Import" }]
    expect(unread(added, stories)).toEqual(["Story.query(Import"])
  })
})
