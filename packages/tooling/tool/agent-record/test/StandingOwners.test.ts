/**
 * Whose a repository is that stands, for a session that no run judged there: by its earlier remotes, by the repository
 * around it and by the one that keeps its settings. Every session and repository here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Digest from "effect/crypto/Digest"

import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant } from "./support/PlannedRun.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
const remotes = ["git.example/x/own"]

layer(services)("a session that no run judged in a repository that stands", (it) => {
  it.effect(
    "has the owners of its earlier remotes against it, a client or the private kind, and never the person for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone, remove } = yield* stage()
      const folders = yield* Effect.all(
        [
          clone({ folder: "a", remote: "kept" }),
          clone({ folder: "b", remote: "acme-site" }),
          clone({ folder: "c", remote: "own" })
        ],
        { concurrency: 1 }
      )
      const ran = (hour: number) => (folder: string, at: number) =>
        plant({ ...where, session: `s${hour}${at}`, folder, hour })
      yield* Effect.all(A.map(folders, ran(1)), { concurrency: 1 })
      const [kept, site, own] = folders
      const later = Effect.all(
        [
          ...A.map(folders, remove),
          clone({ folder: "a", remote: "own" }),
          clone({ folder: "b", remote: "own" }),
          clone({ folder: "c", remote: "not-listed" }),
          ...A.map([kept, site, own], ran(2))
        ],
        { concurrency: 1 }
      )
      const list = listing({
        mine: { remotes },
        acme: { remotes: ["git.example/x/acme-site"] },
        hidden: { remotes: ["git.example/x/kept"] }
      })
      const found = yield* told({ where, runs: [{ list }, { goes: later }] })
      deepStrictEqual(found[1], [
        "s10 ListedPrivate",
        "s11 ClientFiles",
        "s12 NoOwner",
        "s20 ListedPrivate",
        "s21 ClientFiles",
        "s22 NoOwner"
      ])
    }, Effect.scoped)
  )

  it.effect(
    "is the client's in a clone of the person's inside a client's repository, and in a worktree of a client's folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, code, clone, git } = yield* stage()
      yield* clone({ folder: "site", remote: "acme-site" })
      const inside = yield* clone({ folder: "site/own", remote: "own" })
      const acme = yield* clone({ folder: "listed", remote: "own" })
      const lane = `${code}/lane`
      yield* git("-C", acme, "worktree", "add", "--quiet", lane, "-b", "lane")
      yield* plant({ ...where, session: "s1", folder: inside })
      yield* plant({ ...where, session: "s2", folder: lane })
      const list = listing({ mine: { remotes }, acme: { folders: [acme], remotes: ["git.example/x/acme-site"] } })
      const found = yield* told({ where, runs: [{ list }] })
      deepStrictEqual(found, [["s1 ClientFiles", "s2 ClientFiles"]])
    }, Effect.scoped)
  )
})
