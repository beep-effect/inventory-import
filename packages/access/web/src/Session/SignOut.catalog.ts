/**
 * What the browser says when signing out would discard unsaved work.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * What the sign-out confirmation says
 *
 * @see {@link SignOutCopy.Encoded} for the confirmation message tags and their count arguments
 * @category models
 */
export const SignOutCopy = S.TaggedUnion({
  Title: {},
  Files: { count: S.Natural },
  Decisions: { count: S.Natural },
  Unavailable: {},
  Staying: {},
  Ask: {},
  Stay: {},
  Leave: {}
}).pipe($I.annotate("SignOutCopy", { description: "What the sign-out confirmation says" }))

export type SignOutCopy = typeof SignOutCopy.Type

export declare namespace SignOutCopy {
  /**
   * The confirmation messages and their count parameters on the wire.
   *
   * @see {@link SignOutCopy} for the schema that decodes these confirmation cases
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Title" }
    | { readonly _tag: "Files"; readonly count: number }
    | { readonly _tag: "Decisions"; readonly count: number }
    | { readonly _tag: "Unavailable" }
    | { readonly _tag: "Staying" }
    | { readonly _tag: "Ask" }
    | { readonly _tag: "Stay" }
    | { readonly _tag: "Leave" }
}

/**
 * The sign-out confirmation messages for {@link SignOutCopy}. This {@link Book} pairs the English
 * messages with their Spanish translations.
 * @category constants
 */
export const signOutBook = {
  cases: SignOutCopy,
  en: {
    Title: "Sign out and discard unsaved work?",
    Files:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} file not uploaded}}\n* {{{$count} files not uploaded}}",
    Decisions:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} decision not saved}}\n* {{{$count} decisions not saved}}",
    Unavailable:
      "This browser could not check for offline files. If there are any, they may stay on this device after you sign out.",
    Staying: "Offline files on this device could not be locked or removed. They will stay after you sign out.",
    Ask: "Sign out?",
    Stay: "Stay signed in",
    Leave: "Sign out of all accounts on this browser"
  },
  es: {
    Title: modelEntry({
      text: "¿Cerrar sesión y descartar el trabajo no guardado?",
      sourceHash: "b232c897a3953d4d87d996f02723185609c0e71e0a0bd5c6649e64b3f8d84a06",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Files: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} archivo no cargado}}\n* {{{$count} archivos no cargados}}",
      sourceHash: "354d1e90ac3dba94318a5591f88f5c8519c71f7a6a2538f3b0d08f6217907d7c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Decisions: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} decisión no guardada}}\n* {{{$count} decisiones no guardadas}}",
      sourceHash: "7be4639bbb3226ce30f21327c499d763bad71a6d67a1da79030abdf7512b76f2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unavailable: modelEntry({
      text: "Este navegador no pudo comprobar si hay archivos sin conexión. Si los hay, podrían permanecer en este dispositivo después de que cierre la sesión.",
      sourceHash: "e12e81469fb3af95e14802544bec78b44276e6e2268f49eb30889aaede15358b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Stay: modelEntry({
      text: "Mantener la sesión iniciada",
      sourceHash: "b0a1ca803387ac6ec0f2123f8ca09989ed21f441f2bdb7b62f87cda275837031",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Leave: modelEntry({
      text: "Cerrar sesión en todas las cuentas de este navegador",
      sourceHash: "e0d3e23cfa4ad3f2412aeeda356171bc5826eb19818f169d86552848329fd5cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Ask: modelEntry({
      text: "¿Cerrar sesión?",
      sourceHash: "c1c084addfcc4f9024f298752975ec818f44cc20e8488145850be452e1832c50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Staying: modelEntry({
      text: "Los archivos sin conexión de este dispositivo no se pudieron bloquear ni eliminar. Seguirán ahí después de que cierre la sesión.",
      sourceHash: "2245ee68edbdbbf1b652d54e6aa177ae92030bde96744df10e94033037975bfb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SignOutCopy>
