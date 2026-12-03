import { describe, expect, it } from "@effect/vitest"
import * as RequestContext from "@alchemy.run/domain/RequestContext"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import {
  CentsByPipe,
  CentsByRecord,
  CurrentActor,
  Jammed,
  Ledger,
  Moved,
  OpEnvReferences,
  RecordFromNamed,
  RecordOverride,
  Signed,
  State,
  TagFromId,
  underAHundred
} from "./reach.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)

describe("reach: in scope and nameable", () => {
  it("names Model.Class, S.TaggedClass, S.Error and an RPC middleware with id", () => {
    expect(Ledger.identifier).toBe("@inventory/probe/Ledger")
    expect(Moved.identifier).toBe("@inventory/probe/Moved")
    expect(Jammed.identifier).toBe("@inventory/probe/Jammed")
    expect(Signed.key).toBe("@inventory/probe/Signed")
  })

  it("names a declared schema both ways, so a law has to choose one", () => {
    expect(idOf(CentsByRecord)).toBe("@inventory/probe/CentsByRecord")
    expect(idOf(CentsByPipe)).toBe("@inventory/probe/CentsByPipe")
  })

  it("names an Effect check through named", () => {
    expect(underAHundred.annotations?.identifier).toBe("@inventory/probe/UnderAHundred")
  })
})

describe("reach: what the verbs let through at run time", () => {
  it("loses the identifier when a check follows annotate in the pipe", () => {
    const named = pipe(S.String, $I.annotate("Code", { description: "A code" }), S.check(S.isMinLength(1)))
    expect(idOf(named)).toBeUndefined()
  })

  it("reports the check's name, not the const's, when a named check follows annotate", () => {
    const notNegative = S.makeFilter((n: number) => n >= 0, $I.named("NotNegative", { description: "Not below 0" }))
    const Count = pipe(S.Int, $I.annotate("Count", { description: "A count" }), S.check(notNegative))
    expect(idOf(Count)).toBe("@inventory/probe/NotNegative")
  })

  it("keeps the identifier when annotate comes last", () => {
    const Count = pipe(S.Int, S.check(S.isGreaterThanOrEqualTo(0)), $I.annotate("Count", { description: "A count" }))
    expect(idOf(Count)).toBe("@inventory/probe/Count")
  })

  it("names a schema just as well when named goes into .annotate: a second way to write one thing", () => {
    // LiteralKit's own `.annotate` keeps its statics, so the wrong verb costs nothing at run time; a tagged union's
    // `.annotate` is Effect's and drops `cases`, which the type-checker says at the first use.
    const Zone = LiteralKit(["front", "back"]).annotate($I.named("Zone", { description: "A zone" }))
    expect(idOf(Zone)).toBe("@inventory/probe/Zone")
    expect(Zone.Enum.front).toBe("front")
    const Pair = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(S.toTaggedUnion("_tag"))
    const Dropped = Pair.annotate($I.named("Pair", { description: "A or B" }))
    expect(idOf(Dropped)).toBe("@inventory/probe/Pair")
    expect(Reflect.has(Dropped, "cases")).toBe(false)
    const Kept = Pair.pipe($I.annotate("Kept", { description: "A or B" }))
    expect(Reflect.has(Kept, "cases")).toBe(true)
  })

  it("lets a class record override the identifier in the AST while the static keeps the argument", () => {
    expect(RecordOverride.identifier).toBe("@inventory/probe/RecordOverride")
    expect(idOf(RecordOverride)).toBe("Elsewhere")
  })

  it("accepts named as a class record: the same identifier, written once more", () => {
    expect(idOf(RecordFromNamed)).toBe("@inventory/probe/RecordFromNamed")
  })

  it("makes the whole identifier the tag when id is passed as a tag", () => {
    expect(TagFromId.make({})._tag).toBe("@inventory/probe/TagFromId")
    expect(new OpEnvReferences({ file: "op.env" })._tag).toBe("@inventory/probe/OpEnvReferences")
  })

  it("names the module-namespace State by a name that is not its const", () => {
    expect(idOf(State)).toBe("@inventory/probe/ItemState")
  })
})

describe("reach: an error's name moves with id", () => {
  class Bare extends S.TaggedError<Bare, { readonly brand: unique symbol }>()(
    "Bare",
    {},
    { description: "An error with no identifier argument" }
  ) {}
  class Composed extends S.TaggedError<Composed, { readonly brand: unique symbol }>($I.id("Composed"))(
    "Composed",
    {},
    { description: "An error with the composer's identifier" }
  ) {}

  it("is the tag without id and the whole identifier with it", () => {
    // `error.type` on the refusal log line is `error.name` (observability `Logging.ts:216`): it changes for each of
    // the errors converted from the first form to the second.
    expect(Bare.make({}).name).toBe("Bare")
    expect(Composed.make({}).name).toBe("@inventory/probe/Composed")
    expect(Composed.make({})._tag).toBe("Composed")
  })
})

describe("reach: a request-context key that changes", () => {
  it.effect("restores a context sent under the key this code registered", () =>
    Effect.gen(function* () {
      expect(CurrentActor.key).toBe("@inventory/probe/CurrentActor")
      const exit = yield* Effect.exit(
        RequestContext.restore({ "@inventory/probe/CurrentActor": { memberId: "m-1" } })
      )
      expect(Exit.isSuccess(exit)).toBe(true)
    })
  )

  it.effect("dies on a context sent under the key older code registered", () =>
    Effect.gen(function* () {
      // What a command captured by code that still keys the actor `<package>/Actor/CurrentActor` meets in code that
      // keys it `<package>/CurrentActor`: `restore` (`RequestContext.ts:100-108`) dies on a key it does not know.
      const exit = yield* Effect.exit(
        RequestContext.restore({ "@inventory/probe/Actor/CurrentActor": { memberId: "m-1" } })
      )
      expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
      expect(Exit.isFailure(exit) ? Cause.pretty(exit.cause) : "").toContain(
        "Unknown request context '@inventory/probe/Actor/CurrentActor'"
      )
    })
  )
})
