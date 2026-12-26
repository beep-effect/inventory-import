/**
 * Every exported schema of the model generates only values it accepts (schema-first rule SF-7). The schemas that hold
 * raw bytes are left out: an arbitrary of a class instance is not one the schema can check.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as Errors from "@beep/agent-record-model/AgentRecord"
import * as Claim from "@beep/agent-record-model/Claim"
import * as Common from "@beep/agent-record-model/Common"
import * as Evidence from "@beep/agent-record-model/Evidence"
import * as EvidenceStore from "@beep/agent-record-model/EvidenceStore"
import * as Link from "@beep/agent-record-model/Link"
import * as Message from "@beep/agent-record-model/Message"
import * as MessageSearch from "@beep/agent-record-model/MessageSearch"
import * as Outcome from "@beep/agent-record-model/Outcome"
import * as Owner from "@beep/agent-record-model/Owner"
import * as Placement from "@beep/agent-record-model/Placement"
import * as SourceReader from "@beep/agent-record-model/SourceReader"
import * as TableReader from "@beep/agent-record-model/TableReader"
import * as Witness from "@beep/agent-record-model/Witness"

const runs = { arbitrary: { runs: 50 } }
const holdsBytes = HashSet.make("Chunk", "StoredObject", "Redacted")
const exportsByName: R.ReadonlyRecord<string, unknown> = {
  ...Errors,
  ...Claim,
  ...Common,
  ...Evidence,
  ...EvidenceStore,
  ...Link,
  ...Message,
  ...MessageSearch,
  ...Outcome,
  ...Owner,
  ...Placement,
  ...SourceReader,
  ...TableReader,
  ...Witness
}
const schemas = R.filter(R.filter(exportsByName, S.isSchema), (_schema, name) => !HashSet.has(holdsBytes, name))

describe("every schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        assertTrue(S.is(schema)(value))
      },
      runs
    )
  }
})
