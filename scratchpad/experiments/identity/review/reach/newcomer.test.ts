import { describe, expect, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { Aisle, Bay, Bin, Cart, CrateMissing, Level, Pallet, PalletMissing, Shelfmark, Tote, ToteMissing } from "./newcomer.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)

describe("newcomer: what each slip does at run time", () => {
  it("names the right ones", () => {
    expect(idOf(Aisle)).toBe("@inventory/probe/Aisle")
    expect(idOf(Bin)).toBe("@inventory/probe/Bin")
  })

  it("A2: a name that differs from its const is a different identifier, and nothing at run time says so", () => {
    expect(idOf(Bay)).toBe("@inventory/probe/Bays")
  })

  it("A3: an identifier written into Effect's record by hand is the composer's identifier all the same", () => {
    expect(idOf(Level)).toBe("@inventory/probe/Level")
  })

  it("A4: a check after the name leaves the schema unnamed", () => {
    expect(idOf(Shelfmark)).toBeUndefined()
  })

  it("B3: a name on a field leaves the class unnamed and names the field", () => {
    expect(idOf(Pallet)).toBeUndefined()
    expect(idOf(Pallet.fields.code)).toBe("@inventory/probe/Pallet")
  })

  it("B4: named in Effect's .annotate names the class as annotate would", () => {
    expect(idOf(Tote)).toBe("@inventory/probe/Tote")
  })

  it("B5: Effect's own form names nothing", () => {
    expect(idOf(Cart)).toBeUndefined()
  })

  it("C2: an error with no id is named by its bare tag", () => {
    expect(CrateMissing.identifier).toBe("CrateMissing")
    expect(CrateMissing.make({}).name).toBe("CrateMissing")
  })

  it("C3 and C4: the record from named, and a name from a const, both give the right identifier", () => {
    expect(PalletMissing.identifier).toBe("@inventory/probe/PalletMissing")
    expect(ToteMissing.identifier).toBe("@inventory/probe/ToteMissing")
  })
})
