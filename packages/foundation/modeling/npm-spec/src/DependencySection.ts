/**
 * The dependency-section vocabulary: manifest field names and short dependency kinds, with bidirectional mapping.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The short dependency kind: which dependency map an entry came from, named the way consumers branch on it.
 *
 * **Example** (Decode a short dependency kind)
 *
 * ```ts
 * import { DependencyKind } from "@beep/npm-spec/DependencySection"
 *
 * void DependencyKind.decodeUnknownEffect("Dev")
 * ```
 *
 * @see {@link DependencyKind.Encoded} for the input alternatives including `"Prod"` and `"Dev"`
 * @category models
 */
export const DependencyKind = LiteralKit(["Prod", "Dev", "Peer", "Optional"]).pipe(
  $I.annotate("DependencyKind", {
    description:
      "The short dependency kind: which dependency map an entry came from, named the way consumers branch on it."
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type DependencyKind = typeof DependencyKind.Type
export declare namespace DependencyKind {
  /**
   * `DependencyKind` as it is encoded.
   *
   * @see {@link DependencyKind} for the schema that distinguishes the cases including `"Prod"` and `"Dev"`
   * @category models
   */
  export type Encoded = "Prod" | "Dev" | "Peer" | "Optional"
}

/**
 * The manifest field name a dependency is declared under, matching the `package.json` / `package-lock.json` key exactly.
 *
 * **Example** (Decode a manifest dependency field)
 *
 * ```ts
 * import { DependencyField } from "@beep/npm-spec/DependencySection"
 *
 * void DependencyField.decodeUnknownEffect("peerDependencies")
 * ```
 *
 * @see {@link DependencyField.Encoded} for the input alternatives including `"dependencies"` and `"devDependencies"`
 * @category models
 */
// literal-case: package.json and lockfile specification dependency field names
export const DependencyField = LiteralKit([
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies"
]).pipe(
  $I.annotate("DependencyField", {
    description:
      "The manifest field name a dependency is declared under, matching the `package.json` / `package-lock.json` key exactly."
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type DependencyField = typeof DependencyField.Type
export declare namespace DependencyField {
  /**
   * `DependencyField` as it is encoded.
   *
   * @see {@link DependencyField} for the schema that distinguishes the cases including `"dependencies"` and `"devDependencies"`
   * @category models
   */
  export type Encoded = "dependencies" | "devDependencies" | "peerDependencies" | "optionalDependencies"
}

const KIND_TO_FIELD = {
  Prod: "dependencies",
  Dev: "devDependencies",
  Peer: "peerDependencies",
  Optional: "optionalDependencies"
} as const satisfies Record<DependencyKind, DependencyField>

const FIELD_TO_KIND_DERIVED_SO_THE_MAPPING_IS_WRITTEN_ONCE = {
  [KIND_TO_FIELD.Prod]: "Prod",
  [KIND_TO_FIELD.Dev]: "Dev",
  [KIND_TO_FIELD.Peer]: "Peer",
  [KIND_TO_FIELD.Optional]: "Optional"
} satisfies Record<DependencyField, DependencyKind>

/**
 * The dependency-section vocabulary and bidirectional mapping between short kinds and manifest field names.
 *
 * **Example** (Map between dependency kinds and fields)
 *
 * ```ts
 * import { DependencySection } from "@beep/npm-spec/DependencySection"
 *
 * DependencySection.fieldOf("Prod")
 * DependencySection.kindOf("optionalDependencies")
 * ```
 *
 * @category converting
 */
export abstract class DependencySection {
  /**
   * The short-kind literal schema (`Prod`, `Dev`, `Peer`, `Optional`).
   *
   * **Example** (Validate a short dependency kind)
   *
   * ```ts
   * import { DependencySection } from "@beep/npm-spec/DependencySection"
   *
   * DependencySection.Kind.is("Optional")
   * ```
   *
   * @category models
   */
  static readonly Kind = DependencyKind

  /**
   * The manifest field-name literal schema (`dependencies` through `optionalDependencies`).
   *
   * **Example** (Validate a manifest dependency field)
   *
   * ```ts
   * import { DependencySection } from "@beep/npm-spec/DependencySection"
   *
   * DependencySection.Field.is("devDependencies")
   * ```
   *
   * @category models
   */
  static readonly Field = DependencyField

  /**
   * The manifest field name a kind is declared under.
   *
   * **Example** (Find the field for a dependency kind)
   *
   * ```ts
   * import { DependencySection } from "@beep/npm-spec/DependencySection"
   *
   * DependencySection.fieldOf("Peer")
   * ```
   *
   * @category converting
   */
  static readonly fieldOf = (kind: DependencyKind): DependencyField => KIND_TO_FIELD[kind]

  /**
   * The short kind for a manifest field name.
   *
   * **Example** (Find the kind for a manifest field)
   *
   * ```ts
   * import { DependencySection } from "@beep/npm-spec/DependencySection"
   *
   * DependencySection.kindOf("dependencies")
   * ```
   *
   * @category converting
   */
  static readonly kindOf = (field: DependencyField): DependencyKind =>
    FIELD_TO_KIND_DERIVED_SO_THE_MAPPING_IS_WRITTEN_ONCE[field]
}
