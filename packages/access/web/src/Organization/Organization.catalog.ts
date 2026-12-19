/**
 * Organization settings and DNS instructions.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const OrganizationText = LiteralKit([
  "Title",
  "Name",
  "Save",
  "Saving",
  "Saved",
  "RenameFailed",
  "Sso",
  "Loading",
  "LoadFailed",
  "Retry",
  "Add",
  "Details",
  "ProviderId",
  "IdHint",
  "Redirect",
  "Domain",
  "Issuer",
  "Authorization",
  "Token",
  "Keys",
  "UserInfo",
  "ClientId",
  "Secret",
  "Register",
  "Registering",
  "RegisterFailed",
  "Added",
  "Dns",
  "Host",
  "Value",
  "CopyHost",
  "CopyValue",
  "Verified",
  "Show",
  "Asking",
  "Missing",
  "Verify",
  "Checking",
  "Failed",
  "Refresh"
]).pipe($I.annotate("OrganizationText", { description: "Organization name and single sign-on settings" }))

/** The {@link Book} of words shown to members and administrators.
 * @category constants
 */
export const organizationBook = {
  cases: OrganizationText,
  en: {
    Title: "Organization",
    Name: "Organization name",
    Save: "Save name",
    Saving: "Saving…",
    Saved: "Name saved.",
    RenameFailed: "We couldn’t save this name. Check your access and try again.",
    Sso: "Single sign-on",
    Loading: "Loading connections…",
    LoadFailed: "We couldn’t load your connections. Try again.",
    Retry: "Try again",
    Add: "Add an OpenID Connect provider",
    Details: "Use the HTTPS addresses from your provider’s OpenID configuration.",
    ProviderId: "Connection ID",
    IdHint: "Use up to 44 lowercase letters, digits or hyphens. Use this ID in the redirect URL below.",
    Redirect: "Redirect URL",
    Domain: "Work email domain",
    Issuer: "Issuer URL",
    Authorization: "Authorization endpoint",
    Token: "Token endpoint",
    Keys: "Signing keys URL (JWKS)",
    UserInfo: "User info endpoint",
    ClientId: "Client ID",
    Secret: "Client secret",
    Register: "Add connection",
    Registering: "Adding connection…",
    RegisterFailed:
      "We couldn’t add this connection. Check the addresses and credentials, then try a unique connection ID.",
    Added: "Connection added. Verify its domain to enable sign-in.",
    Dns: "Add this TXT record in your domain’s DNS settings. When the record is public, verify the domain.",
    Host: "Record name",
    Value: "TXT value",
    CopyHost: "Copy name",
    CopyValue: "Copy value",
    Verified: "Domain verified",
    Show: "Show DNS record",
    Asking: "Getting DNS record…",
    Missing: "We couldn’t get the DNS record. Try again.",
    Verify: "Verify domain",
    Checking: "Verifying…",
    Failed: "We couldn’t verify the domain. Check the record and allow time for DNS changes, then try again.",
    Refresh: "Refresh DNS record"
  },
  es: {
    Title: modelEntry({
      text: "Organización",
      sourceHash: "d764d42592fc968709b4c6c25c6e6b77919295dfce2c57ead02bedac5ddb3218",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Name: modelEntry({
      text: "Nombre de la organización",
      sourceHash: "9a807d52ba21603eed8114507b12c323ffe5881eaeb790904246e9a90f992661",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Save: modelEntry({
      text: "Guardar nombre",
      sourceHash: "b7297226fd1f468119a6dee837d0ad0afaa04b35d25f3a4c525de6ae8f9e93b1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Saving: modelEntry({
      text: "Guardando…",
      sourceHash: "23e39291d6135814ed7c936e278974544b0df5fbf0eb0427b6700979b7472a93",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Saved: modelEntry({
      text: "Nombre guardado.",
      sourceHash: "555c2551ec77a07e9e02e6f5d6e4f01003d1576ea9869860052130008c732bf9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RenameFailed: modelEntry({
      text: "No pudimos guardar este nombre. Compruebe su acceso e inténtelo de nuevo.",
      sourceHash: "b49362f95a9ce45fdbc01bc7ab015fa529212742d53f98021e9492f2a006e167",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Sso: modelEntry({
      text: "Inicio de sesión único",
      sourceHash: "3bc44ac28dcdb64ebf7f94c3214134994fcd519ede5ebe52297775a2ef44a506",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando conexiones…",
      sourceHash: "8aa3f4352701fb52dc7ea69beef11172aaedbab6f324b005014092d17590c40a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoadFailed: modelEntry({
      text: "No pudimos cargar sus conexiones. Vuelva a intentarlo.",
      sourceHash: "3f74569873f30f51f103c3d89ed8f17b26b07e2915601da0097f2caa97d32a43",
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
    Add: modelEntry({
      text: "Añada un proveedor de OpenID Connect",
      sourceHash: "f4afc8948f85a3a70ed38697ab7ff2bc9978879b2c5e1d3222a1a5b3d181212d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Details: modelEntry({
      text: "Use las direcciones HTTPS de la configuración de OpenID de su proveedor.",
      sourceHash: "5315ef8a40ef3187e8c7e94419a98abf2c444616ca9ff0a6f817d0095dc013a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ProviderId: modelEntry({
      text: "ID de conexión",
      sourceHash: "f8ca8ad99b78ad5dd1bd6cab623573c72ddcb7d49f94809e5c9d5dadd1767d3b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    IdHint: modelEntry({
      text: "Use hasta 44 letras minúsculas, dígitos o guiones. Use este ID en la URL de redirección que aparece a continuación.",
      sourceHash: "00fb9a85ccc3e0870cc4cc902a2e4e92d77f95cd90df28c44f2f30f9b094f523",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Redirect: modelEntry({
      text: "URL de redirección",
      sourceHash: "35e461926e664fb3f30964c6da70040dd3a5d850c8e61ba8264036978ae6d083",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Domain: modelEntry({
      text: "Dominio de correo electrónico de trabajo",
      sourceHash: "c778d1fc87ce6d91d88921bbba4034bd712978c49a409080e4533f6d3e41a6a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Issuer: modelEntry({
      text: "URL del emisor",
      sourceHash: "4d03ba8a838fb2de35c5c4bf1d9fe007984943f6a9715ec1a0c50a8b5ee6ffcb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Authorization: modelEntry({
      text: "Punto de conexión de autorización",
      sourceHash: "91ef8dd96110c18382b625642c5757d14157bcdc5b6513ef1b183adb4061625e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Token: modelEntry({
      text: "Punto de conexión de token",
      sourceHash: "f60f44154acbc444292f4247b35e31479f6c59dc8c50a89f4f3bc38d47588fc9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Keys: modelEntry({
      text: "URL de las claves de firma (JWKS)",
      sourceHash: "2f163cf443eff91eff62b3a27528a1119024b0405453db1656357da442ef33a5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UserInfo: modelEntry({
      text: "Punto de conexión de información del usuario",
      sourceHash: "2e4992dead4f25368ee7dbe230dbcd64f7a9ad23929ff4b5adb95599773d4f31",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ClientId: modelEntry({
      text: "ID de cliente",
      sourceHash: "8726db013948f0703807f17d23ca6c9903dc27f5d70c5a453604bb465c50864a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Secret: modelEntry({
      text: "Secreto de cliente",
      sourceHash: "4aded5faf15623c5c91eb87d39dbe4366fc73e1affb46dfbfcc1865e7704f157",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Register: modelEntry({
      text: "Añadir conexión",
      sourceHash: "685f88ae3db24ee15edd7e342447d933e018a46d99e8878c21ce3065d93c21a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Registering: modelEntry({
      text: "Añadiendo conexión…",
      sourceHash: "806f20d46d506929f5bc28794583cc1dad586996480ae271e0343aa403818947",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RegisterFailed: modelEntry({
      text: "No pudimos añadir esta conexión. Revise las direcciones y las credenciales, y luego pruebe con un ID de conexión único.",
      sourceHash: "c0d91ee10159c1fadaeb5c3d203163f98b32ae3bca7bce93331470a0cdf0830e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Added: modelEntry({
      text: "Conexión añadida. Verifique su dominio para habilitar el inicio de sesión.",
      sourceHash: "5373f9e05985d341e3dced1a75030886ea37b325337856242066eb1be1b1134c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Dns: modelEntry({
      text: "Añada este registro TXT en la configuración de DNS de su dominio. Cuando el registro sea público, verifique el dominio.",
      sourceHash: "ea923681cd61df9ca8fedb3b9ff041a330f07cd21c6a0d25e3f53fe61d03dbfc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Host: modelEntry({
      text: "Nombre del registro",
      sourceHash: "e3f134323855ff3a46da4c4dac202ac652becba97bb9b30aa42663cd97ae9e94",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Value: modelEntry({
      text: "Valor TXT",
      sourceHash: "f633123cb670083845f6cf96f93c39c4f6a252e0b7d9ff4b0004f015b9606ca5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CopyHost: modelEntry({
      text: "Copiar nombre",
      sourceHash: "a037e5315ec804aa5e9812da5347bf2581dcf16bf00a198a392971197fb6ca9e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CopyValue: modelEntry({
      text: "Copiar valor",
      sourceHash: "c019c0f81132cb82d5030849f613e73e6b06c68583fe2a93be363d1dc2133a1d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Verified: modelEntry({
      text: "Dominio verificado",
      sourceHash: "08e0df6712bb45ef49c7b087c57cdc35b2577f516add5892c641e0140439d07c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Show: modelEntry({
      text: "Mostrar registro DNS",
      sourceHash: "710edda29d4e6798aa53d951d1e1a74535942718ed1db3c964908b4e290501a4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Asking: modelEntry({
      text: "Obteniendo el registro DNS…",
      sourceHash: "10399a7b6c1b721bc212a0ca2a24ec2a5ca123b28a1954f0b1e39288f3c71cee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Missing: modelEntry({
      text: "No pudimos obtener el registro DNS. Vuelva a intentarlo.",
      sourceHash: "c750b7ae0eb7ddda16f6370d84ac9c3886a84ea3caeea77e48659f34f94d46c4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Verify: modelEntry({
      text: "Verificar dominio",
      sourceHash: "55f64f6e0e9c6aa755eb710073a7b668162a89a061a2d6bbd3bd0d9b290b99ec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Checking: modelEntry({
      text: "Verificando…",
      sourceHash: "63bbd08c916b4e99c5ea654a7ededb31b6ac8c8285fe05c0d9553afeb8b04323",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Failed: modelEntry({
      text: "No pudimos verificar el dominio. Revise el registro y espere un tiempo para que los cambios de DNS se apliquen; luego, vuelva a intentarlo.",
      sourceHash: "101a1772e56270d26918f45107a47488c9d617de9a9901c554dc60fb0b7c3ef2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Refresh: modelEntry({
      text: "Actualizar registro DNS",
      sourceHash: "72f77e007f6b221f2629ccac20d07447d58dc90f0c7def5400b9dcf1f6b42fc1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof OrganizationText>
