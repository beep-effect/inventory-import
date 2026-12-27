/**
 * Where a thread is kept, by the rules in their order. Every owner, folder and session here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { RepositoryName } from "@beep/agent-record-model/Common"
import { EnrolledRepository } from "@beep/agent-record-model/LocalEnrollment"
import { ClientName, ClientOwner, MineOwner, Owner, OwnerList, PrivateOwner } from "@beep/agent-record-model/Owner"
import { OwnerSigns, Placement } from "@beep/agent-record-model/Placement"
import { UnknownValue } from "@beep/schema/Wire"

import { ThreadPart, placeThreads, storeCounts } from "../src/Threads.rules.ts"

const acme = ClientName.make("acme")
const zenith = ClientName.make("zenith")
const now = DateTime.makeUnsafe("2031-01-02T00:00:00Z")
const yesterday = DateTime.makeUnsafe("2031-01-01T00:00:00Z")
const mine = { mine: 10, listedPrivate: 0, elsewhere: 0 }
const elsewhere = { mine: 0, listedPrivate: 0, elsewhere: 10 }

/** One invented session that ran in a folder of the person's, unless its signs say otherwise. */
const session = (
  part: Partial<Pick<ThreadPart, "sameThreadAs" | "startedBy" | "changedAt">> & {
    readonly session: string
    readonly signs?: Parameters<typeof OwnerSigns.make>[0]
  }
) =>
  ThreadPart.make({
    sameThreadAs: [],
    startedBy: [],
    size: ByteSize.bytes(100),
    changedAt: yesterday,
    ...part,
    signs: OwnerSigns.make({ ran: mine, ...part.signs })
  })
/** Each thread as its sessions, its store, the rule, and whether it follows its starter. */
const placed = (parts: ReadonlyArray<ThreadPart>) =>
  A.map(placeThreads(parts), ({ parts: own, placement, fromStarter }) => [
    A.map(own, (part) => part.session),
    Owner.storeName(placement.owner),
    placement.rule,
    fromStarter
  ])

describe("where a thread is kept", () => {
  it("goes to the client whose file it opened once, however many of its lines ran in the person's own folder", () => {
    deepStrictEqual(placed([session({ session: "late", signs: { clients: [acme], ran: { ...mine, mine: 9000 } } })]), [
      [["late"], "client-acme", "ClientFiles", false]
    ])
  })

  it("goes to private, marked to sort, when it opened files of two clients", () => {
    const [thread] = placeThreads([session({ session: "both", signs: { clients: [zenith, acme] } })])
    deepStrictEqual(
      O.map(O.fromUndefinedOr(thread), ({ placement }) => [Owner.storeName(placement.owner), placement.rule]),
      O.some(["private", "TwoClients"])
    )
    O.fromUndefinedOr(thread).pipe(
      O.exists(({ placement }) => Placement.isToSort(placement)),
      assertTrue
    )
  })

  it("is to sort when a shared server or a typed name leaves a doubt, and not when a client's file settles it", () => {
    deepStrictEqual(
      placed([
        session({ session: "mail", signs: { doubts: ["SharedServer"] } }),
        session({ session: "typed", signs: { doubts: ["ClientNamed"] } }),
        session({ session: "settled", signs: { doubts: ["SharedServer", "ClientNamed"], clients: [acme] } })
      ]),
      [
        [["mail"], "private", "SharedServer", false],
        [["typed"], "private", "ClientNamed", false],
        [["settled"], "client-acme", "ClientFiles", false]
      ]
    )
  })

  it("is the person's when most of it ran in their folders, and private when a tie or a listed private folder says so", () => {
    deepStrictEqual(
      placed([
        session({ session: "mostly", signs: { ran: { mine: 6, listedPrivate: 0, elsewhere: 5 } } }),
        session({ session: "tied", signs: { ran: { mine: 5, listedPrivate: 0, elsewhere: 5 } } }),
        session({ session: "split", signs: { ran: { mine: 5, listedPrivate: 3, elsewhere: 3 } } }),
        session({ session: "personal", signs: { ran: { mine: 1, listedPrivate: 6, elsewhere: 0 } } }),
        session({ session: "nowhere", signs: { ran: { mine: 0, listedPrivate: 0, elsewhere: 0 } } })
      ]),
      [
        [["mostly"], "mine", "OwnFolder", false],
        [["tied"], "private", "NoOwner", false],
        [["split"], "private", "ListedPrivate", false],
        [["personal"], "private", "ListedPrivate", false],
        [["nowhere"], "private", "NoOwner", false]
      ]
    )
  })

  it("keeps a copy with its source, also when only the later copy opened a client's file", () => {
    deepStrictEqual(
      placed([
        session({ session: "source" }),
        session({ session: "copy", sameThreadAs: ["source"], signs: { clients: [acme] } }),
        session({ session: "copy of the copy", sameThreadAs: ["copy"] })
      ]),
      [[["source", "copy", "copy of the copy"], "client-acme", "ClientFiles", false]]
    )
  })

  it("keeps both halves of a thread that went on under another account with the client one half touched", () => {
    deepStrictEqual(
      placed([
        session({ session: "first half", signs: { clients: [zenith] } }),
        session({ session: "second half", sameThreadAs: ["first half"] })
      ]),
      [[["first half", "second half"], "client-zenith", "ClientFiles", false]]
    )
  })

  it("gives a started thread its starter's client, down the whole line, and leaves the starter as it was", () => {
    deepStrictEqual(
      placed([
        session({ session: "root", signs: { clients: [acme] } }),
        session({ session: "child", startedBy: ["root"] }),
        session({ session: "grandchild", startedBy: ["child"] }),
        session({ session: "other root" }),
        session({ session: "its child", startedBy: ["other root"], signs: { clients: [acme] } }),
        session({ session: "of two", startedBy: ["root"], signs: { clients: [zenith] } })
      ]),
      [
        [["root"], "client-acme", "ClientFiles", false],
        [["child"], "client-acme", "ClientFiles", true],
        [["grandchild"], "client-acme", "ClientFiles", true],
        [["other root"], "mine", "OwnFolder", false],
        [["its child"], "client-acme", "ClientFiles", false],
        [["of two"], "private", "TwoClients", true]
      ]
    )
  })

  it("lets a started thread with no folder of its own follow its starter, and one with its own folder stay", () => {
    deepStrictEqual(
      placed([
        session({ session: "root" }),
        session({ session: "in a scratch folder", startedBy: ["root"], signs: { ran: elsewhere } }),
        session({ session: "scratch root", signs: { ran: elsewhere } }),
        session({ session: "in a repository", startedBy: ["scratch root"] })
      ]),
      [
        [["root"], "mine", "OwnFolder", false],
        [["in a scratch folder"], "mine", "OwnFolder", true],
        [["scratch root"], "private", "NoOwner", false],
        [["in a repository"], "mine", "OwnFolder", false]
      ]
    )
  })

  it("is to sort when the thread that started it was not found, and ends when two threads name each other", () => {
    deepStrictEqual(
      placed([
        session({ session: "orphan", startedBy: ["gone"] }),
        session({ session: "one", startedBy: ["other"] }),
        session({ session: "other", startedBy: ["one"], signs: { clients: [acme] } })
      ]),
      [
        [["orphan"], "private", "StarterUnknown", false],
        [["one"], "client-acme", "ClientFiles", true],
        [["other"], "client-acme", "ClientFiles", false]
      ]
    )
  })

  it("is to sort when the thread it is a copy of, or goes on in, was not found, and not once a client's file settles it", () => {
    deepStrictEqual(
      placed([
        session({ session: "copy", sameThreadAs: ["gone"] }),
        session({ session: "first half" }),
        session({ session: "second half", sameThreadAs: ["first half", "third half, gone"] }),
        session({ session: "settled", sameThreadAs: ["gone"], signs: { clients: [acme] } })
      ]),
      [
        [["copy"], "private", "HalfMissing", false],
        [["first half", "second half"], "private", "HalfMissing", false],
        [["settled"], "client-acme", "ClientFiles", false]
      ]
    )
  })

  it("asks the longest session where a thread ran, and a listed private folder before that", () => {
    const copies = (signs: ReadonlyArray<typeof mine>) =>
      placed(
        A.map(signs, (ran, at) => session({ session: `${at}`, sameThreadAs: at === 0 ? [] : ["0"], signs: { ran } }))
      )
    deepStrictEqual(
      copies([
        { ...mine, elsewhere: 60 },
        { ...mine, mine: 40 },
        { ...mine, mine: 41 }
      ]),
      [[["0", "2", "1"], "private", "NoOwner", false]]
    )
    deepStrictEqual(
      copies([
        { ...mine, mine: 1, listedPrivate: 2 },
        { ...mine, mine: 90 }
      ]),
      [[["0", "1"], "private", "ListedPrivate", false]]
    )
  })

  it("hands to what a thread started its doubt, and that its folder is listed private", () => {
    const personal = { mine: 0, listedPrivate: 10, elsewhere: 0 }
    deepStrictEqual(
      placed([
        session({ session: "mail", signs: { doubts: ["SharedServer"] } }),
        session({ session: "of mail", startedBy: ["mail"] }),
        session({ session: "orphan", startedBy: ["gone"] }),
        session({ session: "of the orphan", startedBy: ["orphan"] }),
        session({ session: "personal", signs: { ran: personal } }),
        session({ session: "of personal", startedBy: ["personal"] })
      ]),
      [
        [["mail"], "private", "SharedServer", false],
        [["of mail"], "private", "SharedServer", true],
        [["orphan"], "private", "StarterUnknown", false],
        [["of the orphan"], "private", "StarterUnknown", true],
        [["personal"], "private", "ListedPrivate", false],
        [["of personal"], "private", "ListedPrivate", true]
      ]
    )
  })

  it("finds a starter by any copy of it, and by what any copy of the started thread says", () => {
    deepStrictEqual(
      placed([
        session({ session: "root", signs: { clients: [acme] } }),
        session({ session: "copy of root", sameThreadAs: ["root"] }),
        session({ session: "child", startedBy: ["copy of root"] }),
        session({ session: "other child" }),
        session({ session: "its copy", sameThreadAs: ["other child"], startedBy: ["root"] })
      ]),
      [
        [["root", "copy of root"], "client-acme", "ClientFiles", false],
        [["child"], "client-acme", "ClientFiles", true],
        [["other child", "its copy"], "client-acme", "ClientFiles", true]
      ]
    )
  })

  it("counts every thread once, with those that still wait for twelve quiet hours", () => {
    const threads = placeThreads([
      session({ session: "quiet" }),
      session({ session: "quiet source" }),
      session({
        session: "busy copy",
        sameThreadAs: ["quiet source"],
        changedAt: DateTime.makeUnsafe("2031-01-01T12:00:01Z")
      }),
      session({ session: "a client's", signs: { clients: [acme] } })
    ])
    const counts = storeCounts({ threads, now })
    deepStrictEqual(
      A.map(counts, (count) => [count.store, count.rule, count.threads, ByteSize.format(count.size), count.active]),
      [
        ["client-acme", "ClientFiles", 1, ByteSize.format(ByteSize.bytes(100)), 0],
        ["mine", "OwnFolder", 2, ByteSize.format(ByteSize.bytes(300)), 1]
      ]
    )
    deepStrictEqual(Num.sumAll(A.map(counts, (count) => count.threads)), threads.length)
  })
})

const listed = {
  listed: [
    {
      owner: { kind: "Mine" },
      folders: ["/home/x/work", "/home/x/clients/acme/shared", "/home/x/work/acme-own"],
      remotes: ["git.example/x/*"]
    },
    {
      owner: { kind: "Client", name: "acme" },
      folders: ["/home/x/clients/acme", "/home/x/work/acme-*", "/home/x/work/acme-own*"],
      remotes: ["git.example/x/acme-site"],
      servers: ["acme-files"],
      names: ["Acme"]
    },
    { owner: { kind: "Private" }, folders: ["/home/x/personal"] }
  ],
  sharedTools: ["/home/x/clients/acme/bin/search"],
  sharedServers: ["mail"]
} satisfies OwnerList.Encoded

const read = (list: unknown) =>
  UnknownValue.FromJson.encodeUnknownEffect(list).pipe(Effect.flatMap(OwnerList.FromJson.decodeEffect))

describe("the list of owners", () => {
  it.effect(
    "answers with the longest folder, remote or server that fits, and with none for a shared tool",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* read(listed)
      const ofPath = OwnerList.ofPath(list)
      const ofRemote = OwnerList.ofRemote(list)
      const client = ClientOwner.make({ name: acme })
      assertSome(ofPath("/home/x/clients/acme"), client)
      assertSome(ofPath("/home/x/clients/acme/notes/a.md"), client)
      assertSome(ofPath("/home/x/clients/acme/shared/a.md"), MineOwner.make({}))
      assertSome(ofPath("/home/x/work/acme-2/a.md"), client)
      assertSome(ofPath("/home/x/work/acme-own/a.md"), MineOwner.make({}))
      assertSome(ofPath("/home/x/work/acme-own-site/a.md"), client)
      assertSome(ofPath("/home/x/work/other"), MineOwner.make({}))
      assertSome(ofPath("/home/x/personal/a.md"), PrivateOwner.make({}))
      assertNone(ofPath("/home/x/clients/acme-two"))
      assertNone(ofPath("/home/x/clients/acme/bin/search/index.ts"))
      assertSome(ofRemote("git.example/x/acme-site"), client)
      assertSome(ofRemote("git.example/x/acme-site-two"), MineOwner.make({}))
      assertNone(ofRemote("git.example/xavier/site"))
      assertSome(OwnerList.ofServer(list)("acme-files"), client)
      assertNone(OwnerList.ofServer(list)("mail"))
    })
  )

  it.effect(
    "knows a remote that has a client's account and name at another host",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* read(listed)
      const isNamesake = OwnerList.isNamesake(list)
      deepStrictEqual(A.map(["acme-key/x/acme-site", "acme-key/x/acme-site-two", "acme-key/x/own"], isNamesake), [
        true,
        false,
        false
      ])
    })
  )

  it.effect(
    "names the listed folder that holds a path, as the list writes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = yield* read(listed)
      const folderOf = OwnerList.folderOf(list)
      assertSome(folderOf("/home/x/work/acme-2/a.md"), {
        sign: "/home/x/work/acme-*",
        owner: ClientOwner.make({ name: acme })
      })
      assertSome(folderOf("/home/x/work/other"), { sign: "/home/x/work", owner: MineOwner.make({}) })
      assertNone(folderOf("/home/x/clients/acme/bin/search/index.ts"))
    })
  )

  it.effect(
    "names the repository of the innermost clone that holds a path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { repositories } = yield* read({
        ...listed,
        repositories: [
          { repository: "someone/outer", clones: ["/home/x/work/outer"] },
          { repository: "someone/inner", clones: ["/home/x/work/outer/inner"] }
        ]
      })
      const named = EnrolledRepository.holding(repositories)
      assertSome(named("/home/x/work/outer"), RepositoryName.make("someone/outer"))
      assertSome(named("/home/x/work/outer/inner/src"), RepositoryName.make("someone/inner"))
      assertNone(named("/home/x/work/outer-two"))
    })
  )

  it.effect(
    "is refused when two repositories claim one clone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const clones = ["/home/x/work/site"]
      const isRead = yield* read({
        ...listed,
        repositories: [
          { repository: "someone/site", clones },
          { repository: "someone/other", clones }
        ]
      }).pipe(Effect.isSuccess)
      assertFalse(isRead)
    })
  )

  it.effect(
    "is refused when two entries claim one folder, or a folder ends in a slash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const twice = { listed: [...listed.listed, { owner: { kind: "Private" }, folders: ["/home/x/work"] }] }
      const slash = { listed: [{ owner: { kind: "Mine" }, folders: ["/home/x/work/"] }] }
      const readable = yield* Effect.forEach(
        [twice, slash, { listed: listed.listed }],
        (one) => read(one).pipe(Effect.isSuccess),
        { concurrency: 1 }
      )
      deepStrictEqual(readable, [false, false, true])
    })
  )
})
