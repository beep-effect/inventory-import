/**
 * Assertions that narrow a composed node or document root to a map.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as S from "effect/Schema"

import type { YamlDocument } from "@beep/yaml/YamlDocument"
import type { YamlNode } from "@beep/yaml/YamlNode"
import { YamlMap } from "@beep/yaml/YamlNode"

/**
 * The node, asserted to be a map.
 *
 * @category utilities
 */
export const mapOf = (node: YamlNode | null | undefined): YamlMap => {
  assert.ok(S.is(YamlMap)(node))
  return node
}

/**
 * The document's root, asserted to be a map instance.
 *
 * @category utilities
 */
export const rootMap = (doc: YamlDocument): YamlMap => {
  assert.instanceOf(doc.contents, YamlMap)
  return mapOf(doc.contents)
}
