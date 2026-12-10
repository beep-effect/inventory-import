import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { Ajv } from "ajv"
import { fullFormats } from "ajv-formats/dist/formats.js"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

const decoder = new TextDecoder()

const JsonObject = S.Record(S.String, S.Unknown).pipe(
  S.fromJsonString,
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

/**
 * Read and parse a JSON fixture relative to the test support folder.
 *
 * @category getters
 */
export const readJsonFixture = (relativePath: string): Record<string, unknown> => {
  const bytes = Effect.runSync(BeepFileSystem.readFileSync(fileURLToPath(new URL(relativePath, import.meta.url))))
  return Result.getOrThrow(JsonObject.decodeResult(decoder.decode(bytes)))
}

const BOM_SCHEMA = readJsonFixture("../fixtures/bom-1.6.SNAPSHOT.schema.json")
const JSF_SCHEMA = readJsonFixture("../fixtures/jsf-0.82.SNAPSHOT.schema.json")
const SPDX_SCHEMA = readJsonFixture("../fixtures/spdx.SNAPSHOT.schema.json")

const unimplementedFormatsAcceptAll = { "idn-email": true, "iri-reference": true } as const
const spdxUriTheBomRefResolvesTo = "http://cyclonedx.org/schema/spdx.SNAPSHOT.schema.json"
const jsfUriTheBomRefResolvesTo = "http://cyclonedx.org/schema/jsf-0.82.SNAPSHOT.schema.json"

const ajv = new Ajv({
  strict: false,
  allErrors: true,
  formats: { ...fullFormats, ...unimplementedFormatsAcceptAll }
})
ajv.addSchema(SPDX_SCHEMA, spdxUriTheBomRefResolvesTo)
ajv.addSchema(JSF_SCHEMA, jsfUriTheBomRefResolvesTo)
const validate = ajv.compile(BOM_SCHEMA)

/**
 * The full-schema violations of one emitted document, as `<instancePath> <keyword>` lines; empty when valid.
 *
 * @category getters
 */
export const cycloneDxViolations = (document: unknown): ReadonlyArray<string> =>
  validate(document)
    ? []
    : P.isNotNullish(validate.errors)
      ? A.map(validate.errors, (error) => `${error.instancePath} ${error.keyword}`)
      : []
