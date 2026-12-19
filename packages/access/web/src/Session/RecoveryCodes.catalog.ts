/**
 * The language of saving and replacing recovery codes.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * The words for replacing and saving recovery codes
 *
 * @see {@link RecoveryCodesCopy.Encoded} for the warnings and replacement instructions
 * @category models
 */
export const RecoveryCodesCopy = S.TaggedUnion({
  Title: {},
  OriginalTitle: {},
  ReplacedTitle: {},
  Save: {},
  Replace: {},
  Warning: {},
  Replacing: {},
  Refused: {},
  Password: {},
  Copy: {},
  Cancel: {},
  Done: {}
}).pipe($I.annotate("RecoveryCodesCopy", { description: "The words for replacing and saving recovery codes" }))
export type RecoveryCodesCopy = typeof RecoveryCodesCopy.Type
export declare namespace RecoveryCodesCopy {
  /**
   * The warnings and replacement instructions.
   *
   * @see {@link RecoveryCodesCopy} for the schema that checks the warnings and replacement instructions
   * @category models
   */
  export type Encoded = RecoveryCodesCopy
}

/**
 * Messages for each {@link RecoveryCodesCopy} case in the reader's language.
 *
 * @category constants
 */
export const recoveryCodesBook = {
  cases: RecoveryCodesCopy,
  en: {
    Title: "Recovery codes",
    OriginalTitle: "Save your recovery codes",
    ReplacedTitle: "Your new recovery codes",
    Save: "Keep these codes somewhere private. Each works once if you lose access to your authenticator.",
    Replace: "Replace recovery codes",
    Warning:
      "Replacing your recovery codes immediately invalidates all your old codes. Save the new ones before leaving.",
    Replacing: "Replacing recovery codes…",
    Refused: "Could not replace recovery codes. Confirm your identity and try again.",
    Password: "Current password",
    Copy: "Copy recovery codes",
    Cancel: "Cancel",
    Done: "Done"
  },
  es: {
    Title: modelEntry({
      text: "Códigos de recuperación",
      sourceHash: "36880d15c890670f1caeda5670c535e9caecdc8a25e53fcee50bea594a2b7cd2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    OriginalTitle: modelEntry({
      text: "Guarde sus códigos de recuperación",
      sourceHash: "816913b64fb0c9ca5239e5e4894bcb0a750acf4424cd2a5be01397da8259ea4d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ReplacedTitle: modelEntry({
      text: "Sus nuevos códigos de recuperación",
      sourceHash: "9ff4909efce6a4a7eb72fc8965c068755fde738dfaf9f924b7126788046571fd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Save: modelEntry({
      text: "Guarde estos códigos en un lugar privado. Cada uno funciona una sola vez si pierde el acceso a su autenticador.",
      sourceHash: "cf06f849594fe1d37664d92c51d78d56093c58f8de83a3c6a839f4234c7b83a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Replace: modelEntry({
      text: "Reemplazar códigos de recuperación",
      sourceHash: "f203d58751e75a590359ad8592462b873083edaedda182ed909f936dee656fd9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Warning: modelEntry({
      text: "Al reemplazar sus códigos de recuperación, todos sus códigos anteriores quedarán invalidados de inmediato. Guarde los nuevos antes de salir.",
      sourceHash: "39229e1d26373c17981d03765a8fbf8d3c2083cda0abfadcd56f9f0550c3e21d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Replacing: modelEntry({
      text: "Reemplazando códigos de recuperación…",
      sourceHash: "0557abc52c7736ed7875262b746fa5063757fe4f979470bc735737ddfd7baf49",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Refused: modelEntry({
      text: "No se pudieron reemplazar los códigos de recuperación. Confirme su identidad e inténtelo de nuevo.",
      sourceHash: "e3a93c3344f5aa6ad498e6006d037753b88508d29df007b29d9d32e26e3c9561",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Password: modelEntry({
      text: "Contraseña actual",
      sourceHash: "72ed2bd767cef62711f4293e17fef76dfe2858fe169db0a6b5c757193d45aa0c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Copy: modelEntry({
      text: "Copiar códigos de recuperación",
      sourceHash: "1ed959fe4be6f7e942ff320549cce53b1c447ad6803ad06774041381ddbce5de",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Cancel: modelEntry({
      text: "Cancelar",
      sourceHash: "19766ed6ccb2f4a32778eed80d1928d2c87a18d7c275ccb163ec6709d3eb2e27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Done: modelEntry({
      text: "Listo",
      sourceHash: "11a6767d5674c7e45f7e00dc525762275b3a48491ad6045427d2609cc496c516",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof RecoveryCodesCopy>
