/**
 * Which pages the sidebar lists and the workspace opens for each role: the admin's page "Model calls today" is offered
 * to an admin only, and every other page to every member, so nobody is offered a page meant for another role and an
 * admin loses none of the pages a viewer has.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { Role } from "@inventory/kernel/Role"

import { appPages } from "../../../src/web/Shell/Pages.data.ts"
import { offeredPages } from "../../../src/web/Shell/Shell.rules.ts"

const pathsFor = (role: O.Option<Role>) =>
  role.pipe(
    offeredPages,
    A.map((page) => page.path)
  )

describe("offeredPages", () => {
  it("offers a viewer and an editor every page but the admin's Model calls today", () => {
    const everyMember = ["/", "/items", "/activity", "/people", "/organization"]
    expect([pathsFor(O.some("viewer")), pathsFor(O.some("editor"))]).toEqual([everyMember, everyMember])
  })

  it("offers an admin every page, Model calls today last", () => {
    expect(pathsFor(O.some("admin"))).toEqual(A.map(appPages, (page) => page.path))
    expect(A.last(pathsFor(O.some("admin")))).toEqual(O.some("/model-calls"))
  })

  it("offers only every member's pages while nobody is known yet", () => {
    expect(pathsFor(O.none())).toEqual(pathsFor(O.some("viewer")))
  })

  it("offers each role the pages of every lower role", () => {
    const nested = A.map(A.zip(Role.literals, A.drop(Role.literals, 1)), ([lower, higher]) =>
      A.every(O.some(lower).pipe(pathsFor), (path) => A.contains(O.some(higher).pipe(pathsFor), path))
    )
    expect(nested).toEqual([true, true])
  })
})
