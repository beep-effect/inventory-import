/**
 * The declarations, names and findings recorded by the identity law.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as R from "effect/Record"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

/**
 * A rule of the identity law
 *
 * **Details**
 *
 * The rules of the identity law.
 *
 * One rule of the identity law.
 *
 * @see {@link IdentityRule.Encoded} for the input alternatives including `"R1"` and `"R2"`
 * @category models
 */
export const IdentityRule = LiteralKit(["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8"]).pipe(
  $I.annotate("IdentityRule", { description: "A rule of the identity law" })
)

export type IdentityRule = typeof IdentityRule.Type

export declare namespace IdentityRule {
  /**
   * `IdentityRule` as it is written.
   *
   * @see {@link IdentityRule} for the schema that distinguishes the cases including `"R1"` and `"R2"`
   * @category models
   */
  export type Encoded = "R1" | "R2" | "R3" | "R4" | "R5" | "R6" | "R7" | "R8"
}

/**
 * What declares a name: a class, a schema, a key, a block
 *
 * **Details**
 *
 * What a declaration is, by what declares it.
 *
 * One kind of declaration.
 *
 * @see {@link DeclarationKind.Encoded} for the input alternatives including `"Class"` and `"TaggedClass"`
 * @category models
 */
export const DeclarationKind = LiteralKit([
  "Class",
  "TaggedClass",
  "Error",
  "Opaque",
  "SchemaExport",
  "SchemaLocal",
  "Service",
  "Reference",
  "RequestContext",
  "Middleware",
  "Block",
  "Check",
  "Factory"
]).pipe($I.annotate("DeclarationKind", { description: "What declares a name: a class, a schema, a key, a block" }))

export type DeclarationKind = typeof DeclarationKind.Type

/**
 * The names the identity law uses in its diagnostics.
 *
 * @category constants
 */
export const declarationLabel: R.ReadonlyRecord<DeclarationKind, string> = {
  Class: "class",
  TaggedClass: "tagged-class",
  Error: "error",
  Opaque: "opaque",
  SchemaExport: "schema-export",
  SchemaLocal: "schema-local",
  Service: "service",
  Reference: "reference",
  RequestContext: "request-context",
  Middleware: "middleware",
  Block: "block",
  Check: "check",
  Factory: "factory"
}

export declare namespace DeclarationKind {
  /**
   * `DeclarationKind` as it is written.
   *
   * @see {@link DeclarationKind} for the schema that distinguishes the cases including `"Class"` and `"TaggedClass"`
   * @category models
   */
  export type Encoded =
    | "Class"
    | "TaggedClass"
    | "Error"
    | "Opaque"
    | "SchemaExport"
    | "SchemaLocal"
    | "Service"
    | "RequestContext"
    | "Reference"
    | "Middleware"
    | "Block"
    | "Check"
    | "Factory"
}

/**
 * Where a declaration's name comes from
 *
 * **Details**
 *
 * How a declaration is named: by the composer's verbs, by the composer this package replaces (`annoteSchema`,
 * `annote`, `annoteError`, `make`, the template tag), by a literal written by hand, or not at all.
 *
 * One way of being named.
 *
 * @see {@link Naming.Encoded} for the input alternatives including `"Composer"` and `"OldComposer"`
 * @category models
 */
export const Naming = LiteralKit(["Composer", "OldComposer", "Literal", "None"]).pipe(
  $I.annotate("Naming", { description: "Where a declaration's name comes from" })
)

export type Naming = typeof Naming.Type

export declare namespace Naming {
  /**
   * `Naming` as it is written.
   *
   * @see {@link Naming} for the schema that distinguishes the cases including `"Composer"` and `"OldComposer"`
   * @category models
   */
  export type Encoded = "Composer" | "OldComposer" | "Literal" | "None"
}

/**
 * Whether a declaration carries a description, and how it is written
 *
 * **Details**
 *
 * Whether a declaration's record says what it is: a string literal, an expression, or nothing.
 *
 * One state of a description.
 *
 * @see {@link Described.Encoded} for the input alternatives including `"Literal"` and `"Computed"`
 * @category models
 */
export const Described = LiteralKit(["Literal", "Computed", "Missing"]).pipe(
  $I.annotate("Described", { description: "Whether a declaration carries a description, and how it is written" })
)

export type Described = typeof Described.Type

export declare namespace Described {
  /**
   * `Described` as it is written.
   *
   * @see {@link Described} for the schema that distinguishes the cases including `"Literal"` and `"Computed"`
   * @category models
   */
  export type Encoded = "Literal" | "Computed" | "Missing"
}

/**
 * One declaration the file makes, as the census counts it.
 *
 * @category models
 */
export interface Declaration {
  readonly kind: DeclarationKind
  readonly bareRecord?: boolean
  /** The name the declaration is bound to: its class or const, or a nested block's own literal. */
  readonly name: O.Option<string>
  /** The name written where it is named today, its last segment for a hand-written identifier or key. */
  readonly given: O.Option<string>
  readonly naming: Naming
  readonly described: Described
  readonly line: number
  readonly exported: boolean
  /** Declared inside a function, a method or a getter: built each time it is called. */
  readonly inFunction: boolean
  /** Whether the law requires it to take its name from the composer (R5). */
  readonly covered: boolean
}

/**
 * A place that breaks a rule: its rule, line, text, the line to write instead and whether `identity:fix` may write it.
 *
 * @category models
 */
export interface IdentityFinding {
  readonly rule: IdentityRule
  readonly proposedName?: string
  readonly prefixFor?: string
  readonly line: number
  /** The line it stands on, trimmed. */
  readonly text: string
  /** The line to write instead, trimmed; a sentence in brackets where a person writes it. */
  readonly instead: string
  /** What is wrong, in one sentence. */
  readonly message: string
  /** Whether the line to write follows from the file alone, with no person deciding. */
  readonly mechanical: boolean
}

/**
 * A name a file gives through the composer, with its line.
 *
 * @category models
 */
export interface Given {
  readonly name: string
  readonly line: number
}

/**
 * What one file gives the law.
 *
 * @category models
 */
export interface IdentityRead {
  readonly declarations: ReadonlyArray<Declaration>
  readonly findings: ReadonlyArray<IdentityFinding>
  /** The names given through the composer's verbs and factories: what R4 compares across the package. */
  readonly names: ReadonlyArray<Given>
  /** The parser's first complaint, when it could not read the file. */
  readonly unread: O.Option<string>
}

/**
 * The package a file belongs to: its `package.json` name and its folder from the root, with no closing slash.
 *
 * @category models
 */
export interface PackageOf {
  readonly imports?: R.ReadonlyRecord<string, unknown>
  readonly isMakerSource?: (path: string) => boolean
  readonly name: string
  readonly root: string
}

/**
 * The steps that may follow the composer's annotation in a pipe and keep its identifier: measured, not assumed.
 *
 * @category constants
 */
export const keepsIdentifier: ReadonlyArray<string> = [
  "withConstructorDefault",
  "withDecodingDefault",
  "withDecodingDefaultKey",
  "withDecodingDefaultType",
  "withDecodingDefaultTypeKey",
  "annotateEncoded",
  "annotateKey",
  "withStatics",
  "toTaggedUnion",
  "brand"
]
