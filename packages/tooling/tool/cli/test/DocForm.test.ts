/**
 * The form of a value read from what makes it, held against the form its whole type gives: wherever the first reading
 * answers it agrees with the second, and it leaves the rest open.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { Project } from "ts-morph"

import { formOfType, madeForm } from "../src/commands/Docs/DocForm.rules.ts"

const declared = `
export interface Pipeable {
  pipe<A, B>(this: A, one: (self: A) => B): B
  pipe<A, B, C>(this: A, one: (self: A) => B, two: (self: B) => C): C
}
export interface Schema<T> extends Pipeable {
  readonly ast: unknown
  readonly Rebuild: Schema<T>
  readonly DecodingServices: never
  readonly EncodingServices: never
  readonly Type: T
}
export interface Described {
  readonly ast: unknown
}
export interface Layer<A> {
  readonly provides: A
}
export declare const text: Schema<string>
export declare const union: <M extends ReadonlyArray<Schema<any>>>(...members: M) => Schema<M[number]["Type"]>
export declare const annotate: <S extends Schema<any>>(words: string) => (self: S) => S["Rebuild"]
export declare const decode: <T>(self: Schema<T>) => (input: unknown) => T
export declare const same: <A>(value: A) => A
export declare const widen: (self: Described) => Described
export declare const orElse: <B>(other: B) => (self: B) => B
export declare const pipe: {
  <A, B>(value: A, one: (value: A) => B): B
}
export declare const layer: {
  <A>(tag: A): (made: unknown) => Layer<A>
  <A>(tag: A, made: unknown): Layer<A>
}
export declare const later: {
  (count: number, done: void): (text: string) => string
  (text: string): number
}
export declare const hooks: { readonly run?: (text: string) => string; readonly schema?: Schema<string> }
export declare const units: Readonly<Record<string, Schema<string>>>
export declare const holder: { readonly one: Schema<string> } | undefined
export declare const which: boolean
export declare const narrow: <A extends string>(value: A) => A
export declare const pair: <A, B>(one: A, two: B) => [A, B]
export declare const factory: { pipe(): () => number }
export declare const maker: { pipe(one: (value: string) => string): Layer<string> }
export declare const either: Schema<string> | { pipe(one: unknown): Layer<string> }
export declare const reader: (value: unknown) => (text: string) => number
export declare const parts: readonly [string, number]
export declare const lengthOf: (text: string) => number
`

const values = `
import * as F from "./Declared"
import { annotate, decode, either, factory, holder, hooks, later, layer, lengthOf, maker, narrow, orElse, pair, parts, reader, same, text, union, units, which, widen } from "./Declared"
import type { Described } from "./Declared"

export const arrow = (count: number) => count
export const named = text
export const made = union(text, text)
export const annotated = union(text).pipe(annotate("Words"))
export const kept = union(text).pipe(same)
export const decoder = text.pipe(annotate("Words"), decode)
export const given = layer("Store", 1)
export const waiting = layer("Store")
export const ownPipe = factory.pipe()
export const ownPipeOfOne = maker.pipe(same)
export const eitherPipe = either.pipe(reader)
export const eitherLayer = which ? layer("Store", 1) : layer("Other", 2)
export const widened = text.pipe(widen)

export const passed = same(text)
export const widenedByHand = text.pipe(same<Described>)
export const orUnknown = text.pipe(orElse<unknown>(1))
export const eitherFunction = which ? narrow : pair
export const spread = layer(...parts)
export const piped = F.pipe(lengthOf, same)
export const run = hooks.run!
export const schema = hooks.schema!
export const maybe = units["each"]?.pipe(annotate("Words"))
export const maybeDecoder = units["each"]?.pipe(decode)
export const deeper = holder?.one.pipe(annotate("Words"))
export const sure = units["each"]!.pipe(annotate("Words"))
export const without = later(1)
export const satisfied = text satisfies Described
export const asserted = text as unknown as (text: string) => number
`

const forms = () => {
  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true }
  })
  project.createSourceFile("Declared.ts", declared)
  const file = project.createSourceFile("Values.ts", values)
  const checker = project.getTypeChecker().compilerObject
  return {
    errors: A.map(project.getPreEmitDiagnostics(), (one) => one.getMessageText()),
    read: A.map(file.getVariableDeclarations(), (declaration) => {
      const node = declaration.compilerNode
      return {
        name: declaration.getName(),
        made: O.flatMap(O.fromNullishOr(node.initializer), madeForm(checker)),
        whole: formOfType(checker.getTypeAtLocation(node.name))
      }
    })
  }
}

describe("the form of a value", () => {
  it("is read from what the function that makes it declares, and is the one its whole type gives", () => {
    const { errors, read } = forms()
    expect(errors).toEqual([])
    expect(A.map(read, ({ name, made, whole }) => [name, O.getOrNull(made), whole])).toEqual([
      ["arrow", "Function", "Function"],
      ["named", "Schema", "Schema"],
      ["made", "Schema", "Schema"],
      ["annotated", "Schema", "Schema"],
      ["kept", "Schema", "Schema"],
      ["decoder", "Function", "Function"],
      ["given", "Constant", "Constant"],
      ["waiting", "Function", "Function"],
      // A `pipe` that is not Effect's returns what its own type says.
      ["ownPipe", "Function", "Function"],
      ["ownPipeOfOne", "Constant", "Constant"],
      ["eitherPipe", null, "Constant"],
      ["eitherLayer", "Constant", "Constant"],
      ["widened", "Constant", "Constant"],
      // Most of these are left open, so the whole type is asked for: a reading of how they are written gave another form.
      ["passed", null, "Schema"],
      ["widenedByHand", null, "Constant"],
      ["orUnknown", null, "Constant"],
      ["eitherFunction", null, "Constant"],
      ["spread", null, "Constant"],
      ["piped", null, "Function"],
      ["run", null, "Function"],
      ["schema", null, "Schema"],
      ["maybe", null, "Constant"],
      ["maybeDecoder", null, "Constant"],
      ["deeper", null, "Constant"],
      ["sure", "Schema", "Schema"],
      ["without", null, "Function"],
      ["satisfied", null, "Schema"],
      ["asserted", null, "Function"]
    ])
  })
})
