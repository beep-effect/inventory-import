/**
 * Every command of the model is sent in a story and every refusal it can give is named by one. The model is the list: a
 * command or a rejection added to it with no story fails here, naming it. The one thing not to break: no list of names
 * is written in this file.
 *
 * What it holds, and what it does not: that a name is written in a story file, not which story or which step. A
 * command counts once its `<Tag>.make(` is in a story file (`<Tag>.Command.make(` for a command in a file of its
 * own, read as a namespace), directly in `Story.when(` or in a helper a story sends
 * (`act`, `undo`, `group` and `confirm` build four of them). A rejection counts once a `Story.rejected(<Tag>` is
 * there, held once for the model, so a rejection one command already has a story for is not asked again of a twelfth
 * command that declares it: that needs the stories' steps as data. That a step ran and stated every event is the
 * story's own doing (`Review.story.test.ts`, its header).
 *
 * The model's processes are held the same way. Each policy needs its own place in a story model and a story that
 * makes each of its triggering events in a file that declares the policy. The story itself must commit the event
 * and check what the policy records. Seeding history with `Story.given` starts no policy. A saga counts
 * once a story file has it at a step or a stub: `Story.saga(`, `Story.start(` or `Story.signal(` with it, or a
 * `Layer.<constructor>(` that stubs its client; an import of it, a type or a comment that names it is not counted. Both
 * lists are read from the model (`Catalog.definitions.policies`, and its sagas from the static the model class holds),
 * so a policy or a saga added with no story fails here, naming it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Catalog } from "@inventory/catalog-domain/Catalog.model"

import expiryStories from "./ConfirmPlanExpiry.story.test.ts?raw"
import deadlineRetries from "./DeadlineRetries.story.test.ts?raw"
import groupStories from "./Group.story.test.ts?raw"
import itemStories from "./Item.story.test.ts?raw"
import confirmMailStories from "./MailOnConfirm.story.test.ts?raw"
import retryStories from "./PolicyRetries.story.test.ts?raw"
import reviewStories from "./Review.story.test.ts?raw"
import deadlineStories from "./SuggestionDeadline.story.test.ts?raw"
import channelStories from "./TellTheChannel.story.test.ts?raw"
import uploadStories from "./Upload.story.test.ts?raw"
import { stubNames } from "./catalogStubs.ts"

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

const stories = [reviewStories, groupStories, itemStories, expiryStories, uploadStories, confirmMailStories]

describe("every command and every refusal has a story", () => {
  it("the model's twenty-five commands and all their rejections are in the story files", () => {
    expect(untold([...Catalog.commands], stories)).toEqual({ commands: [], rejections: [] })
  })

  it("names a rejection whose only story is taken out", () => {
    const without = A.map(stories, Str.replaceAll("Story.rejected(HistoryEnds", "Story.rejected(Elsewhere"))
    expect(untold([...Catalog.commands], without).rejections).toEqual(["HistoryEnds"])
  })

  it.each(["DecidedSince", "PutBackSince", "NoLongerThere", "UndoneSince"])(
    "names the missing refusal when every story of %s is removed",
    (tag) => {
      const without = A.map(stories, Str.replaceAll(`Story.rejected(${tag}.make(`, "Story.rejected(Elsewhere("))
      expect(untold([...Catalog.commands], without).rejections).toEqual([tag])
    }
  )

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
    const without = A.map(stories, Str.replaceAll("Story.query(ImportReview,", "Story.query(Elsewhere,"))
    expect(unread(readSteps(), without)).toEqual(["Story.query(ImportReview"])
    const added = [...readSteps(), { step: "query", name: "Import" }]
    expect(unread(added, stories)).toEqual(["Story.query(Import"])
  })
})

/** What a policy of the model shows this check: its name and the tags of the events that start it. */
interface Started {
  readonly name: string
  readonly on: ReadonlyArray<string>
}

/** The model's processes as this check reads them: its policies, each with what starts it, and its sagas by name. */
interface Processes {
  readonly policies: ReadonlyArray<Started>
  readonly sagas: ReadonlyArray<string>
}

/**
 * The names of a model's sagas. The model class holds them in a static `sagas` that its declared type leaves out, and
 * the library's own search reads them by their shape: so does this. A model with none, or a list it cannot read, gives
 * no names, which the first test of the processes refuses.
 */
const sagaNamesOf = (model: object): ReadonlyArray<string> =>
  P.hasProperty(model, "sagas") && A.isArray(model.sagas)
    ? A.filterMap(model.sagas, (saga) =>
        P.hasProperty(saga, "sagaName") && P.isString(saga.sagaName) ? Result.succeed(saga.sagaName) : Result.failVoid
      )
    : []

/** The model's policies and sagas, read from the model. */
const processesOf = (): Processes => ({
  policies: A.map(Catalog.definitions.policies, (policy) => ({
    name: policy.policyName,
    on: A.map(policy.definition.on, (event) => event.tag)
  })),
  sagas: sagaNamesOf(Catalog)
})

/**
 * The policies no story starts and the sagas no story runs, given the model's processes and its story files. A tag
 * or a name counts only as a whole name, and a saga's name only as the first argument of a story's step or of the
 * Layer that stubs it.
 */
const unstarted: {
  (stories: ReadonlyArray<string>): (processes: Processes) => Processes
  (processes: Processes, stories: ReadonlyArray<string>): Processes
} = dual(2, (processes: Processes, stories: ReadonlyArray<string>): Processes => {
  const said = (pattern: RegExp) => A.some(stories, (story) => pattern.test(story))
  return {
    policies: A.filter(processes.policies, (policy) => {
      const named = new RegExp(`policies:\\s*\\[[^\\]]*\\b${policy.name}\\b`)
      const ownStories = A.filter(stories, (story) => named.test(story))
      return (
        A.isReadonlyArrayEmpty(ownStories) ||
        !A.every(policy.on, (tag) => {
          const trigger = new RegExp(`(?<![\\w$])${tag}(?:\\.Event)?\\.make\\(`)
          return A.some(ownStories, (story) => trigger.test(story))
        })
      )
    }),
    sagas: A.filter(
      processes.sagas,
      (saga) => !said(new RegExp(`(?:Story\\.(?:saga|start|signal)|Layer\\.\\w+)\\(${saga}(?![\\w$])`))
    )
  }
})

const processStories = [...stories, deadlineStories, deadlineRetries, retryStories, channelStories]

describe("every policy and every saga of the model has a story", () => {
  it("each policy is started by an event a story makes, and each saga is named by a story", () => {
    // The model declares both kinds, so neither half is held vacuously.
    const declared = processesOf()
    expect([A.isReadonlyArrayNonEmpty(declared.policies), A.isReadonlyArrayNonEmpty(declared.sagas)]).toEqual([
      true,
      true
    ])
    expect(unstarted(declared, processStories)).toEqual({ policies: [], sagas: [] })
  })

  it("names a policy and a saga added to the model with no story", () => {
    const declared = processesOf()
    const added: Processes = {
      policies: [...declared.policies, { name: "ArchiveOnIdle", on: ["ImportIdled"] }],
      sagas: [...declared.sagas, "ArchiveImports"]
    }
    const missing = unstarted(added, processStories)
    expect([A.map(missing.policies, (policy) => policy.name), missing.sagas]).toEqual([
      ["ArchiveOnIdle"],
      ["ArchiveImports"]
    ])
  })

  it("names both missing channel policies even though the mail policy still handles the same completed write", () => {
    const without = A.map(
      processStories,
      Str.replaceAll("policies: [TellTheChannel, TellTheChannelWhenWritten]", "policies: []")
    )
    const missing = unstarted(processesOf(), without)
    expect(A.map(missing.policies, (policy) => policy.name)).toEqual(["TellTheChannel", "TellTheChannelWhenWritten"])
  })

  it("requires a take-back in the channel policy's own stories even though the walk has one", () => {
    const without = A.map(processStories, (story) =>
      story === channelStories ? Str.replaceAll(story, "ImportTakenBack.Event.make(", "Elsewhere.Event.make(") : story
    )
    const missing = unstarted(processesOf(), without)
    expect(A.map(missing.policies, (policy) => policy.name)).toEqual(["TellTheChannel"])
  })

  it("names the saga whose only steps are taken out, and does not count its import or a comment", () => {
    // Its steps go; its import, `{ SuggestionPass }` from `/SuggestionPass.saga.ts`, and the header that names it stay.
    const without = A.map(processStories, Str.replaceAll("(SuggestionPass,", "(Elsewhere,"))
    expect(unstarted(processesOf(), without).sagas).toEqual(["SuggestionPass"])
  })
})

/** A named call may start with a label, as when two passes run together. Imports alone never count. */
const uncalled = (files: ReadonlyArray<string>) =>
  A.filter(stubNames, (name) => {
    const call = new RegExp(`Story\\.call\\(\\s*(?:"[^"]+"\\s*,\\s*)?${name}\\.`)
    return !A.some(files, (file) => call.test(file))
  })

describe("every external system stubbed in Verify has an explicit call in a story", () => {
  it("checks the same systems the replay is given", () => {
    expect(uncalled(processStories)).toEqual([])
  })

  it("names the missing calls even with the imports, stubs and status calls still present", () => {
    const without = A.map(processStories, Str.replaceAll("Suggester.suggest", "Elsewhere.suggest"))
    expect(uncalled(without)).toEqual(["Suggester"])
  })
})
