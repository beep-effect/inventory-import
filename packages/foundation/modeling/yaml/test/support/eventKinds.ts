/**
 * The name of each visitor event's case, read through its union's own match, so a test can compare a run of events
 * with a list of names. A test that tells one case apart uses the union's guard instead.
 *
 * @packageDocumentation
 */

import { YamlVisitorEvent } from "@beep/yaml/YamlVisitor"

import { CstVisitorEvent } from "../../src/internal/cstVisitor.ts"

/**
 * The case name of an AST visitor event.
 *
 * @category getters
 */
export const yamlVisitorKind: (event: YamlVisitorEvent) => string = YamlVisitorEvent.$match({
  DocumentStart: () => "DocumentStart",
  DocumentEnd: () => "DocumentEnd",
  MapStart: () => "MapStart",
  MapEnd: () => "MapEnd",
  SeqStart: () => "SeqStart",
  SeqEnd: () => "SeqEnd",
  Pair: () => "Pair",
  Scalar: () => "Scalar",
  Alias: () => "Alias",
  Comment: () => "Comment",
  Directive: () => "Directive",
  Error: () => "Error"
})

/**
 * The case name of a CST visitor event.
 *
 * @category getters
 */
export const cstVisitorKind: (event: CstVisitorEvent) => string = CstVisitorEvent.match({
  CstDocumentStartEvent: () => "CstDocumentStartEvent",
  CstDocumentEndEvent: () => "CstDocumentEndEvent",
  CstMapStartEvent: () => "CstMapStartEvent",
  CstMapEndEvent: () => "CstMapEndEvent",
  CstSeqStartEvent: () => "CstSeqStartEvent",
  CstSeqEndEvent: () => "CstSeqEndEvent",
  CstKeyEvent: () => "CstKeyEvent",
  CstValueEvent: () => "CstValueEvent",
  CstScalarEvent: () => "CstScalarEvent",
  CstAliasEvent: () => "CstAliasEvent",
  CstCommentEvent: () => "CstCommentEvent",
  CstDirectiveEvent: () => "CstDirectiveEvent",
  CstErrorEvent: () => "CstErrorEvent"
})
