/**
 * Whose a path is where links that earlier runs saw lead from it. Every folder and link here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ClientName, ClientOwner, MineOwner, Owner, OwnerList, PrivateOwner } from "@beep/agent-record-model/Owner"
import type { ViewStopped } from "@beep/agent-record/AgentRecordTool"

import { makeFolderOwners, withRealFolders } from "../src/FolderOwners.task.ts"
import { LearntFolder, LearntLink } from "../src/Learnt.schema.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails } from "./support/Workshop.fixture.ts"
import { workshop } from "./support/Workshop.fixture.ts"

const own = "/nowhere/own"
const acme = "/nowhere/acme"
const list = OwnerList.make({
  listed: [
    { owner: MineOwner.make({}), folders: [own] },
    { owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: [acme] }
  ]
})

type Needs = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner

/** What one reader says of each path, asked for all of them in turn: the stores of its owners, and what is in doubt. */
const askedInTurn = Effect.fnUntraced(function* ({
  asked,
  links = [],
  machine = { list, home: "/nowhere" }
}: {
  readonly asked: ReadonlyArray<string>
  readonly links?: ReadonlyArray<LearntLink>
  readonly machine?: { readonly list: OwnerList; readonly home: string }
}): Effect.fn.Return<
  ReadonlyArray<{
    readonly at: string
    readonly stores: ReadonlyArray<string>
    readonly unread: ReadonlyArray<string>
  }>,
  ViewStopped,
  Needs
> {
  const { ownersOf } = yield* makeFolderOwners({ ...machine, learnt: { folders: [], links } })
  return yield* Effect.forEach(
    asked,
    (at) =>
      Effect.map(ownersOf(at), ({ owners, unread }) => ({
        at,
        stores: A.sort(A.map(owners, Owner.storeName), Order.String),
        unread
      })),
    { concurrency: 1 }
  )
})

const leading = (pairs: ReadonlyArray<readonly [at: string, to: string]>): ReadonlyArray<LearntLink> =>
  A.map(pairs, ([at, to]) => LearntLink.make({ at, to }))

/** Twenty folders of the person's, of which each led into every other one, and the last to the client's too. */
const twenty = A.makeBy(20, (n) => `${own}/n${n}`)
const allInto = (inside: (from: string) => string) =>
  leading(
    A.flatMap(twenty, (at) =>
      A.map(
        A.filter(twenty, (to) => to !== at),
        (to): readonly [string, string] => [at, `${to}${inside(at)}`]
      )
    )
  )

layer(NodeServices.layer)("a path that links of earlier runs lead from", (it) => {
  it.effect(
    "has the same owners and the same doubts in whatever order the paths are asked about",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewStopped, Needs> {
      const families: ReadonlyArray<ReadonlyArray<readonly [at: string, to: string]>> = [
        // The person's folder led to the client's once, and at another time the client's led into the person's.
        [
          [`${own}/site`, acme],
          [acme, `${own}/site/old`]
        ],
        // The two changed places.
        [
          [`${own}/site`, `${own}/site/old`],
          [`${own}/site/old`, acme]
        ],
        // Three that lead round, and one of them out of the round.
        [
          [`${own}/site`, `${own}/two`],
          [`${own}/two`, `${own}/three/old`],
          [`${own}/three`, `${own}/site`],
          [`${own}/three`, acme]
        ],
        // One that led to two places, of which one leads back below it.
        [
          [`${own}/site`, `${own}/two`],
          [`${own}/site`, acme],
          [`${own}/two`, `${own}/site/old`],
          [acme, `${own}/two/old`]
        ]
      ]
      const paths = A.flatMap([`${own}/site`, `${own}/two`, `${own}/three`, acme], (one) => [
        one,
        `${one}/a.md`,
        `${one}/old`,
        `${one}/old/a.md`
      ])
      yield* Effect.forEach(
        families,
        Effect.fnUntraced(function* (family): Effect.fn.Return<void, ViewStopped, Needs> {
          const links = leading(family)
          const alone = yield* Effect.forEach(paths, (at) => askedInTurn({ links, asked: [at] }), {
            concurrency: 1
          }).pipe(Effect.map(A.flatten))
          // A path of each family is the client's by nothing but such a link.
          strictEqual(
            A.some(alone, ({ at, stores }) => Str.startsWith(own)(at) && A.contains(stores, "client-acme")),
            true
          )
          const half = A.length(alone) / 2
          const orders = [alone, A.reverse(alone), [...A.drop(alone, half), ...A.take(alone, half)]]
          yield* Effect.forEach(
            orders,
            Effect.fnUntraced(function* (order): Effect.fn.Return<void, ViewStopped, Needs> {
              const together = yield* askedInTurn({ links, asked: A.map(order, ({ at }) => at) })
              deepStrictEqual(together, order)
            }),
            { concurrency: 1, discard: true }
          )
        }),
        { concurrency: 1, discard: true }
      )
    })
  )

  it.effect(
    "is the client's too where the way there takes one link twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewStopped, Needs> {
      const links = leading([
        [`${own}/site`, "/nowhere/disk"],
        ["/nowhere/disk/late", `${own}/site/notes`],
        ["/nowhere/disk/notes", acme]
      ])
      const at = `${own}/site/late/a.md`
      const answers = yield* askedInTurn({ links, asked: [at] })
      deepStrictEqual(answers, [{ at, stores: ["client-acme", "mine"], unread: [] }])
    })
  )

  it.effect(
    "is the client's too where twenty folders led to each other and the last of them to the client's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewStopped, Needs> {
      const links = [...allInto(() => ""), LearntLink.make({ at: `${own}/n19`, to: acme })]
      const asked = A.flatMap(twenty, (one) => A.makeBy(20, (n) => `${one}/${n}.md`))
      const answers = yield* askedInTurn({ links, asked })
      deepStrictEqual(
        answers,
        A.map(asked, (at) => ({ at, stores: ["client-acme", "mine"], unread: [] }))
      )
    })
  )

  it.effect(
    "is in doubt where the links lead to more places than are followed, each time deeper",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewStopped, Needs> {
      const links = allInto((from) => `/${Str.slice(own.length + 1)(from)}`)
      const asked = A.map(twenty, (one) => `${one}/a.md`)
      const answers = yield* askedInTurn({ links, asked })
      deepStrictEqual(
        answers,
        A.map(asked, (at) => ({ at, stores: ["mine"], unread: [at] }))
      )
    })
  )
})

layer(NodeServices.layer)("a list whose folders are links of earlier runs", (it) => {
  const links = allInto((from) => `/${Str.slice(own.length + 1)(from)}`)

  it.effect(
    "is refused where a client's folder led to more places than are followed, and not where the person's own did",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ViewStopped | Effect.Success<ReturnType<typeof withRealFolders>>,
      Needs
    > {
      const ofClient = OwnerList.make({
        listed: [{ owner: ClientOwner.make({ name: ClientName.make("acme") }), folders: [`${own}/n0`] }]
      })
      const refused = yield* withRealFolders({ list: ofClient, links }).pipe(Effect.flip)
      strictEqual(Str.includes(`${own}/n0 to more than 200 places`)(refused.reason), true)
      const ofPerson = OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: [`${own}/n0`] }] })
      const real = yield* withRealFolders({ list: ofPerson, links })
      deepStrictEqual(real.list.listed, ofPerson.listed)
    })
  )
})

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))(
  "a clone whose source is a folder that nobody can look into",
  (it) => {
    it.effect(
      "is in doubt whether it is asked about before that folder or after it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkshopFails | ViewStopped, PlannedNeeds> {
        const fs = yield* FileSystem.FileSystem
        const { where, code, clone, git } = yield* workshop()
        const source = yield* clone({ folder: "shut", remote: "acme-site" })
        const copy = yield* clone({ folder: "copy", remote: "other" })
        yield* git("-C", copy, "remote", "set-url", "origin", source)
        const paths = [`${copy}/a.md`, `${source}/a.md`]
        const asked = (order: ReadonlyArray<string>) =>
          askedInTurn({ asked: order, machine: { list: where.list, home: code } })
        yield* fs.chmod(source, 0o000)
        const [first, second] = yield* Effect.all([asked(paths), asked(A.reverse(paths))], { concurrency: 1 }).pipe(
          Effect.ensuring(Effect.orDie(fs.chmod(source, 0o700)))
        )
        deepStrictEqual(A.reverse(second), first)
        deepStrictEqual(
          A.map(first, ({ stores, unread }) => [stores, A.isReadonlyArrayNonEmpty(unread)]),
          [
            [[], true],
            [[], true]
          ]
        )
      }, Effect.scoped)
    )
  }
)

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("a repository that git gives no answer about", (it) => {
  it.effect(
    "stops the run where git does not start, and is in doubt where git itself cannot read it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkshopFails | ViewStopped, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const folder = yield* clone({ folder: "one", remote: "other" })
      const asked = askedInTurn({ asked: [folder], machine: { list: where.list, home: code } })
      const { spawn } = yield* ChildProcessSpawner.ChildProcessSpawner
      const missing = ChildProcessSpawner.make(() => spawn(ChildProcess.make("no-such-git", [])))
      const stopped = yield* asked.pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, missing),
        Effect.as(""),
        Effect.catch(({ reason }) => Effect.succeed(reason))
      )
      strictEqual(Str.startsWith(`Git gave no answer about ${folder}, so nothing is kept.`)(stopped), true)
      yield* fs.writeFileString(`${folder}/.git/config`, "[remote")
      const damaged = yield* asked
      deepStrictEqual(
        A.map(damaged, ({ stores, unread }) => [stores, unread]),
        [[[], [`${folder}/.git`]]]
      )
    }, Effect.scoped)
  )
})

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("a path that an earlier run knew more of", (it) => {
  it.effect(
    "is not a plain folder where a repository stood that is gone, though the folder stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkshopFails | ViewStopped, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code } = yield* workshop()
      const [plain, was] = [`${code}/plain`, `${code}/was`]
      yield* Effect.forEach([plain, was], (one) => fs.makeDirectory(one), { concurrency: 1, discard: true })
      const known = LearntFolder.make({
        folder: was,
        remotes: [],
        keptBy: O.none(),
        isUnread: false,
        wasNameless: true
      })
      const { ownersOf } = yield* makeFolderOwners({
        list: where.list,
        home: code,
        learnt: { folders: [known], links: [] }
      })
      const found = yield* Effect.forEach([plain, was], ownersOf, { concurrency: 1 })
      deepStrictEqual(
        A.map(found, ({ isPlain }) => isPlain),
        [true, false]
      )
    }, Effect.scoped)
  )

  it.effect(
    "is gone though the person's repository stands around it, where a link led from it to a private folder once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkshopFails | ViewStopped, PlannedNeeds> {
      const { where, code, clone } = yield* workshop()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const [link, hidden] = [`${folder}/lnk`, `${code}/hidden`]
      const machine = {
        list: OwnerList.make({
          listed: [...where.list.listed, { owner: PrivateOwner.make({}), folders: [hidden] }]
        }),
        home: code
      }
      const isGone = Effect.fnUntraced(function* (
        links: ReadonlyArray<LearntLink>
      ): Effect.fn.Return<boolean, ViewStopped, Needs> {
        const { ownersOf } = yield* makeFolderOwners({ ...machine, learnt: { folders: [], links } })
        return O.isSome((yield* ownersOf(`${link}/a.md`)).gone)
      })
      const answers = yield* Effect.forEach([leading([[link, hidden]]), []], isGone, { concurrency: 1 })
      deepStrictEqual(answers, [true, false])
    }, Effect.scoped)
  )

  it.effect(
    "is in doubt where the folder is shut that a link led to once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkshopFails | ViewStopped, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { where, code, clone } = yield* workshop()
      const folder = yield* clone({ folder: "own", remote: "own" })
      const [link, shut] = [`${folder}/lnk`, `${code}/shut`]
      yield* fs.makeDirectory(`${shut}/deep`, { recursive: true })
      yield* fs.chmod(shut, 0o000)
      const found = yield* askedInTurn({
        asked: [`${link}/a.md`],
        links: leading([[link, `${shut}/deep`]]),
        machine: { list: where.list, home: code }
      }).pipe(Effect.ensuring(Effect.orDie(fs.chmod(shut, 0o700))))
      deepStrictEqual(
        A.map(found, ({ unread }) => A.isReadonlyArrayNonEmpty(unread)),
        [true]
      )
    }, Effect.scoped)
  )
})
