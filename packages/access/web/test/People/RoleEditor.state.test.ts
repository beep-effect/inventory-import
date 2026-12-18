import { assert, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import {
  DefinedRoleName,
  memberPluginPermissions
} from "@inventory/access-contract/People/values/PluginPermissions.value"
import * as RoleEditorState from "@inventory/access-web/People/RoleEditor.state"

const { Message, initial, update } = RoleEditorState
const draft = update(initial, Message.Open()).state
const named = update(draft, Message.Name({ name: "floor-lead" })).state
const admin = update(named, Message.Base({ base: "admin" })).state
const limited = update(
  admin,
  Message.Permission({ key: RoleEditorState.permissionKey("team", "delete"), keep: false })
).state

it("removes just the requested action, then restores it when checked again", () => {
  const definition = A.head(update(limited, Message.Submit()).intents)
  assert(O.isSome(definition), "The submitted role has a definition")
  expect(definition.value.permissions.team).toEqual(["create", "update"])
  expect(definition.value.permissions.member).toContain("delete")
  const restored = update(
    limited,
    Message.Permission({ key: RoleEditorState.permissionKey("team", "delete"), keep: true })
  ).state
  expect(restored).toEqual(admin)
})

it("selecting a different base resets permissions and keeps the typed name", () => {
  const withoutRead = update(
    limited,
    Message.Permission({ key: RoleEditorState.permissionKey("ac", "read"), keep: false })
  ).state
  const viewer = update(withoutRead, Message.Base({ base: "viewer" })).state
  const result = update(viewer, Message.Submit())
  expect(result.intents).toEqual([
    RoleEditorState.Intent.Define({
      base: "viewer",
      name: O.getOrThrow(DefinedRoleName.decodeOption("floor-lead")),
      permissions: memberPluginPermissions
    })
  ])
  expect(result.state).toEqual(initial)
  expect(update(result.state, Message.Submit()).intents).toEqual([])
})

it("refuses reserved names and discards the draft on close", () => {
  const reserved = update(named, Message.Name({ name: "editor" })).state
  expect(update(reserved, Message.Submit()).intents).toEqual([])
  expect(update(limited, Message.Close())).toEqual({ state: initial, intents: [] })
})
