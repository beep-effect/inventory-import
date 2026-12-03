import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import * as OriginalRole from "@inventory/kernel/Role"
import * as OriginalText from "@inventory/kernel/Text"

import { bothWays, decodedCount, descriptionOf, idOf, jsonSchemaOf } from "../same.ts"
import { hasRole, Role } from "./Role.schema.ts"
import { DisplayName, Instant, Sentence } from "./Text.schema.ts"

describe("kernel/Role: a LiteralKit with statics, examples and a custom key", () => {
  it("is named <package>/Role and keeps its description, example and term", () => {
    expect(idOf(Role)).toBe("@inventory/kernel/Role")
    expect(idOf(OriginalRole.Role)).toBe("@beep/inventory/kernel/Role/Role")
    expect(descriptionOf(Role)).toBe(descriptionOf(OriginalRole.Role))
    expect(SchemaAST.resolve(Role.ast)?.["examples"]).toEqual(["editor"])
    expect(SchemaAST.resolve(Role.ast)?.["term"]).toBe("inv:MemberRoleScheme")
    // The composer adds no title; the old one wrote the segment.
    expect(SchemaAST.resolveTitle(Role.ast)).toBeUndefined()
    expect(SchemaAST.resolveTitle(OriginalRole.Role.ast)).toBe("Role")
  })

  it("keeps every static its callers use: literals, is, match, make, Enum", () => {
    expect(Role.literals).toEqual(["viewer", "editor", "admin"])
    expect(Role.is.admin("admin")).toBe(true)
    expect(Role.is.viewer("admin")).toBe(false)
    expect(Role.match("editor", { viewer: () => 0, editor: () => 1, admin: () => 2 })).toBe(1)
    expect(Role.make("viewer")).toBe("viewer")
    expect(Role.Enum.editor).toBe("editor")
    expect([hasRole("editor", "viewer"), hasRole("viewer", "editor")]).toEqual([true, false])
  })

  it("reads and writes what the original does", () => {
    const [before, after] = bothWays([OriginalRole.Role, Role], ["viewer", "editor", "admin", "owner", "", 1, null])
    expect(after).toEqual(before)
    expect(decodedCount(after)).toBe(3)
  })

  it("is one $defs entry keyed by the whole identifier, its $ref a JSON Pointer with each / as ~1", () => {
    expect(jsonSchemaOf(Role)).toEqual({
      ref: "#/$defs/@inventory~1kernel~1Role",
      defs: ["@inventory/kernel/Role"]
    })
    expect(jsonSchemaOf(OriginalRole.Role)).toEqual({
      ref: "#/$defs/@beep~1inventory~1kernel~1Role~1Role",
      defs: ["@beep/inventory/kernel/Role/Role"]
    })
  })
})

describe("kernel/Text: checks, a transformation, a check's record and a named wire side", () => {
  it("names each schema <package>/<Name>, the check InstantYear and the wire side Instant", () => {
    expect(idOf(DisplayName)).toBe("@inventory/kernel/DisplayName")
    expect(idOf(Sentence)).toBe("@inventory/kernel/Sentence")
    expect(idOf(Instant)).toBe("@inventory/kernel/Instant")
    expect(SchemaAST.resolveIdentifier(SchemaAST.toEncoded(Instant.ast))).toBe("@inventory/kernel/Instant")
    expect(descriptionOf(Instant)).toBe(descriptionOf(OriginalText.Instant))
    expect(SchemaAST.resolve(DisplayName.ast)?.["examples"]).toEqual(["Marcus Oyelaran"])
    // A trap, today's as well as the port's: `annotate` on a schema with checks writes into its LAST check's record,
    // so the schema's name and description replace the year check's own. "InstantYear" is named and then lost, in
    // the original too (its check reads `@beep/inventory/kernel/Text/Instant`).
    const yearCheck = Instant.ast.checks?.[0]
    expect(Instant.ast.checks?.length).toBe(1)
    expect(yearCheck?.annotations?.["identifier"]).toBe("@inventory/kernel/Instant")
    expect(yearCheck?.annotations?.["description"]).toBe("A moment the server recorded, as an ISO 8601 instant in UTC")
    expect(OriginalText.Instant.ast.checks?.[0]?.annotations?.["identifier"]).toBe("@beep/inventory/kernel/Text/Instant")
  })

  it("keeps the static its callers use: make", () => {
    expect(DisplayName.make("Ana")).toBe("Ana")
    expect(Sentence.make("Saved.")).toBe("Saved.")
  })

  it("reads and writes what the original does", () => {
    const names = ["Marcus Oyelaran", "", " ", Str.repeat("a", 200), Str.repeat("a", 201)]
    const [nameBefore, nameAfter] = bothWays([OriginalText.DisplayName, DisplayName], names)
    expect(nameAfter).toEqual(nameBefore)
    expect(decodedCount(nameAfter)).toBe(2)
    const [sentenceBefore, sentenceAfter] = bothWays([OriginalText.Sentence, Sentence], ["Saved.", "", Str.repeat("a", 1001)])
    expect(sentenceAfter).toEqual(sentenceBefore)
    const instants = ["2026-12-03T10:00:00.000Z", "0000-01-01T00:00:00.000Z", "+010000-01-01T00:00:00.000Z", "x"]
    const [instantBefore, instantAfter] = bothWays([OriginalText.Instant, Instant], instants)
    expect(instantAfter).toEqual(instantBefore)
    expect(decodedCount(instantAfter)).toBe(2)
    expect(S.decodeOption(Instant)("2026-12-03T10:00:00.000Z")).toEqual(
      O.some(DateTime.makeUnsafe("2026-12-03T10:00:00.000Z"))
    )
  })

  it("a transformation named on both sides is one $defs entry: the wire side's", () => {
    expect(jsonSchemaOf(Instant)).toEqual({
      ref: "#/$defs/@inventory~1kernel~1Instant",
      defs: ["@inventory/kernel/Instant"]
    })
    expect(jsonSchemaOf(DisplayName).ref).toBe("#/$defs/@inventory~1kernel~1DisplayName")
  })
})
