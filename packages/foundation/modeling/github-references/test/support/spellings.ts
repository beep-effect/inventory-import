/**
 * Every keyword as a person may write it in capitals or with a capital first letter, written out, so the tests build
 * their case variants from data instead of folding case in code.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { ListKeyword } from "@beep/github-references/ClosingList"

const capitals: R.ReadonlyRecord<ListKeyword, string> = {
  close: "CLOSE",
  closes: "CLOSES",
  closed: "CLOSED",
  fix: "FIX",
  fixes: "FIXES",
  fixed: "FIXED",
  resolve: "RESOLVE",
  resolves: "RESOLVES",
  resolved: "RESOLVED",
  ref: "REF",
  refs: "REFS",
  references: "REFERENCES"
}

const capitalFirst: R.ReadonlyRecord<ListKeyword, string> = {
  close: "Close",
  closes: "Closes",
  closed: "Closed",
  fix: "Fix",
  fixes: "Fixes",
  fixed: "Fixed",
  resolve: "Resolve",
  resolves: "Resolves",
  resolved: "Resolved",
  ref: "Ref",
  refs: "Refs",
  references: "References"
}

/**
 * The keyword in capitals (`closes` is `CLOSES`).
 *
 * @category getters
 */
export const shouted = (keyword: ListKeyword): string => capitals[keyword]

/**
 * The keyword with a capital first letter (`closes` is `Closes`).
 *
 * @category getters
 */
export const capitalized = (keyword: ListKeyword): string => capitalFirst[keyword]
