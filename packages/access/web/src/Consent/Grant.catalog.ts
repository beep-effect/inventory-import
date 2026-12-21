/**
 * The device and OAuth approval pages share the same permission and session controls.
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const GrantLabel = LiteralKit([
  "DeviceTitle",
  "ConsentTitle",
  "Account",
  "Organization",
  "Switch",
  "SwitchFailed",
  "Switching",
  "Missing",
  "Unreadable",
  "LoadFailed",
  "Retry",
  "Loading",
  "Saving",
  "Unsaved",
  "Code",
  "Hint",
  "Continue",
  "Approve",
  "Allow",
  "Deny",
  "Approved",
  "Denied",
  "Request",
  "Revoke",
  "Another",
  "Return",
  "AccountLoading",
  "AccountsFailed"
]).pipe($I.annotate("GrantLabel", { description: "Labels for the account, organization and approval controls" }))

/** A {@link Book} of approval labels in the reader's language.
 * @category constants
 */
export const grantBook = {
  cases: GrantLabel,
  en: {
    DeviceTitle: "Approve this device",
    ConsentTitle: "Allow access",
    Account: "Account",
    Organization: "Organization",
    Switch: "Switch account or organization",
    SwitchFailed: "Could not switch. Try again.",
    Switching: "Switching…",
    Missing: "Open the link from the application to review its request.",
    Unreadable: "This code could not be read. Check the code or request a new one.",
    LoadFailed: "The application could not be loaded. Try again.",
    Retry: "Try again",
    Loading: "Checking the request…",
    Saving: "Saving your choice…",
    Unsaved: "Your choice could not be saved. Try again.",
    Code: "User code",
    Hint: "Check the account before you continue. The code will be linked to it.",
    Continue: "Continue",
    Approve: "Approve",
    Allow: "Allow",
    Deny: "Deny",
    Approved: "The device can continue. Return to your device.",
    Denied: "The device was not approved.",
    Request: "Requests permission to read items in this organization.",
    Revoke: "You can revoke access later in Settings.",
    Another: "Enter another code",
    Return: "Returning to the application…",
    AccountLoading: "Loading accounts…",
    AccountsFailed: "Could not load accounts. Try again."
  },
  es: {
    DeviceTitle: modelEntry({
      text: "Apruebe este dispositivo",
      sourceHash: "d95a103aa998e2e34e96b37b4cca872fb759426715ae2e157dbb754fa1e57e08",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ConsentTitle: modelEntry({
      text: "Permitir el acceso",
      sourceHash: "e87c3e4e43160f9db147eab2bedb872fcf7d181ea81f20b3352f099908bca291",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Account: modelEntry({
      text: "Cuenta",
      sourceHash: "7e1b0d5641f2640ce9a953ec231eea2c27a2a7633f7d3c273e5735e2b30c10b7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Organization: modelEntry({
      text: "Organización",
      sourceHash: "d764d42592fc968709b4c6c25c6e6b77919295dfce2c57ead02bedac5ddb3218",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Switch: modelEntry({
      text: "Cambie de cuenta u organización",
      sourceHash: "ca349401368ca80bc0e2c62abd4d9a6ab35501b73fea24a1579bb6f0e47b51b6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SwitchFailed: modelEntry({
      text: "No se pudo cambiar. Vuelva a intentarlo.",
      sourceHash: "c69be1a8d1da3e060c0f7024326e10a3e95d77f7223455bc3f052415a34a451f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Switching: modelEntry({
      text: "Cambiando…",
      sourceHash: "b7b9fbf8df2858176c3a395b6723fb47699343cf3c1d929ebe7c8ab9193253f4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Missing: modelEntry({
      text: "Abra el enlace desde la aplicación para revisar su solicitud.",
      sourceHash: "95063b55cbb0f30b7c35d2a4f2f49fd221d9f6e41fd4abaa14395301e343b790",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unreadable: modelEntry({
      text: "No se pudo leer este código. Compruebe el código o solicite uno nuevo.",
      sourceHash: "95eb55204b67f2389e7e327102fc2ad5760d4dc6fe6fca1447c1ad3a314c86bf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoadFailed: modelEntry({
      text: "No se pudo cargar la aplicación. Vuelva a intentarlo.",
      sourceHash: "69f4ceccbdb53cdd5aefcecd3eb878fa12af6687f1726586825e70aa0edcfc26",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Vuelva a intentarlo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Revisando la solicitud…",
      sourceHash: "c55f3c1666cbaddb08094fa1d1a6477e0ce7c816d0aa005aeea78161a8dc6c42",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Saving: modelEntry({
      text: "Guardando su elección…",
      sourceHash: "d09f3047c88d8f423a285181ae5f8305b7553e43eea35bfbf16326d89ea81861",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unsaved: modelEntry({
      text: "No se pudo guardar su elección. Inténtelo de nuevo.",
      sourceHash: "15cccd7b9892d7365da200a8fa82e0648d8b919242f2313192fdfa4d62c64fbf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Code: modelEntry({
      text: "Código de usuario",
      sourceHash: "3a7f2e606d5793649432ee006b5f509c6511f0389487026fa4450c9f39fede76",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Hint: modelEntry({
      text: "Compruebe la cuenta antes de continuar. El código se vinculará a ella.",
      sourceHash: "83a3c574f272cd67c807e8e38fd3bab2b26fbd83885c04017ba82dcd4571a653",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Continue: modelEntry({
      text: "Continuar",
      sourceHash: "31fbef162594de01bab0cd525c51f74de7bcb15063029fa1a54b2cf5944c80d8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Approve: modelEntry({
      text: "Aprobar",
      sourceHash: "6007acbe30b2cd98703e83350ea665c06009fcd51f26dd73b309294235f45f21",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Allow: modelEntry({
      text: "Permitir",
      sourceHash: "e213c161d5cefa520c8dd4155c9569076d9a40406111465136a6f1b207045761",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Deny: modelEntry({
      text: "Denegar",
      sourceHash: "05a2d7332eb9d8bf164487c743a2e93c21b16bb2061a93e3ee2ceb508eadb753",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Approved: modelEntry({
      text: "El dispositivo puede continuar. Regrese a su dispositivo.",
      sourceHash: "81c2b14f092d8a9f05d29eb7b1d31476168d92d795b79bec91a4d51f602ba091",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Denied: modelEntry({
      text: "El dispositivo no fue aprobado.",
      sourceHash: "1e8574c07f0b1b39cb9cb3dd6d11e2a098c77fd4e28a16a8f90c49062e8189af",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Request: modelEntry({
      text: "Solicita permiso para leer artículos de esta organización.",
      sourceHash: "5b655287c05fb3fcfffe05d1fb540505f8b635de238fd546a9ec7cce2311083a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Revoke: modelEntry({
      text: "Puede revocar el acceso más adelante en Configuración.",
      sourceHash: "49a8f19f3c30696f01e0e8c49fa306c022f35bd79021eaa54db028a589cbf754",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Another: modelEntry({
      text: "Introduzca otro código",
      sourceHash: "b449aaca744e052938cb08fc807fc8e687561592ebf17f0f496b2552e1686dc1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Return: modelEntry({
      text: "Regresando a la aplicación…",
      sourceHash: "5aeefc051d3d9e07b9ee917fe3cfb8f6ad258839543121d3a36791c6eeaaf3cc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AccountLoading: modelEntry({
      text: "Cargando cuentas…",
      sourceHash: "2494bdb5bc4682969afd9049a82d9824e167ff4818b9830079b3291156651c3a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AccountsFailed: modelEntry({
      text: "No se pudieron cargar las cuentas. Inténtelo de nuevo.",
      sourceHash: "3a868ac5e5130b1fb69bed9dfcbb98e4e4ca83f8f87cb07e1a7b163607a74262",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof GrantLabel>
