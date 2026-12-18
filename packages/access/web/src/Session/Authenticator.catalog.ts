/**
 * The language of authenticator enrollment, status and copying its one-time setup material.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * The words of authenticator enrollment
 *
 * @see {@link AuthenticatorCopy.Encoded} for the setup instructions and enrollment messages
 * @category models
 */
export const AuthenticatorCopy = S.TaggedUnion({
  Title: {},
  Description: {},
  Loading: {},
  Sending: {},
  LoadFailed: {},
  Retry: {},
  Enabled: {},
  Start: {},
  Password: {},
  SetUp: {},
  EmailLine: {},
  EmailUnavailable: {},
  SendCode: {},
  ResendCode: {},
  EmailCode: {},
  EmailRefused: {},
  PasswordRefused: {},
  TotpRefused: {},
  Scan: {},
  ManualKey: {},
  SetupUnavailable: {},
  CopyKey: {},
  Copied: {},
  CopyFailed: {},
  TotpCode: {},
  Activate: {},
  Enabling: {},
  Saving: {},
  Cancel: {}
}).pipe($I.annotate("AuthenticatorCopy", { description: "The words of authenticator enrollment" }))
export type AuthenticatorCopy = typeof AuthenticatorCopy.Type
export declare namespace AuthenticatorCopy {
  /**
   * The setup instructions and enrollment messages.
   *
   * @see {@link AuthenticatorCopy} for the schema that checks the setup instructions and enrollment messages
   * @category models
   */
  export type Encoded = AuthenticatorCopy
}

/**
 * Authenticator enrollment messages for {@link AuthenticatorCopy} in the reader's language.
 * Each language in the {@link Book} supplies wording for the same messages.
 *
 * @category constants
 */
export const authenticatorBook = {
  cases: AuthenticatorCopy,
  en: {
    Title: "Authenticator app",
    Description: "Use your authenticator app for a second sign-in step.",
    Loading: "Loading authenticator settings…",
    Sending: "Sending a confirmation code…",
    LoadFailed: "Could not load authenticator settings.",
    Retry: "Try again",
    Enabled: "Your authenticator is enabled. If you lose it, sign in with a recovery code.",
    Start: "Set up authenticator",
    Password: "Current password",
    SetUp: "Continue to setup",
    EmailLine: "We’ll send a confirmation code to this address.",
    EmailUnavailable: "Email confirmation is unavailable on this site.",
    SendCode: "Send confirmation code",
    ResendCode: "Send another code",
    EmailCode: "Email confirmation code",
    EmailRefused: "Could not confirm your email. Request a new code or try entering the latest code again.",
    PasswordRefused: "Could not confirm your password. Check it and try again.",
    TotpRefused: "Could not verify that code. Enter the newest code from your authenticator app.",
    Scan: "Scan this QR code with your authenticator app.",
    ManualKey: "Can’t scan it? Enter this setup key in your authenticator app.",
    SetupUnavailable: "Could not read the setup key. Cancel and start setup again.",
    CopyKey: "Copy setup key",
    Copied: "Copied to clipboard.",
    CopyFailed: "Could not copy. Select and copy the text instead.",
    TotpCode: "Code from your authenticator",
    Activate: "Activate authenticator",
    Enabling: "Preparing authenticator setup…",
    Saving: "Verifying your code…",
    Cancel: "Cancel"
  },
  es: {
    Title: modelEntry({
      text: "Aplicación de autenticación",
      sourceHash: "09a12ace273fb7ba76af5dd513cbfcee8ac8cb1d6f01efb4ae3d7f97231d8c41",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Description: modelEntry({
      text: "Utilice su aplicación de autenticación para un segundo paso de inicio de sesión.",
      sourceHash: "121ddd0ab0e422fb5a55230870733c702bb68436aff3c9b8702230904445d70c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando la configuración del autenticador…",
      sourceHash: "2cc425885e90e1baaf56609e7169abc0fb03be57fd220f31d1429cf2c2601d36",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Sending: modelEntry({
      text: "Enviando un código de confirmación…",
      sourceHash: "5351726fce96c8846b455c4a2406a855f1f84bb44300705dfd085e8d700979a1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoadFailed: modelEntry({
      text: "No se pudo cargar la configuración del autenticador.",
      sourceHash: "ebd2562cfaeca9984b38afe5db5f103b98461e1add3d41ee2a39ada1651d20f7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Reintentar",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Enabled: modelEntry({
      text: "Su autenticador está habilitado. Si lo pierde, inicie sesión con un código de recuperación.",
      sourceHash: "f8a4e53e5c8a199eef8b63db4f29a30b869368644c814234c4578c13efe81c41",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Start: modelEntry({
      text: "Configurar autenticador",
      sourceHash: "334d116a6c0c4f6b3fe11717110174b248049d269b76fecac5c20bd330af7231",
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
    SetUp: modelEntry({
      text: "Continuar con la configuración",
      sourceHash: "ba01f57ca09b3690a330f0846dc2d46a6a81965d4d4e86587025613647cd1ecb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailLine: modelEntry({
      text: "Enviaremos un código de confirmación a esta dirección.",
      sourceHash: "648736011275415e1c0bc65952de8df337b5b85d0c7acede2172ef603723efab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailUnavailable: modelEntry({
      text: "La confirmación por correo electrónico no está disponible en este sitio.",
      sourceHash: "de88c6bc1fd95d532cdbbf7861f366b1c6c51206db61177d076c41b275856c8c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SendCode: modelEntry({
      text: "Enviar código de confirmación",
      sourceHash: "c3c5cd24e0f06ab467270496b7f83d87c486fb299c48475af169eca486144ac7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ResendCode: modelEntry({
      text: "Enviar otro código",
      sourceHash: "3b9b97d9a5b160a953fedd3ea9b34753f3ca66f3442fe917daa46a49982143be",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailCode: modelEntry({
      text: "Código de confirmación por correo electrónico",
      sourceHash: "effd19dd61e90660ba9a8bd6d9d5c1be36d017f68099f26b22b3de66e8595574",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailRefused: modelEntry({
      text: "No se pudo confirmar su correo electrónico. Solicite un nuevo código o vuelva a introducir el código más reciente.",
      sourceHash: "f87d5d884e1435be2077e5030a15215d6b427cc87a28b90f42d044095c0fbaac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    PasswordRefused: modelEntry({
      text: "No se pudo confirmar su contraseña. Compruébela e inténtelo de nuevo.",
      sourceHash: "9350fd813a5664db2efdbba2cdd2a4f5fdb5e4ee7bf7d8d00b241b50d265a0ad",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TotpRefused: modelEntry({
      text: "No se pudo verificar ese código. Introduzca el código más reciente de su aplicación de autenticación.",
      sourceHash: "09cdf3dcffc9108bdee30e2900f4f00aa44736f8297ef2a25bc654ecddeca858",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Scan: modelEntry({
      text: "Escanee este código QR con su aplicación de autenticación.",
      sourceHash: "e44a823494f259fdee6fa36f0474cbd386dd325e1ef4fcde3bcdb0e9886d3d4a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ManualKey: modelEntry({
      text: "¿No puede escanearlo? Introduzca esta clave de configuración en su aplicación de autenticación.",
      sourceHash: "9c6249b197a396a308714a5be758bb3b830ac2802ab498a8d28d820738c00c89",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SetupUnavailable: modelEntry({
      text: "No se pudo leer la clave de configuración. Cancele e inicie la configuración de nuevo.",
      sourceHash: "3982ae0a50a3dfdb165f61f95d5f8ca378b3dec189bbf730a7bb79d3930aeaa3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CopyKey: modelEntry({
      text: "Copiar clave de configuración",
      sourceHash: "44ea66fd790ec93047472ca99765145e1b0448d70d5734fd94e30887f3424691",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Copied: modelEntry({
      text: "Copiado al portapapeles.",
      sourceHash: "af09632242f33f4a3ad7dacccbb3656c17723fcb5dfa2d5ce0a8fed45ec577ae",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CopyFailed: modelEntry({
      text: "No se pudo copiar. Seleccione y copie el texto manualmente.",
      sourceHash: "d5ec6f9261e7641e1cf306dde2a3520d184d2a2725893ea7dc8115c5266c98f9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TotpCode: modelEntry({
      text: "Código de su aplicación de autenticación",
      sourceHash: "b32a6a4a9b8895b85d1b0a383a28fca7fdfd4d15bf6761ad307257d4f62e4417",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Activate: modelEntry({
      text: "Activar aplicación de autenticación",
      sourceHash: "d0b8e394c3047120de6dd9311e5c93c64dcad0018ae648c63535461568a3d2ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Enabling: modelEntry({
      text: "Preparando la configuración de la aplicación de autenticación…",
      sourceHash: "acf99f6dd216adc76ea51020a00cbc0ac769ec4200e57874ff0f0055a5cb99ad",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Saving: modelEntry({
      text: "Verificando su código…",
      sourceHash: "167be0da48035409d2d0a698f860ef1ca58e9fc679dd7255338258dfe0b4f2da",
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
    })
  },
  "es-MX": {}
} satisfies Book<typeof AuthenticatorCopy>
