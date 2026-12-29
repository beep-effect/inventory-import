/**
 * That where a thread ran is counted over its different lines, each once however many copies hold it. Every session and
 * repository here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { OwnerList, PrivateOwner } from "@beep/agent-record-model/Owner"

import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant, plantBeside, transcriptOf } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails as Fails, Workshop } from "./support/Workshop.fixture.ts"
import { rulesOf, workshop } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

/** Some turns, each a line that names itself by the session it was first written in. */
interface Turns {
  readonly by: string
  readonly folder: string
  readonly turns: number
}

const written = (some: ReadonlyArray<Turns>): string =>
  A.join(
    A.map(some, ({ by, ...turns }) => transcriptOf({ ...turns, session: by })),
    ""
  )

const forkOf = (source: string): string => `{"type":"derived-from","sessions":[{"id":"${source}","via":"fork"}]}\n`

interface Transcript {
  readonly session: string
  readonly turns: ReadonlyArray<Turns>
  /** What stands before them. */
  readonly begins?: string
}

interface World {
  readonly where: Workshop["where"]
  /** The person's own clone, and a clone of a repository that is on no list. */
  readonly own: string
  readonly strange: string
  /** Write the whole transcript of a session. Gives the file. */
  readonly write: (at: Transcript) => Effect.Effect<string, Fails, PlannedNeeds>
}

const world = Effect.fnUntraced(function* (): Effect.fn.Return<World, Fails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const { where, clone } = yield* workshop()
  return {
    where,
    own: yield* clone({ folder: "own", remote: "own" }),
    strange: yield* clone({ folder: "strange", remote: "strange" }),
    write: Effect.fnUntraced(function* ({
      session,
      turns,
      begins = ""
    }): Effect.fn.Return<string, Fails, PlannedNeeds> {
      const file = yield* plant({ ...where, session })
      yield* fs.writeFileString(file, begins + written(turns))
      return file
    })
  }
})

layer(services)("where a thread ran", (it) => {
  /** A thread `p` that ran in the stranger's clone, and its fork `f` that has some of those turns and more at home. */
  const forked = Effect.fnUntraced(function* (at: {
    readonly source: number
    readonly shared: number
    readonly home: number
  }): Effect.fn.Return<World & { readonly source: string }, Fails, PlannedNeeds> {
    const made = yield* world()
    const { own, strange, write } = made
    const source = yield* write({ session: "p", turns: [{ by: "p", folder: strange, turns: at.source }] })
    yield* write({
      session: "f",
      begins: forkOf("p"),
      turns: [
        { by: "p", folder: strange, turns: at.shared },
        { by: "f", folder: own, turns: at.home }
      ]
    })
    return { ...made, source }
  })

  it.effect(
    "is nobody's when its source ran longer there than a longer fork did at home",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where } = yield* forked({ source: 7, shared: 2, home: 6 })
      deepStrictEqual([yield* rulesOf(where), yield* rulesOf(where)], [["f p NoOwner"], ["f p NoOwner"]])
    }, Effect.scoped)
  )

  it.effect(
    "is nobody's at a tie, and the person's with one line more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const tied = yield* forked({ source: 7, shared: 2, home: 7 })
      const more = yield* forked({ source: 7, shared: 2, home: 8 })
      deepStrictEqual([yield* rulesOf(tied.where), yield* rulesOf(more.where)], [["f p NoOwner"], ["f p OwnFolder"]])
    }, Effect.scoped)
  )

  it.effect(
    "is the person's while a fork ran longer at home, until its source goes on in nobody's folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, strange, write } = yield* forked({ source: 2, shared: 2, home: 3 })
      const before = yield* rulesOf(where)
      yield* write({ session: "p", turns: [{ by: "p", folder: strange, turns: 4 }] })
      deepStrictEqual([before, yield* rulesOf(where)], [["f p OwnFolder"], ["f p NoOwner"]])
    }, Effect.scoped)
  )

  it.effect(
    "is still nobody's when the source's file is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, source } = yield* forked({ source: 7, shared: 2, home: 6 })
      const before = yield* rulesOf(where)
      yield* fs.remove(source)
      deepStrictEqual(
        [before, yield* rulesOf(where), yield* rulesOf(where)],
        [["f p NoOwner"], ["f NoOwner"], ["f NoOwner"]]
      )
    }, Effect.scoped)
  )

  it.effect(
    "is private by one line of any copy in a folder listed private",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, strange } = yield* forked({ source: 1, shared: 0, home: 9 })
      const list = OwnerList.make({
        listed: [...where.list.listed, { owner: PrivateOwner.make({}), folders: [strange] }]
      })
      const rules = yield* rulesOf({ ...where, list })
      deepStrictEqual(rules, ["f p ListedPrivate"])
    }, Effect.scoped)
  )

  it.effect(
    "counts a line once that a copy of a copy names by the line it was made from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, strange, write } = yield* world()
      const copied = ({ by, from, source }: Record<"by" | "from" | "source", string>) =>
        A.join(
          A.makeBy(3, (turn) => {
            const line = `"uuid":"${by}-${turn}","sessionId":"${by}","cwd":"${own}","message":{"content":"Go on."}`
            return `{"type":"user",${line},"forkedFrom":{"sessionId":"${source}","messageUuid":"${from}-${turn}"}}\n`
          }),
          ""
        )
      yield* write({ session: "p", turns: [{ by: "p", folder: own, turns: 3 }] })
      yield* write({
        session: "f",
        begins: copied({ by: "f", from: "p", source: "p" }),
        turns: [{ by: "f-on", folder: own, turns: 5 }]
      })
      yield* Effect.forEach(
        ["g", "h"],
        (session) =>
          write({
            session,
            begins: copied({ by: session, from: "f", source: "f" }),
            turns: [{ by: `${session}-on`, folder: strange, turns: 4 }]
          }),
        { concurrency: 1 }
      )
      const rules = yield* rulesOf(where)
      deepStrictEqual(rules, ["f g h p NoOwner"])
    }, Effect.scoped)
  )

  it.effect(
    "takes no line of a copy for another one where the copy does not say which are copied",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, strange, write } = yield* world()
      yield* write({ session: "p", turns: [{ by: "p", folder: own, turns: 3 }] })
      yield* write({
        session: "f",
        begins: forkOf("p"),
        turns: [
          { by: "f", folder: own, turns: 3 },
          { by: "f-on", folder: strange, turns: 5 }
        ]
      })
      const rules = yield* rulesOf(where)
      deepStrictEqual(rules, ["f p NoOwner"])
    }, Effect.scoped)
  )

  it.effect(
    "counts a line once that one file holds twice, by its identifier or by the line it was made from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const rules = yield* Effect.forEach(
        ["", `,"forkedFrom":{"sessionId":"p","messageUuid":"p-0"}`],
        Effect.fnUntraced(function* (from): Effect.fn.Return<ReadonlyArray<string>, Fails, PlannedNeeds> {
          const { where, own, strange, write } = yield* world()
          const home = { by: "p", folder: own, turns: 5 }
          const again = A.join(
            A.makeBy(5, (turn) => {
              const named = Str.isNonEmpty(from)
                ? `"uuid":"again-${turn}"${Str.replace("p-0", `p-${turn}`)(from)}`
                : `"uuid":"p-${turn}"`
              return `{"type":"user",${named},"cwd":"${own}","message":{"content":"Go on."}}\n`
            }),
            ""
          )
          yield* write({ session: "p", begins: again, turns: [home, { by: "p-on", folder: strange, turns: 7 }] })
          return [...(yield* rulesOf(where)), ...(yield* rulesOf(where))]
        }),
        { concurrency: 1 }
      )
      deepStrictEqual(rules, [
        ["p NoOwner", "p NoOwner"],
        ["p NoOwner", "p NoOwner"]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "takes no line of a fork for another one where only some of the copied lines kept their identifiers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, strange, write } = yield* world()
      yield* write({ session: "p", turns: [{ by: "p", folder: own, turns: 5 }] })
      yield* write({
        session: "f",
        begins: forkOf("p"),
        turns: [
          { by: "p", folder: own, turns: 1 },
          { by: "f", folder: own, turns: 4 },
          { by: "f-on", folder: strange, turns: 7 }
        ]
      })
      deepStrictEqual([yield* rulesOf(where), yield* rulesOf(where)], [["f p NoOwner"], ["f p NoOwner"]])
    }, Effect.scoped)
  )

  it.effect(
    "is the person's where a thread and its fork both went on at home, until nobody's folders come near the longer one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, own, strange, write } = yield* world()
      const shared = { by: "p", folder: own, turns: 5 }
      yield* write({ session: "p", turns: [shared, { by: "p-on", folder: own, turns: 3 }] })
      const forkWith = (turns: number) =>
        write({
          session: "f",
          begins: forkOf("p"),
          turns: [shared, { by: "f-on", folder: own, turns: 4 }, { by: "f-away", folder: strange, turns }]
        })
      yield* forkWith(8)
      const before = yield* rulesOf(where)
      yield* forkWith(9)
      deepStrictEqual([before, yield* rulesOf(where)], [["f p OwnFolder"], ["f p NoOwner"]])
    }, Effect.scoped)
  )

  /** A session `s` that ran at home, with a sub-agent that ran in the stranger's clone. */
  const withChild = Effect.fnUntraced(function* (at: {
    readonly home: number
    readonly child: number
  }): Effect.fn.Return<
    World & { readonly child: (name: string) => Effect.Effect<string, Fails, PlannedNeeds> },
    Fails,
    PlannedNeeds
  > {
    const made = yield* world()
    const { own, strange, write } = made
    const transcript = yield* write({ session: "s", turns: [{ by: "s", folder: own, turns: at.home }] })
    return {
      ...made,
      child: (name) =>
        plantBeside({
          transcript,
          name: `subagents/agent-${name}.jsonl`,
          text: written([{ by: name, folder: strange, turns: at.child }])
        })
    }
  })

  it.effect(
    "counts a lost sub-agent's lines once beside what is left, on every later run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, child } = yield* withChild({ home: 4, child: 3 })
      const file = yield* child("one")
      const before = yield* rulesOf(where)
      yield* fs.remove(file)
      deepStrictEqual(
        [before, yield* rulesOf(where), yield* rulesOf(where), yield* rulesOf(where)],
        A.makeBy(4, () => ["s OwnFolder"])
      )
    }, Effect.scoped)
  )

  it.effect(
    "adds up what two sub-agents ran in nobody's folder, though each is lost before the next run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, child } = yield* withChild({ home: 4, child: 3 })
      const first = yield* child("one")
      const alone = yield* rulesOf(where)
      yield* fs.remove(first)
      const second = yield* child("two")
      const both = yield* rulesOf(where)
      yield* fs.remove(second)
      deepStrictEqual([alone, both, yield* rulesOf(where)], [["s OwnFolder"], ["s NoOwner"], ["s NoOwner"]])
    }, Effect.scoped)
  )
})
