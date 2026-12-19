/**
 * Labels and actions for the second step of signing in.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const SecondFactorText = LiteralKit([
  "AppCode",
  "RecoveryCode",
  "Trust",
  "Submit",
  "UseApp",
  "UseRecovery",
  "Unavailable"
]).pipe($I.annotate("SecondFactorText", { description: "Labels and actions for the second step of signing in" }))

/**
 * The {@link Book} of labels for the authenticator and recovery-code form.
 *
 * @category constants
 */
export const secondFactorBook = {
  cases: SecondFactorText,
  en: {
    AppCode: "Code from your authenticator",
    RecoveryCode: "Recovery code",
    Trust: "Trust this browser for 30 days",
    Submit: "Sign in",
    UseApp: "Use your authenticator app",
    UseRecovery: "Use a recovery code",
    Unavailable:
      "No supported second factor is available. Go back to sign in again or contact the person who runs this app."
  },
  es: {
    AppCode: modelEntry({
      text: "Código de su aplicación de autenticación",
      sourceHash: "b32a6a4a9b8895b85d1b0a383a28fca7fdfd4d15bf6761ad307257d4f62e4417",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RecoveryCode: modelEntry({
      text: "Código de recuperación",
      sourceHash: "5bda8302b5ecf4d357d2ee14f3cfb5eabd34c3d804c614042d45176cfa44bcdb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Trust: modelEntry({
      text: "Confiar en este navegador durante 30 días",
      sourceHash: "7add723502d063bf6a6113932354df71a013b7929a92a6611700c1a4c4b1c7f2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Submit: modelEntry({
      text: "Iniciar sesión",
      sourceHash: "bfd402b2f6f3812529b55596136d3a11c51616317e3b1cd999928e2d4eae7d3f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UseApp: modelEntry({
      text: "Use su aplicación de autenticación",
      sourceHash: "1a684ad004196717ba35e34d160b2e414c65a58e81153dab9377a27dcff46053",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UseRecovery: modelEntry({
      text: "Use un código de recuperación",
      sourceHash: "883b556c7c47fb91c2b4beccca5a3c309309940e9520f88fc023db9cb6ecd33a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unavailable: modelEntry({
      text: "No hay ningún segundo factor compatible disponible. Vuelva a iniciar sesión o póngase en contacto con la persona que administra esta aplicación.",
      sourceHash: "b9370caa7a10bec27e32e9be0fe1fd6be1fb805f046423b21945600eb97d8fa2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SecondFactorText>
