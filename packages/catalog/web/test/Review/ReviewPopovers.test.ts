import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ProposalGroup } from "@inventory/catalog-contract/Import/values/ProposalGroup.value"
import { Proposal } from "@inventory/catalog-domain/Review/values/Proposal.value"
import { firstSentence } from "@inventory/catalog-web/Review/CellForms.rules"
import { DimensionsForm } from "@inventory/catalog-web/Review/DimensionsForm.component"
import { VendorsForm } from "@inventory/catalog-web/Review/VendorsForm.component"
import { proposalSentence } from "@inventory/catalog-web/Review/WhyFlagged.rules"

it("offers to save or clear the cell in each popover", () => {
  const props = { value: "", onSave: () => undefined }
  const dimensions = ReactDOMServer.renderToStaticMarkup(React.createElement(DimensionsForm, props))
  const vendors = ReactDOMServer.renderToStaticMarkup(React.createElement(VendorsForm, props))
  expect(dimensions).toContain("Save dimensions")
  expect(dimensions).toContain("Remove dimensions")
  expect(vendors).toContain("Save vendors")
  expect(vendors).toContain("Remove vendors")
})

it("shows the first field error with a sentence", () => {
  expect(firstSentence([{}, { message: "First" }, "Next"])).toEqual(O.some("First"))
})

it("names the source and each reading when a proposal asks a question", () => {
  expect(
    proposalSentence(
      Proposal.make({
        field: "sku",
        kind: "Spaces",
        to: "A",
        reading: ProposalReading.cases.Question.make({
          alternatives: [""],
          labels: [ProposalEvidence.cases.Legacy.make({ text: "Printed code" })]
        }),
        by: "Rule",
        basis: ProposalEvidence.cases.Legacy.make({ text: "As printed" }),
        group: ProposalGroup.cases.Legacy.make({ key: "sku" })
      })
    )
  ).toBe("A rule asks: Printed code or empty?")
})
