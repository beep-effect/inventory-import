/**
 * Unit tests for ephemeral SAML identity-provider key generation, metadata confinement, and signed SAML responses.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Base64 from "effect/encoding/Base64"

import { Constants, IdentityProvider, ServiceProvider } from "samlify"

import { CommandFailed } from "../src/Cli.errors.ts"
import { extractRelayState, makeTrialSamlIdp } from "../src/commands/Auth/TrialSamlIdp.task.ts"

const spEntityId = "https://inventory-sp.example.invalid/api/auth/sso/saml2/sp/metadata?providerId=prairie-trial-saml"
const spAcsUrl = "https://inventory-sp.example.invalid/api/auth/sso/saml2/sp/acs/prairie-trial-saml"

const decodeXml = (encoded: string) =>
  Base64.decodeString(encoded).pipe(
    Effect.fromResult,
    Effect.mapError(() => CommandFailed.make({ message: "SAMLResponse was not valid base64." }))
  )

describe("TrialSamlIdp", () => {
  it.live(
    "generates distinct ephemeral certificates per IdP and never exposes the private key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
      const first = yield* makeTrialSamlIdp({
        issuer: "https://idp.prairie-sso.invalid",
        commonName: "prairie-trial-idp"
      })
      const second = yield* makeTrialSamlIdp({
        issuer: "https://idp.prairie-sso.invalid",
        commonName: "prairie-trial-idp"
      })
      expect(first.certificate).not.toBe(second.certificate)
      expect("privateKey" in first).toBe(false)
      expect("key" in first).toBe(false)
      expect(first.metadata).toContain(`entityID="https://idp.prairie-sso.invalid"`)
      expect(first.metadata).toContain(`Location="https://idp.prairie-sso.invalid/sso"`)
      expect(first.metadata).not.toContain("PRIVATE KEY")
    })
  )

  it("extracts RelayState only when a non-empty parameter is present", () => {
    assertSome(
      extractRelayState("https://idp.prairie-sso.invalid/sso?SAMLRequest=payload&RelayState=state-42"),
      "state-42"
    )
    assertNone(extractRelayState("https://idp.prairie-sso.invalid/sso?SAMLRequest=payload"))
    assertNone(extractRelayState("https://idp.prairie-sso.invalid/sso?SAMLRequest=payload&RelayState="))
  })

  it.live(
    "signs valid SAML assertions for ServiceProvider redirects with generated or explicit assertion ids",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
      const idp = yield* makeTrialSamlIdp({
        issuer: "https://idp.prairie-sso.invalid",
        commonName: "prairie-trial-idp"
      })
      const idpMeta = IdentityProvider({ metadata: idp.metadata })
      const sp = ServiceProvider({
        entityID: spEntityId,
        wantAssertionsSigned: true,
        authnRequestsSigned: false,
        assertionConsumerService: [{ Binding: Constants.namespace.binding.post, Location: spAcsUrl }]
      })
      const request = sp.createLoginRequest(idpMeta, "redirect", { relayState: "relay-step-13" })
      const serviceProvider = sp.getMetadata()
      const generated = yield* idp.sign({
        serviceProvider,
        redirect: request.context,
        email: "sso-member@prairie-sso.invalid",
        assertionId: O.none()
      })
      assertSome(generated.relayState, "relay-step-13")
      const generatedXml = yield* decodeXml(generated.response)
      expect(generatedXml).toContain(generated.assertionId)
      expect(generatedXml).toContain("sso-member@prairie-sso.invalid")

      const parsed = yield* Effect.tryPromise({
        try: () => sp.parseLoginResponse(idpMeta, "post", { body: { SAMLResponse: generated.response } }),
        catch: (cause) =>
          CommandFailed.make({
            message: `ServiceProvider rejected signed SAML assertion: ${Formatter.format(cause)}`
          })
      })
      expect(parsed.extract.nameID).toBe("sso-member@prairie-sso.invalid")

      const customId = "_custom_assertion_replay_id"
      const explicit = yield* idp.sign({
        serviceProvider,
        redirect: request.context,
        email: "sso-member@prairie-sso.invalid",
        assertionId: O.some(customId)
      })
      expect(explicit.assertionId).toBe(customId)
      const explicitXml = yield* decodeXml(explicit.response)
      expect(explicitXml).toContain(customId)
    })
  )
})
