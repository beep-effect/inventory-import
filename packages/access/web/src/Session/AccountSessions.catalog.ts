/**
 * Words for the devices signed in to this account.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

const Device = S.String.annotateKey({ description: "The device named in the session list" })
const Time = S.String.annotateKey({ description: "A date and time formatted for the reader" })

/**
 * What the sessions list says
 *
 * @see {@link AccountSessionsCopy.Encoded} for the device labels and session actions
 * @category models
 */
export const AccountSessionsCopy = S.TaggedUnion({
  Title: {},
  Loading: {},
  Empty: {},
  LoadFailed: {},
  Retry: {},
  UnknownDevice: {},
  BrowserAndPlatform: {
    browser: S.String.annotateKey({ description: "The browser reported by this session" }),
    platform: S.String.annotateKey({ description: "The platform reported by this session" })
  },
  Current: {},
  Updated: { time: Time },
  Expires: { time: Time },
  Remove: {},
  Removing: {},
  Confirm: { device: Device },
  Consequence: {},
  ConsequenceHere: {},
  Cancel: {},
  Removed: {},
  RemoveFailed: {}
}).pipe($I.annotate("AccountSessionsCopy", { description: "What the sessions list says" }))

export type AccountSessionsCopy = typeof AccountSessionsCopy.Type

export declare namespace AccountSessionsCopy {
  /**
   * The device labels and session actions.
   *
   * @see {@link AccountSessionsCopy} for the schema that checks the device labels and session actions
   * @category models
   */
  export type Encoded = AccountSessionsCopy
}

/** The sessions list sentences for {@link AccountSessionsCopy}. @category constants */
export const accountSessionsBook = {
  cases: AccountSessionsCopy,
  en: {
    Title: "Active sessions",
    Loading: "Loading sessions…",
    Empty: "No active sessions.",
    LoadFailed: "Sessions could not be loaded. Try again.",
    Retry: "Try again",
    UnknownDevice: "Unknown device",
    BrowserAndPlatform: "{$browser} on {$platform}",
    Current: "Current session",
    Updated: "Last updated {$time}",
    Expires: "Expires {$time}",
    Remove: "Sign out",
    Removing: "Signing out…",
    Confirm: "Sign out of {$device}?",
    Consequence: "This ends the selected session on that device.",
    ConsequenceHere: "This signs you out of all accounts on this browser.",
    Cancel: "Cancel",
    Removed: "Session signed out.",
    RemoveFailed: "The session could not be signed out. Try again."
  },
  es: {
    Title: modelEntry({
      text: "Sesiones activas",
      sourceHash: "61ad990902e7bc3283e690b745691ca7f951434b6e6b3e7329d19f6ee02fac27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando sesiones…",
      sourceHash: "c4141f554a0c31467abf841062446815018afb72f4745935c0debf3b7bf32aef",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "No hay sesiones activas.",
      sourceHash: "6f064eb97cfd346e5d3b8ef5da4b4abb90c5c024ac2108ee16637426fc27d5a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoadFailed: modelEntry({
      text: "No se pudieron cargar las sesiones. Inténtelo de nuevo.",
      sourceHash: "aaa7d0938fc8a3b0fe8ac85ac37389c9ff9ffc854d64f1573b2a620b6655b3bc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Inténtelo de nuevo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UnknownDevice: modelEntry({
      text: "Dispositivo desconocido",
      sourceHash: "06c4a77e4b3ef024e833bae8e5f434b45784c592d1b49daf0cb2309bf41fa0ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    BrowserAndPlatform: modelEntry({
      text: "{$browser} en {$platform}",
      sourceHash: "e5f04a68ad3ca5a815bc164c830f12890fb9c0ff4576b036168ca54c426c0be0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Current: modelEntry({
      text: "Sesión actual",
      sourceHash: "a32789d2b53dc7045fed0ffa22d3b3ef118260c1baff47f5229d1c80634f639a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Updated: modelEntry({
      text: "Última actualización: {$time}",
      sourceHash: "d657d6f717d1b960c62d6e5cbc585cbb9b8a62d6f97f6f68c4f3804ea1303334",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Expires: modelEntry({
      text: "Caduca {$time}",
      sourceHash: "ee54a8d13feb171d7f0de8c2e4a1493eba7cc1ba36059db84f8137a4b57276b5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Remove: modelEntry({
      text: "Cerrar sesión",
      sourceHash: "48f0d3d397d49f135f116d947a805b49f084f637154a8e9913e7233a11dc16a0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Removing: modelEntry({
      text: "Cerrando sesión…",
      sourceHash: "08c6bd357b7d7b819903c4d32cf8875a2f8bb02dd2e85aa7602e3d82d4f69c45",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Confirm: modelEntry({
      text: "¿Cerrar sesión en {$device}?",
      sourceHash: "8ebcb9b74e0ef0bfd9f6ee11b6505ae71e2cad12664612601f306ba9a8aa88ac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Consequence: modelEntry({
      text: "Esto finaliza la sesión seleccionada en ese dispositivo.",
      sourceHash: "798863d0ca124c9bbdc5d9c9783f22690403a1d91201fa503fbcfcdba5823bcb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ConsequenceHere: modelEntry({
      text: "Esto cierra la sesión de todas las cuentas de este navegador.",
      sourceHash: "73209bdf130082ed7b40af67b94562e43a4e2c3d953824048d19cbb93ff70b48",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Cancel: modelEntry({
      text: "Cancelar",
      sourceHash: "19766ed6ccb2f4a32778eed80d1928d2c87a18d7c275ccb163ec6709d3eb2e27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Removed: modelEntry({
      text: "Sesión cerrada.",
      sourceHash: "f1d7b0a8cb0bfd56fb314b18964108a43a84de991ffe8e7f62b029466d5f1c89",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RemoveFailed: modelEntry({
      text: "No se pudo cerrar la sesión. Inténtelo de nuevo.",
      sourceHash: "096d042f20c3ff5122c83cfa51d51e94acfbf42a362acdfb0813d6962c555865",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof AccountSessionsCopy>
