/**
 * What the Remove dialog says became of what a file imported.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * What became of what a file imported, said before the file is removed.
 *
 * @see {@link RemovalNote.Encoded} for the cases tagged `NothingImported` and `TakenBack` among others
 * @category models
 */
export const RemovalNote = S.TaggedUnion({
  NothingImported: {},
  StillImported: {},
  TakenBack: {},
  TakenBackInPart: {}
}).pipe(
  $I.annotate("RemovalNote", { description: "What became of what a file imported, said before the file is removed." })
)
export type RemovalNote = typeof RemovalNote.Type
export declare namespace RemovalNote {
  /**
   * The removal note before decoding.
   *
   * @see {@link RemovalNote} for the schema that checks the cases tagged `NothingImported` and `TakenBack` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "NothingImported" }
    | { readonly _tag: "StillImported" }
    | { readonly _tag: "TakenBack" }
    | { readonly _tag: "TakenBackInPart" }
}
/**
 * The Remove dialog's sentence for each note.
 *
 * @category constants
 */
export const removalNotes = {
  cases: RemovalNote,
  en: {
    NothingImported: "Nothing from it was imported, and the file itself is untouched.",
    StillImported: "The file itself is untouched.",
    TakenBack: "What it imported was taken back, and the file itself is untouched.",
    TakenBackInPart:
      "What it imported was taken back, except what had changed since: removing the file leaves that as it is. The file itself is untouched."
  },
  es: {
    NothingImported: modelEntry({
      text: "No se importó nada de él, y el archivo en sí queda intacto.",
      sourceHash: "6c0ea008184a9b12b42c3b0a298450c413491c51a2600be93d781e7e25951db6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-28",
      reviewed: false
    }),
    StillImported: modelEntry({
      text: "El archivo en sí queda intacto.",
      sourceHash: "814885705b60eed1dfb25d1688a7998e00f403f6262aee8940509ceb117efabf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-28",
      reviewed: false
    }),
    TakenBack: modelEntry({
      text: "Lo que importó se retiró, y el archivo en sí queda intacto.",
      sourceHash: "9e5e4331d5263413d0bba12ea287abedf0a3df4fc9f98c087b9bf9203d8a1e93",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-28",
      reviewed: false
    }),
    TakenBackInPart: modelEntry({
      text: "Lo que importó se retiró, excepto lo que había cambiado desde entonces: eliminar el archivo lo deja como está. El archivo en sí queda intacto.",
      sourceHash: "aad9aa7662be2cfac7fee3856a7d279b0ece33d6ae420fb0c9ddab32969bdd38",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-28",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof RemovalNote>
