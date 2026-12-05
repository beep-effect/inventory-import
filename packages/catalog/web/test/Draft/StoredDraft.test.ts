/**
 * Where this browser keeps what the person did on an import, pinned byte for byte: the key of the take-backs a member
 * dismissed and the key of the review's saved progress. A key that changes leaves what was kept under the old one
 * behind, and the person's work is lost without a word.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { beforeEach, vi } from "vitest"

import { dismissalsKey } from "@inventory/catalog-web/Draft/Dismissals.rules"
import { takeBackDismissalsOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { reviewUntickedOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { importId, registryFor, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

// The browser: the storage every tab shares, and this tab's own (its id is "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f").

const browser = vi.hoisted(() => {
  const kept: Record<string, string> = {}
  const tab: Record<string, string> = { "inventory:tab": "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f" }
  Object.assign(globalThis, {
    window: {
      location: { pathname: "/", search: "" },
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(kept, key),
        setItem: (key: string, value: string) => {
          kept[key] = value
        },
        removeItem: (key: string) => {
          delete kept[key]
        },
        key: (index: number) => {
          let at = 0
          for (const key in kept) {
            if (at === index) return key
            at += 1
          }
          return null
        },
        get length() {
          let count = 0
          for (const _key in kept) count += 1
          return count
        }
      },
      sessionStorage: {
        getItem: (key: string) => StorageTwin.getItem(tab, key),
        setItem: (key: string, value: string) => {
          tab[key] = value
        }
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }
  })
  return { kept }
})

const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })

/** A page of the app for Dana, on a browser that kept nothing yet. */
const page = Effect.fnUntraced(function* (): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
  return yield* registryFor({ ...registryStart, endpoints: {}, signedIn: dana.pipe((who) => Atom.make(who), O.some) })
})

beforeEach(() => {
  for (const key of R.keys(browser.kept)) delete browser.kept[key]
})

describe("the take-backs a member dismissed", () => {
  it.live(
    "are kept under import:<id>:takenBack, as a bare list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const key = dismissalsKey({
        actor: MemberRef.make({ organizationId: OrganizationId.make("org_prairie"), id: MemberId.make("mem_dana") }),
        id: importId
      })
      expect(key).toBe("progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3AtakenBack")
      const registry = yield* page()
      registry.set(takeBackDismissalsOf(key), O.some(["4:unitCost:accept"]))
      expect(browser.kept).toEqual({ [key]: `["4:unitCost:accept"]` })
    })
  )

  it.live(
    "kept as a bare list, are read back after a reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const key = "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3AtakenBack"
      const registry = yield* page()
      browser.kept[key] = `["4:unitCost:accept"]`
      expect(registry.get(takeBackDismissalsOf(key))).toEqual(O.some(["4:unitCost:accept"]))
    })
  )
})

describe("the review's saved progress", () => {
  it.live(
    "is kept under import:<id> and restored after a reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const unticked = { "group-1": ["row-1"] }
      yield* Effect.scoped(
        Effect.gen(function* () {
          const registry = yield* page()
          registry.set(reviewUntickedOf(importId), unticked)
        })
      )
      expect(R.keys(browser.kept)).toEqual([
        "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001"
      ])
      const reopened = yield* page()
      expect(reopened.get(reviewUntickedOf(importId))).toEqual(unticked)
    })
  )
})
