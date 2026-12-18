/**
 * The JSON the CLI and the forwarding route exchange.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { Founded, FoundingAsked, FoundingMessage, StoredFoundingAsked } from "../../src/api/Founding.contract.ts"

roundTrips({ name: "FoundingAsked JSON", schema: S.fromJsonString(FoundingAsked) })
roundTrips({ name: "StoredFoundingAsked JSON", schema: S.fromJsonString(StoredFoundingAsked) })
roundTrips({ name: "Founded JSON", schema: S.fromJsonString(Founded) })
roundTrips({ name: "FoundingMessage JSON", schema: S.fromJsonString(FoundingMessage) })
