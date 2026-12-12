/**
 * Ephemeral SAML 2.0 identity-provider helper for integration-stage SSO verification: generates an in-memory keypair
 * and self-signed X.509 certificate per run (never persisted, committed, or printed) and signs SAML responses matching
 * the stage's published service-provider metadata.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as x509 from "@peculiar/x509"
import { Constants, IdentityProvider, SamlLib, ServiceProvider } from "samlify"

import { organizationSso } from "@inventory/access-host/Sso"

import type { CommandFailed } from "../../Cli.errors.ts"
import { failed } from "./TrialSite.task.ts"

const redirectBinding = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"
const emailNameIdFormat = "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress"
const signingParams = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", publicExponent: new Uint8Array([1, 0, 1]) }
const statusSuccess = "urn:oasis:names:tc:SAML:2.0:status:Success"

interface SigningKeyPair {
  readonly privateKeyPem: Redacted.Redacted<string>
  readonly certificatePem: string
  readonly certificateBody: string
}

interface SignSamlInput {
  readonly serviceProvider: string
  readonly redirect: string
  readonly email: string
  readonly assertionId: O.Option<string>
}

interface SignedSamlResponse {
  readonly response: string
  readonly assertionId: string
  readonly relayState: O.Option<string>
}

interface TrialSamlIdp {
  readonly issuer: string
  readonly certificate: string
  readonly metadata: string
  readonly sign: (input: SignSamlInput) => Effect.Effect<SignedSamlResponse, CommandFailed>
}

const samlProblem = (message: string) => () => failed(message)

/** Generate an ephemeral 2048-bit RSA keypair and self-signed X.509 certificate for one synthetic IdP run. */
const createSigningKeyPair = Effect.fn("TrialSamlIdp.createSigningKeyPair")(function* (
  commonName: string
): Effect.fn.Return<SigningKeyPair, CommandFailed> {
  const keys = yield* Effect.tryPromise({
    try: () => crypto.subtle.generateKey({ ...signingParams, modulusLength: 2048 }, true, ["sign", "verify"]),
    catch: samlProblem("Could not generate an ephemeral SAML signing keypair.")
  })
  const now = yield* DateTime.now
  const notBefore = DateTime.toDateUtc(now)
  const notAfter = now.pipe(DateTime.addDuration(Duration.days(7)), DateTime.toDateUtc)
  const certificate = yield* Effect.tryPromise({
    try: () =>
      x509.X509CertificateGenerator.createSelfSigned({
        serialNumber: "01",
        name: `CN=${commonName}`,
        notBefore,
        notAfter,
        signingAlgorithm: signingParams,
        keys
      }),
    catch: samlProblem("Could not create an ephemeral SAML X.509 certificate.")
  })
  const pkcs8 = yield* Effect.tryPromise({
    try: () => crypto.subtle.exportKey("pkcs8", keys.privateKey),
    catch: samlProblem("Could not export the ephemeral SAML signing key.")
  })
  return {
    privateKeyPem: Redacted.make(x509.PemConverter.encode(pkcs8, "PRIVATE KEY")),
    certificatePem: certificate.toString("pem"),
    certificateBody: certificate.toString("base64")
  }
})

/** Render an IdP SAML 2.0 metadata document embedding only the public certificate and SSO redirect endpoint. */
const buildIdpMetadata = (input: { readonly issuer: string; readonly certificateBody: string }): string =>
  A.join(
    [
      `<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${input.issuer}">`,
      '<md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">',
      '<md:KeyDescriptor use="signing">',
      '<ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">',
      `<ds:X509Data><ds:X509Certificate>${input.certificateBody}</ds:X509Certificate></ds:X509Data>`,
      "</ds:KeyInfo>",
      "</md:KeyDescriptor>",
      `<md:NameIDFormat>${emailNameIdFormat}</md:NameIDFormat>`,
      `<md:SingleSignOnService Binding="${redirectBinding}" Location="${input.issuer}/sso"/>`,
      "</md:IDPSSODescriptor>",
      "</md:EntityDescriptor>"
    ],
    ""
  )

const resolveAssertionConsumer = (acs: unknown): O.Option<string> =>
  Str.isString(acs)
    ? O.some(acs).pipe(O.filter(Str.isNonEmpty))
    : A.isArray(acs)
      ? A.findFirst(acs, (item): item is string => Str.isString(item) && Str.isNonEmpty(item))
      : O.none()

/**
 * Extract the non-empty `RelayState` query parameter from an IdP redirect URL, when present.
 *
 * @category getters
 */
export const extractRelayState = (redirect: string): O.Option<string> =>
  O.fromNullishOr(new URL(redirect).searchParams.get("RelayState")).pipe(O.filter(Str.isNonEmpty))

/**
 * Create an ephemeral SAML 2.0 identity provider bound to `issuer`, keeping its private signing key inside the returned
 * closure and exposing only public metadata and certificate material.
 *
 * @category constructors
 */
export const makeTrialSamlIdp = Effect.fn("TrialSamlIdp.makeTrialSamlIdp")(function* (input: {
  readonly issuer: string
  readonly commonName: string
}): Effect.fn.Return<TrialSamlIdp, CommandFailed> {
  // Loading `@inventory/access-host/Sso` evaluates `@better-auth/sso`, which registers samlify's XML schema validator.
  if (Str.isEmpty(organizationSso.id)) {
    return yield* failed("The organization SSO plugin did not initialize samlify schema validation.")
  }
  const { privateKeyPem, certificatePem, certificateBody } = yield* createSigningKeyPair(input.commonName)
  const metadata = buildIdpMetadata({ issuer: input.issuer, certificateBody })
  const responseContext = Str.replace("{AuthnStatement}", "")(SamlLib.defaultLoginResponseTemplate.context)
  const idp = IdentityProvider({
    entityID: input.issuer,
    privateKey: Redacted.value(privateKeyPem),
    signingCert: certificatePem,
    isAssertionEncrypted: false,
    wantAuthnRequestsSigned: false,
    nameIDFormat: [emailNameIdFormat],
    singleSignOnService: [{ Binding: redirectBinding, Location: `${input.issuer}/sso` }],
    metadata,
    loginResponseTemplate: {
      context: responseContext,
      attributes: [
        {
          name: "email",
          valueTag: "email",
          nameFormat: "urn:oasis:names:tc:SAML:2.0:attrname-format:basic",
          valueXsiType: "xs:string"
        }
      ]
    }
  })

  const sign = Effect.fn("TrialSamlIdp.sign")(function* (
    target: SignSamlInput
  ): Effect.fn.Return<SignedSamlResponse, CommandFailed> {
    const sp = ServiceProvider({ metadata: target.serviceProvider })
    const query = R.fromEntries(new URL(target.redirect).searchParams.entries())
    const parsed = yield* Effect.tryPromise({
      try: () => idp.parseLoginRequest(sp, "redirect", { query }),
      catch: samlProblem("Could not parse the service provider's SAML AuthnRequest redirect.")
    })
    const requestId = yield* Effect.fromOption(
      O.fromNullishOr(parsed.extract.request?.id).pipe(O.filter(Str.isString))
    ).pipe(Effect.mapError(samlProblem("The SAML AuthnRequest did not include a request id.")))
    const recipient = yield* Effect.fromOption(
      resolveAssertionConsumer(sp.entityMeta.getAssertionConsumerService(Constants.wording.binding.post))
    ).pipe(Effect.mapError(samlProblem("The SAML service-provider metadata carried no POST ACS location.")))
    const now = yield* DateTime.now
    const issued = DateTime.formatIso(now)
    const expires = now.pipe(DateTime.addDuration(Duration.minutes(5)), DateTime.formatIso)
    const assertionId = O.getOrElse(target.assertionId, () => `_${SecureRandom.uuidV4Unsafe()}`)
    const responseId = `_${SecureRandom.uuidV4Unsafe()}`
    const filled = yield* Effect.tryPromise({
      try: () =>
        idp.createLoginResponse(
          sp,
          { extract: parsed.extract },
          Constants.wording.binding.post,
          { email: target.email },
          (template) => ({
            id: responseId,
            context: SamlLib.replaceTagsByValue(template, {
              ID: responseId,
              AssertionID: assertionId,
              Destination: recipient,
              Audience: sp.entityMeta.getEntityID(),
              SubjectRecipient: recipient,
              Issuer: input.issuer,
              IssueInstant: issued,
              StatusCode: statusSuccess,
              ConditionsNotBefore: issued,
              ConditionsNotOnOrAfter: expires,
              SubjectConfirmationDataNotOnOrAfter: expires,
              NameIDFormat: emailNameIdFormat,
              NameID: target.email,
              InResponseTo: requestId,
              attrEmail: target.email
            })
          })
        ),
      catch: samlProblem("Could not create and sign the synthetic SAML login response.")
    })
    if (!Str.isString(filled.context) || !Str.isNonEmpty(filled.context)) {
      return yield* failed("The synthetic SAML identity provider returned an empty response.")
    }
    return { response: filled.context, assertionId, relayState: extractRelayState(target.redirect) }
  })

  return { issuer: input.issuer, certificate: certificatePem, metadata, sign }
})
