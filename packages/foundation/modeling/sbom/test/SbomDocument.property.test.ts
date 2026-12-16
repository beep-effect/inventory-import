import { describe } from "@effect/vitest"

import {
  Component,
  ComponentType,
  Contact,
  ExternalReference,
  ExternalReferenceType,
  SbomDocument,
  SbomMetadata,
  Supplier
} from "@beep/sbom/SbomDocument"

import { roundTrips } from "./support/fcRuns.ts"

describe("SbomDocument property floor", () => {
  roundTrips("ComponentType", ComponentType)
  roundTrips("ExternalReferenceType", ExternalReferenceType)
  roundTrips("ExternalReference", ExternalReference)
  roundTrips("Contact", Contact)
  roundTrips("Supplier", Supplier)
  roundTrips("Component", Component)
  roundTrips("SbomMetadata", SbomMetadata)
  roundTrips("SbomDocument", SbomDocument)
})
