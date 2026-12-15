/**
 * Accessible names shared by the kit's controls and their busy states.
 *
 * @packageDocumentation
 */

import { namedAction } from "./KitPart.rules.ts"

/**
 * The phrases read for controls that share a button, icon or input treatment.
 *
 * @category constants
 */
export const kitActions = {
  Breadcrumb: namedAction("Breadcrumb")("breadcrumb"),
  ClearCombobox: namedAction("ClearCombobox")("Clear"),
  ClearTheSearch: namedAction("ClearTheSearch")("Clear the search"),
  CloseDialog: namedAction("CloseDialog")("Close"),
  CloseSearch: namedAction("CloseSearch")("Close search"),
  CloseToast: namedAction("CloseToast")("Close"),
  FindInTable: namedAction("FindInTable")("Find in table"),
  GoToFirstPage: namedAction("GoToFirstPage")("Go to first page"),
  GoToLastPage: namedAction("GoToLastPage")("Go to last page"),
  GoToNextPage: namedAction("GoToNextPage")("Go to next page"),
  GoToPreviousPage: namedAction("GoToPreviousPage")("Go to previous page"),
  NextMatch: namedAction("NextMatch")("Next match"),
  NextStep: namedAction("NextStep")("Next step"),
  PreviousMatch: namedAction("PreviousMatch")("Previous match"),
  PreviousStep: namedAction("PreviousStep")("Previous step"),
  ResetFilters: namedAction("ResetFilters")("Reset filters"),
  Searching: namedAction("Searching")("Searching"),
  SelectAllRows: namedAction("SelectAllRows")("Select all"),
  SelectJoinOperator: namedAction("SelectJoinOperator")("Select join operator"),
  SkipTour: namedAction("SkipTour")("Skip tour"),
  Updating: namedAction("Updating")("Updating")
} as const
