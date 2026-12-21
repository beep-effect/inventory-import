/**
 * Wording for the invitation link dialog. The same receipt protects both known and unknown addresses.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const DemoLinkLabel = LiteralKit([
  "DemoLink",
  "DemoInstructions",
  "DemoAddress",
  "DemoInvalid",
  "DemoFailed",
  "DemoPending",
  "DemoSend",
  "DemoSent",
  "DemoCancel",
  "DemoDone"
]).pipe($I.annotate("DemoLinkLabel", { description: "The words for requesting a demo sign-in link" }))

/**
 * The {@link Book} of instructions and outcomes for requesting another invitation link.
 *
 * @category constants
 */
export const demoLinkBook = {
  cases: DemoLinkLabel,
  en: {
    DemoLink: "Email me a sign-in link",
    DemoInstructions: "Use the email address where you received your invitation.",
    DemoAddress: "Email address",
    DemoInvalid: "Enter a valid email address.",
    DemoFailed: "We couldn't accept the request. Wait a moment and try again.",
    DemoPending: "Requesting link…",
    DemoSend: "Send sign-in link",
    DemoSent: "If that address can sign in with a link, we'll send one. Check your email.",
    DemoCancel: "Cancel",
    DemoDone: "Done"
  },
  es: {
    DemoLink: modelEntry({
      text: "Envíeme un enlace para iniciar sesión",
      sourceHash: "91fbfebf41d86a8cf0fdb722cab05de0c76b52a5ebe2bbfd7f6ec227d34ffbac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoInstructions: modelEntry({
      text: "Use la dirección de correo electrónico donde recibió su invitación.",
      sourceHash: "9da338066bc6e715ae584f4de367a46b2912b7ee175c155d4d25fbd4177dc1e6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoAddress: modelEntry({
      text: "Correo electrónico",
      sourceHash: "f2488fd4ef4adbc6ac61300083f2c33980e48bb4bbf3c540ad760d61fc36f420",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoInvalid: modelEntry({
      text: "Introduzca una dirección de correo electrónico válida.",
      sourceHash: "8a966af884a06484aad2032a003c8bb514b24890ef0e2e917a8e0a4df0858def",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoFailed: modelEntry({
      text: "No pudimos procesar la solicitud. Espere un momento e inténtelo de nuevo.",
      sourceHash: "72ed74c90fa19c72c4a6080fd70dba4d18431855c73262b666a0e4389af2bb77",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoPending: modelEntry({
      text: "Solicitando enlace…",
      sourceHash: "3d0ec67bfabf92e09f78e2e97a82bb36641fd9e8620767ecc1ffd664d080fc6f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoSend: modelEntry({
      text: "Enviar enlace para iniciar sesión",
      sourceHash: "b1402b67ed131633936dae04d75655198e0b2511ee91c515df2d86b89ea36387",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoSent: modelEntry({
      text: "Si esa dirección puede iniciar sesión con un enlace, le enviaremos uno. Revise su correo electrónico.",
      sourceHash: "3b6c7a85a7b930183ddac8129fb75707e8ea67bb435c6f4f00dab85bb43f7b71",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoCancel: modelEntry({
      text: "Cancelar",
      sourceHash: "19766ed6ccb2f4a32778eed80d1928d2c87a18d7c275ccb163ec6709d3eb2e27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    DemoDone: modelEntry({
      text: "Listo",
      sourceHash: "11a6767d5674c7e45f7e00dc525762275b3a48491ad6045427d2609cc496c516",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof DemoLinkLabel>
