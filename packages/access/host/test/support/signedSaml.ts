/**
 * A signed SAML response for the SSO tests, built from the service-provider metadata the app just published.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as x509 from "@peculiar/x509"
import { Constants, IdentityProvider, SamlLib, ServiceProvider, setSchemaValidator } from "samlify"
import { vi } from "vitest"

import type { AuthCallFailed } from "./authOptions.ts"
import { rejectedAuthCall } from "./authOptions.ts"

// The test's identity provider and the app build the XML; samlify's schema check is not what this test proves.
setSchemaValidator({ validate: vi.fn().mockResolvedValue("SUCCESS_VALIDATE_XML") })

const binding = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"
const nameId = "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress"

const responseTemplate = A.join(
  [
    '<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol"',
    ' xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"',
    ' ID="{ID}" Version="2.0" IssueInstant="{IssueInstant}" Destination="{Destination}"',
    ' InResponseTo="{InResponseTo}">',
    "<saml:Issuer>{Issuer}</saml:Issuer>",
    '<samlp:Status><samlp:StatusCode Value="{StatusCode}"/></samlp:Status>',
    '<saml:Assertion ID="{AssertionID}" Version="2.0" IssueInstant="{IssueInstant}">',
    "<saml:Issuer>{Issuer}</saml:Issuer>",
    '<saml:Subject><saml:NameID Format="{NameIDFormat}">{NameID}</saml:NameID>',
    '<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer">',
    '<saml:SubjectConfirmationData NotOnOrAfter="{SubjectConfirmationDataNotOnOrAfter}"',
    ' Recipient="{SubjectRecipient}" InResponseTo="{InResponseTo}"/>',
    "</saml:SubjectConfirmation></saml:Subject>",
    '<saml:Conditions NotBefore="{ConditionsNotBefore}" NotOnOrAfter="{ConditionsNotOnOrAfter}">',
    "<saml:AudienceRestriction><saml:Audience>{Audience}</saml:Audience></saml:AudienceRestriction>",
    "</saml:Conditions>{AttributeStatement}</saml:Assertion></samlp:Response>"
  ],
  ""
)

const signingAlgorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", publicExponent: new Uint8Array([1, 0, 1]) }

/** A fresh key and a self-signed certificate for it, as PEM, and the certificate's body as metadata carries it. */
const material = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly key: string; readonly certificate: string; readonly body: string },
  AuthCallFailed
> {
  const keys = yield* Effect.tryPromise({
    try: () => crypto.subtle.generateKey({ ...signingAlgorithm, modulusLength: 2048 }, true, ["sign", "verify"]),
    catch: rejectedAuthCall
  })
  const now = DateTime.nowUnsafe()
  const certificate = yield* Effect.tryPromise({
    try: () =>
      x509.X509CertificateGenerator.createSelfSigned({
        serialNumber: "01",
        name: "CN=prairie-idp",
        notBefore: DateTime.toDateUtc(now),
        notAfter: now.pipe(DateTime.addDuration(Duration.days(30)), DateTime.toDateUtc),
        signingAlgorithm,
        keys
      }),
    catch: rejectedAuthCall
  })
  const privateKey = yield* Effect.tryPromise({
    try: () => crypto.subtle.exportKey("pkcs8", keys.privateKey),
    catch: rejectedAuthCall
  })
  return {
    key: x509.PemConverter.encode(privateKey, "PRIVATE KEY"),
    certificate: certificate.toString("pem"),
    body: certificate.toString("base64")
  }
})

const metadataFor = ({ issuer, body }: { readonly issuer: string; readonly body: string }) =>
  A.join(
    [
      `<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${issuer}">`,
      '<md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">',
      '<md:KeyDescriptor use="signing"><ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">',
      `<ds:X509Data><ds:X509Certificate>${body}</ds:X509Certificate></ds:X509Data>`,
      "</ds:KeyInfo></md:KeyDescriptor>",
      `<md:NameIDFormat>${nameId}</md:NameIDFormat>`,
      `<md:SingleSignOnService Binding="${binding}" Location="${issuer}/sso"/>`,
      "</md:IDPSSODescriptor></md:EntityDescriptor>"
    ],
    ""
  )

/** What the test asks the identity provider to sign: the app's metadata, its redirect, and the person. */
interface SignInput {
  readonly serviceProvider: string
  readonly redirect: string
  readonly email: string
  readonly assertionId?: O.Option<string>
}

/** The identity-provider material an admin registers, and how it signs a response for one redirect. */
interface SamlFixture {
  readonly issuer: string
  readonly certificate: string
  readonly metadata: string
  readonly sign: (input: SignInput) => Effect.Effect<string, AuthCallFailed>
}

/** The first of a value that metadata may give as one or as several, or nothing. */
const firstOf = (value: string | ReadonlyArray<string>): string => (Str.isString(value) ? value : A.join(value, ""))

/**
 * The identity-provider material an admin registers, and a function that signs a response for one redirect.
 *
 * @category constructors
 */
export const samlFixture = Effect.fnUntraced(function* (): Effect.fn.Return<SamlFixture, AuthCallFailed> {
  const issuer = "https://idp.prairie.test/saml"
  const { key, certificate, body } = yield* material()
  const metadata = metadataFor({ issuer, body })
  const identity = IdentityProvider({
    entityID: issuer,
    privateKey: key,
    signingCert: certificate,
    isAssertionEncrypted: false,
    wantAuthnRequestsSigned: false,
    nameIDFormat: [nameId],
    singleSignOnService: [{ Binding: binding, Location: `${issuer}/sso` }],
    metadata,
    loginResponseTemplate: {
      context: responseTemplate,
      attributes: [
        {
          name: "email",
          // samlify writes the value as `{attr<ValueTag>}`, so this is the `attrEmail` filled in below.
          valueTag: "email",
          nameFormat: "urn:oasis:names:tc:SAML:2.0:attrname-format:basic",
          valueXsiType: "xs:string"
        }
      ]
    }
  })
  const sign = Effect.fnUntraced(function* (input: SignInput): Effect.fn.Return<string, AuthCallFailed> {
    const provider = ServiceProvider({ metadata: input.serviceProvider })
    const query = R.fromEntries(new URL(input.redirect).searchParams.entries())
    const parsed = yield* Effect.tryPromise({
      try: () => identity.parseLoginRequest(provider, "redirect", { query }),
      catch: rejectedAuthCall
    })
    // The app's sign-in sends an AuthnRequest with an ID, and the response must answer that ID.
    const requestId = yield* Effect.fromOption(
      O.fromNullishOr(parsed.extract.request?.id).pipe(O.filter(Str.isString))
    ).pipe(Effect.mapError(rejectedAuthCall))
    const now = DateTime.nowUnsafe()
    const issued = DateTime.formatIso(now)
    const expires = now.pipe(DateTime.addDuration(Duration.minutes(5)), DateTime.formatIso)
    const assertionId = O.fromUndefinedOr(input.assertionId).pipe(
      O.flatten,
      O.getOrElse(() => `_${SecureRandom.uuidV4Unsafe()}`)
    )
    const audience = provider.entityMeta.getEntityID()
    const recipient = firstOf(provider.entityMeta.getAssertionConsumerService(Constants.wording.binding.post))
    const filled = yield* Effect.tryPromise({
      try: () =>
        identity.createLoginResponse(
          provider,
          { extract: parsed.extract },
          Constants.wording.binding.post,
          { email: input.email },
          (template) => ({
            id: `_${SecureRandom.uuidV4Unsafe()}`,
            context: SamlLib.replaceTagsByValue(template, {
              ID: `_${SecureRandom.uuidV4Unsafe()}`,
              AssertionID: assertionId,
              Destination: recipient,
              Audience: audience,
              SubjectRecipient: recipient,
              Issuer: issuer,
              IssueInstant: issued,
              StatusCode: "urn:oasis:names:tc:SAML:2.0:status:Success",
              ConditionsNotBefore: issued,
              ConditionsNotOnOrAfter: expires,
              SubjectConfirmationDataNotOnOrAfter: expires,
              NameIDFormat: nameId,
              NameID: input.email,
              InResponseTo: requestId,
              attrEmail: input.email
            })
          })
        ),
      catch: rejectedAuthCall
    })
    return Str.isString(filled.context) ? filled.context : ""
  })
  return { issuer, certificate, metadata, sign }
})

/** The relay state on an identity-provider redirect, when it has one. */
export const relayState = (redirect: string): O.Option<string> =>
  O.fromNullishOr(new URL(redirect).searchParams.get("RelayState"))
