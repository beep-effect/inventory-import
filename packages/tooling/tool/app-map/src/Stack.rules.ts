/**
 * Read a target app's stack from what a capture already saved: the fingerprint rules, the host list, the library
 * signatures, the keys a page carries and the framework markers in its bundles, each finding with the evidence that
 * names it. Nothing here sends a request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Base64 from "effect/encoding/Base64"

import { sha1 } from "@noble/hashes/legacy.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"
import * as Retire from "retire"
import { getEntity, getRootDomain } from "third-party-web"

import { withStatics } from "@beep/schema/SchemaUtils"

import type {
  BundleMarker,
  CaptureEntry,
  SavedCapture,
  SignatureSet,
  SignatureVulnerability,
  TechnologyRules
} from "./Stack.schema.ts"
import { CapturePart, Evidence, FindingKind, StackFinding } from "./Stack.schema.ts"

/** Where a string the rules read came from: a part of the capture, or a DNS answer. */
type Surface = CapturePart | "Dns"

/** What a rule matched, to cite. */
interface Match {
  readonly rule: string
  readonly matched: string
}

/**
 * One string a rule may match, and how to cite it.
 *
 * @category models
 */
export interface Observation {
  readonly surface: Surface
  readonly name: O.Option<string>
  readonly value: string
  readonly cite: (match: Match) => Evidence
}

/**
 * A saved script or page body, and how to cite a key or a library found in it.
 *
 * @category models
 */
export interface SavedText {
  readonly value: string
  readonly script: boolean
  readonly cite: (match: Match & { readonly part: CapturePart }) => Evidence
}

/**
 * The strings read from a capture or a bundle.
 *
 * @category models
 */
export interface Readings {
  readonly observations: ReadonlyArray<Observation>
  readonly texts: ReadonlyArray<SavedText>
}

const maxMatched = 200
const cut = (value: string) => (value.length > maxMatched ? `${Str.slice(0, maxMatched)(value)}…` : value)
const sameName = (names: readonly [string, string]) =>
  Str.localeCompare(names[0], names[1], ["en"], { sensitivity: "accent" }) === 0

const hostOf = (url: string): O.Option<string> => O.map(O.liftThrowable(() => new URL(url))(), (parsed) => parsed.host)

const bodyText = (content: CaptureEntry["response"]["content"]): O.Option<string> =>
  O.flatMap(content.text, (text) =>
    O.contains(content.encoding, "base64") ? Result.getSuccess(Base64.decodeString(text)) : O.some(text)
  )

const metaTag = /<meta\s[^>]*>/gi
const metaName = /\b(?:name|property|http-equiv)\s*=\s*["']([^"']+)["']/i
const metaContent = /\bcontent\s*=\s*["']([^"']*)["']/i
const group = (match: O.Option<RegExpMatchArray>) => O.flatMap(match, (found) => O.fromNullishOr(found[1]))

const metas = (html: string): ReadonlyArray<{ readonly name: string; readonly content: string }> =>
  A.getSomes(
    A.map(A.fromIterable(Str.matchAll(html, metaTag)), ([tag]) =>
      O.zipWith(
        O.fromNullishOr(metaName.exec(tag)).pipe(group),
        O.fromNullishOr(metaContent.exec(tag)).pipe(group),
        (name, content) => ({
          name,
          content
        })
      )
    )
  )

const scriptAddress = /\.m?js(?:[?#]|$)/
const isScript = (entry: CaptureEntry) =>
  Str.includes("javascript")(entry.response.content.mimeType) ||
  O.contains(entry._resourceType, "script") ||
  scriptAddress.test(entry.request.url)

/**
 * Every string of a saved capture the fingerprint rules read, and the page and script bodies keys are read from.
 *
 * **Details**
 *
 * Reply headers that carry session state (`set-cookie`) are left out; cookies are read by name only.
 *
 * @category programs
 */
export const readCapture = (input: { readonly file: string; readonly capture: SavedCapture }): Readings => {
  const observations: Array<Observation> = []
  const texts: Array<SavedText> = []
  A.forEach(input.capture.log.entries, (entry, index) => {
    const at =
      (place: { readonly part: CapturePart; readonly name: O.Option<string> }) =>
      ({ rule, matched }: Match) =>
        Evidence.cases.Capture.make({ file: input.file, entry: index, ...place, rule, matched: cut(matched) })
    const see = (seen: { readonly surface: CapturePart; readonly value: string; readonly name?: string }) => {
      const name = O.fromUndefinedOr(seen.name)
      observations.push({ surface: seen.surface, name, value: seen.value, cite: at({ part: seen.surface, name }) })
    }
    const keep = (body: { readonly value: string; readonly script: boolean }) =>
      texts.push({ ...body, cite: ({ part, ...match }) => at({ part, name: O.none() })(match) })
    const url = entry.request.url
    const body = bodyText(entry.response.content)
    A.forEach(entry.response.headers, (header) => {
      if (!sameName([header.name, "set-cookie"])) see({ surface: "Header", value: header.value, name: header.name })
    })
    A.forEach(entry.response.cookies, (cookie) => see({ surface: "Cookie", value: "", name: cookie.name }))
    if (O.contains(entry._resourceType, "xhr") || O.contains(entry._resourceType, "fetch"))
      O.map(hostOf(url), (host) => see({ surface: "Request", value: host }))
    if (Str.includes("html")(entry.response.content.mimeType)) {
      see({ surface: "Url", value: url })
      O.map(body, (html) => {
        see({ surface: "Html", value: html })
        A.forEach(metas(html), ({ name, content }) => see({ surface: "Meta", value: content, name }))
        keep({ value: html, script: false })
      })
    } else if (isScript(entry)) {
      see({ surface: "ScriptSource", value: url })
      O.map(body, (script) => {
        see({ surface: "Script", value: script })
        keep({ value: script, script: true })
      })
    }
  })
  return { observations, texts }
}

/**
 * The strings of one saved bundle: its text as a script, for the rules, the library signatures and keys.
 *
 * @category programs
 */
export const readBundle = (input: { readonly file: string; readonly value: string }): Readings => {
  const cite = ({ part, rule, matched }: Match & { readonly part: CapturePart }) =>
    Evidence.cases.Bundle.make({ file: input.file, part, rule, matched: cut(matched) })
  return {
    observations: [
      { surface: "Script", name: O.none(), value: input.value, cite: (match) => cite({ part: "Script", ...match }) }
    ],
    texts: [{ value: input.value, script: true, cite }]
  }
}

/**
 * The TXT answers of one apex, as strings the rules' `dns` patterns read.
 *
 * @category programs
 */
export const readDns = (input: {
  readonly apex: string
  readonly answers: ReadonlyArray<string>
}): ReadonlyArray<Observation> =>
  A.map(input.answers, (answer) => ({
    surface: "Dns",
    name: O.some("TXT"),
    value: answer,
    cite: ({ rule }: Match) => Evidence.cases.Dns.make({ apex: input.apex, rule, answer: cut(answer) })
  }))

interface Pattern {
  readonly regex: RegExp
  readonly version: O.Option<string>
}

const separator = "\\;"
const parsePattern = (raw: string): O.Option<Pattern> => {
  const [source = "", ...tags] = Str.split(separator)(raw)
  const version = O.map(A.findFirst(tags, Str.startsWith("version:")), Str.slice(8))
  return O.map(O.liftThrowable(() => new RegExp(source, "i"))(), (regex): Pattern => ({ regex, version }))
}

const backReference = /\\(\d)(?:\?([^:]*):(.*))?/g
const resolveVersion = (found: { readonly template: string; readonly match: RegExpExecArray }): string =>
  A.reduce(A.fromIterable(Str.matchAll(found.template, backReference)), found.template, (version, reference) => {
    const [whole, index = "0", yes, no] = reference
    const value = O.filter(O.fromNullishOr(found.match[Number(index)]), Str.isNonEmpty)
    const resolved = P.isUndefined(yes)
      ? O.getOrElse(value, () => "")
      : O.isSome(value)
        ? yes
        : O.getOrElse(O.fromNullishOr(no), () => "")
    return Str.replace(whole, resolved)(version)
  })

interface Hit {
  readonly evidence: Evidence
  readonly version: O.Option<string>
}

interface Search {
  readonly patterns: ReadonlyArray<string>
  readonly rule: (index: number) => string
  readonly candidates: ReadonlyArray<Observation>
}

const hits = ({ patterns, rule, candidates }: Search): ReadonlyArray<Hit> =>
  A.flatMap(patterns, (raw, index) =>
    O.match(parsePattern(raw), {
      onNone: () => [],
      onSome: ({ regex, version }) =>
        A.take(
          A.getSomes(
            A.map(candidates, (seen) =>
              O.map(O.fromNullishOr(regex.exec(seen.value)), (match) => ({
                evidence: seen.cite({
                  rule: rule(index),
                  matched: Str.isEmpty(match[0]) ? O.getOrElse(seen.name, () => "") : match[0]
                }),
                version: version.pipe(
                  O.map((template) => resolveVersion({ template, match })),
                  O.filter(Str.isNonEmpty)
                )
              }))
            )
          ),
          1
        )
    })
  )

interface Keyed {
  readonly table: { readonly [name: string]: ReadonlyArray<string> }
  readonly rule: string
  readonly surface: Surface
  readonly observations: ReadonlyArray<Observation>
}

const keyedHits = ({ table, rule, surface, observations }: Keyed): ReadonlyArray<Hit> =>
  A.flatMap(R.toEntries(table), ([key, patterns]) =>
    hits({
      patterns,
      rule: (index) => `${rule}.${key}[${index}]`,
      candidates: A.filter(
        observations,
        (seen) => seen.surface === surface && O.exists(seen.name, (name) => sameName([name, key]))
      )
    })
  )

const impliedName = (raw: string) => O.getOrElse(A.head(Str.split(separator)(raw)), () => raw)

/**
 * Match the fingerprint rules against the saved strings, then add what the matched technologies imply.
 *
 * **Details**
 *
 * A technology is Observed when one of its rules matched a saved string, and Inferred when only another
 * finding's `implies` names it. Each rule cites its first match only. Cookie rules are read for a cookie's name,
 * since its value is never kept.
 *
 * @category programs
 */
export const fingerprint = (input: {
  readonly rules: TechnologyRules
  readonly observations: ReadonlyArray<Observation>
}): ReadonlyArray<StackFinding> => {
  const { rules, observations } = input
  const on = (surface: Surface) => A.filter(observations, (seen) => seen.surface === surface)
  const surfaces = {
    html: on("Html"),
    scriptSrc: on("ScriptSource"),
    scripts: on("Script"),
    url: on("Url"),
    xhr: on("Request")
  } as const
  const categories = (cats: ReadonlyArray<number>) =>
    A.getSomes(A.map(cats, (cat) => R.get(rules.categories, String(cat))))
  const fileOf = (name: string) => O.getOrElse(R.get(rules.files, name), () => "technologies")
  const observed = A.getSomes(
    A.map(R.toEntries(rules.technologies), ([name, tech]) => {
      const rule = (field: string) => `${fileOf(name)}#${name}.${field}`
      const found = [
        ...A.flatMap(R.toEntries(surfaces), ([field, candidates]) =>
          hits({ patterns: tech[field], rule: (index) => `${rule(field)}[${index}]`, candidates })
        ),
        ...keyedHits({ table: tech.headers, rule: rule("headers"), surface: "Header", observations }),
        ...keyedHits({
          table: R.map(tech.cookies, () => [""]),
          rule: rule("cookies"),
          surface: "Cookie",
          observations
        }),
        ...keyedHits({ table: tech.meta, rule: rule("meta"), surface: "Meta", observations }),
        ...keyedHits({ table: tech.dns, rule: rule("dns"), surface: "Dns", observations })
      ]
      return A.isReadonlyArrayNonEmpty(found)
        ? O.some(
            StackFinding.make({
              name,
              kind: FindingKind.Enum.Observed,
              source: "Fingerprint",
              version: A.findFirst(found, (hit) => hit.version),
              categories: categories(tech.cats),
              vulnerabilities: [],
              evidence: A.map(found, (hit) => hit.evidence)
            })
          )
        : O.none()
    })
  )
  const all: Array<StackFinding> = [...observed]
  // `all` grows while it is read, so what an implied technology implies is added too.
  for (let index = 0; index < all.length; index++) {
    const by = all[index]
    if (P.isUndefined(by)) continue
    O.map(R.get(rules.technologies, by.name), (tech) =>
      A.forEach(tech.implies, (raw, at) => {
        const name = impliedName(raw)
        if (A.some(all, (finding) => finding.name === name)) return
        all.push(
          StackFinding.make({
            name,
            kind: FindingKind.Enum.Inferred,
            source: "Fingerprint",
            version: O.none(),
            categories: O.match(R.get(rules.technologies, name), {
              onNone: () => [],
              onSome: (implied) => categories(implied.cats)
            }),
            vulnerabilities: [],
            evidence: [
              Evidence.cases.Implied.make({ by: by.name, rule: `${fileOf(by.name)}#${by.name}.implies[${at}]` })
            ]
          })
        )
      })
    )
  }
  return all
}

/**
 * Name the owner of each host the capture requested outside the target's own hosts, from the host list.
 *
 * @category programs
 */
export const classifyHosts = (input: {
  readonly file: string
  readonly capture: SavedCapture
  readonly ownHosts: ReadonlyArray<string>
  readonly hostList: string
}): ReadonlyArray<StackFinding> => {
  const seen: Array<StackFinding> = []
  A.forEach(input.capture.log.entries, (entry, index) => {
    const url = entry.request.url
    const foreign = O.filter(hostOf(url), (host) => !A.some(input.ownHosts, (own) => sameName([own, host])))
    O.map(foreign, (host) =>
      O.map(O.fromNullishOr(getEntity(url)), (entity) => {
        if (A.some(seen, (finding) => finding.name === entity.name)) return
        seen.push(
          StackFinding.make({
            name: entity.name,
            kind: FindingKind.Enum.Inferred,
            source: "HostList",
            version: O.none(),
            categories: [entity.category],
            vulnerabilities: [],
            evidence: [
              Evidence.cases.Capture.make({
                file: input.file,
                entry: index,
                part: CapturePart.Enum.Request,
                name: O.none(),
                rule: `${input.hostList}#${entity.name}`,
                matched: host
              })
            ]
          })
        )
      })
    )
  })
  return seen
}

const hasher = { sha1: (data: string) => bytesToHex(sha1(utf8ToBytes(data))) }

/**
 * Find the libraries the library signatures recognise in each saved script, with the known vulnerabilities of the
 * version found.
 *
 * @category programs
 */
export const scanLibraries = (input: {
  readonly signatures: SignatureSet
  readonly source: string
  readonly texts: ReadonlyArray<SavedText>
}): ReadonlyArray<StackFinding> => {
  const repository = R.map(input.signatures, (signature) => ({
    extractors: {
      filecontent: [...signature.extractors.filecontent],
      filecontentreplace: [...signature.extractors.filecontentreplace],
      hashes: { ...signature.extractors.hashes }
    },
    vulnerabilities: []
  }))
  const known = (found: { readonly component: string; readonly version: string }) =>
    R.get(input.signatures, found.component).pipe(
      O.map((signature) => signature.vulnerabilities),
      O.getOrElse((): ReadonlyArray<SignatureVulnerability> => []),
      A.map((vulnerability) =>
        !Retire.isAtOrAbove(found.version, vulnerability.below) &&
        O.match(vulnerability.atOrAbove, {
          onNone: () => true,
          onSome: (from) => Retire.isAtOrAbove(found.version, from)
        })
          ? O.orElse(A.head(vulnerability.identifiers.CVE), () => vulnerability.identifiers.summary)
          : O.none()
      ),
      A.getSomes
    )
  return A.flatMap(
    A.filter(input.texts, (text) => text.script),
    (text: SavedText) =>
      A.map(Retire.scanFileContent(text.value, repository, hasher), (found) =>
        StackFinding.make({
          name: found.component,
          kind: FindingKind.Enum.Observed,
          source: "LibrarySignature",
          version: O.some(found.version),
          categories: [],
          vulnerabilities: known(found),
          evidence: [
            text.cite({
              part: CapturePart.Enum.Script,
              rule: `${input.source}#${found.component}.${O.getOrElse(O.fromNullishOr(found.detection), () => "filecontent")}`,
              matched: `${found.component} ${found.version}`
            })
          ]
        })
      )
  )
}

// The first match of a marker's pattern in a text; none when the pattern does not compile or does not match.
const firstMatch: {
  (source: string): (value: string) => O.Option<RegExpMatchArray>
  (value: string, source: string): O.Option<RegExpMatchArray>
} = dual(2, (value: string, source: string): O.Option<RegExpMatchArray> =>
  O.flatMap(O.liftThrowable(() => new RegExp(source))(), (regex) => O.fromNullishOr(regex.exec(value)))
)

/**
 * Name the UI frameworks whose own markers a saved script carries (`Symbol.for` keys, expando prefixes, the version
 * a framework exports), each Observed with the marker it matched and the bundle it came from. It reads the saved
 * text only: no request, and no source map.
 *
 * @category programs
 */
export const scanMarkers = (input: {
  readonly markers: ReadonlyArray<BundleMarker>
  readonly texts: ReadonlyArray<SavedText>
}): ReadonlyArray<StackFinding> =>
  A.flatMap(
    A.filter(input.texts, (text) => text.script),
    (text: SavedText) =>
      A.flatMap(input.markers, (marker) => {
        const present = A.head(
          A.getSomes(
            A.map(marker.present, (source, index) =>
              O.map(firstMatch(text.value, source), (match) => ({ index, matched: match[0] }))
            )
          )
        )
        return O.match(present, {
          onNone: (): ReadonlyArray<StackFinding> => [],
          onSome: ({ index, matched }) => {
            const versions = A.getSomes(
              A.map(marker.version, (pattern, at) =>
                O.flatMap(firstMatch(text.value, pattern), (match) =>
                  O.map(O.fromNullishOr(match[1]), (version) => ({ version, at, matched: match[0] }))
                )
              )
            )
            return [
              StackFinding.make({
                name: marker.name,
                kind: FindingKind.Enum.Observed,
                source: "BundleMarker",
                version: O.map(A.head(versions), (found) => found.version),
                categories: marker.categories,
                vulnerabilities: [],
                evidence: [
                  text.cite({
                    part: CapturePart.Enum.Script,
                    rule: `marker#${marker.name}.present[${index}]`,
                    matched
                  }),
                  ...A.map(versions, (found) =>
                    text.cite({
                      part: CapturePart.Enum.Script,
                      rule: `marker#${marker.name}.version[${found.at}]`,
                      matched: found.matched
                    })
                  )
                ]
              })
            ]
          }
        })
      })
  )

const hostShape = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i
const asHost = (value: string): O.Option<string> => {
  const host = Str.endsWith("$")(value) ? Str.slice(0, -1)(value) : value
  return hostShape.test(host) ? O.some(host) : O.none()
}

const TokenClaims = S.StringFromBase64Url.pipe(
  S.decodeTo(
    S.fromJsonString(
      S.Struct({
        iss: S.String.pipe(S.annotateKey({ description: "The issuer's address" })),
        sub: S.Unknown.pipe(
          S.annotateKey({ description: "A subject: present on a person's token" }),
          S.OptionFromOptionalKey
        )
      })
    )
  ),
  withStatics((claims) => ({ decodeOption: S.decodeOption(claims) }))
)

interface KeyRule {
  readonly id: string
  readonly pattern: RegExp
  readonly host: (match: RegExpMatchArray) => O.Option<string>
}

const keyRules: ReadonlyArray<KeyRule> = [
  {
    // A publishable key whose body is the base64 of the host it serves.
    id: "PublishableKeyHost",
    pattern: /\bpk_(?:live|test)_([A-Za-z0-9+/=_-]{8,})/g,
    host: (match) =>
      O.some(match).pipe(
        group,
        O.flatMap((body) => Base64.decodeString(body).pipe(Result.getSuccess, O.flatMap(asHost)))
      )
  },
  {
    // A public token with no subject whose issuer is the service's address.
    id: "PublicTokenIssuer",
    pattern: /\beyJ[A-Za-z0-9_-]{4,}\.(eyJ[A-Za-z0-9_-]{4,})\.[A-Za-z0-9_-]+/g,
    host: (match) =>
      O.some(match).pipe(
        group,
        O.flatMap((claims) =>
          TokenClaims.decodeOption(claims).pipe(
            O.filter((decoded) => O.isNone(decoded.sub)),
            O.flatMap((decoded) => hostOf(decoded.iss))
          )
        )
      )
  },
  {
    // An error-reporting address that carries a public key before the host.
    id: "KeyedAddressHost",
    pattern: /https:\/\/[0-9a-f]{32}@([a-z0-9.-]+)\/\d+/g,
    host: (match) => O.some(match).pipe(group, O.flatMap(asHost))
  }
]

/**
 * Decode the public keys a page or script carries to the service they name: the host inside a publishable key,
 * the issuer of a public token with no subject, the host of a keyed error-reporting address. The host list names
 * the host's owner where it knows it. Every one is Inferred, and its evidence shows the key's first characters only.
 *
 * @category programs
 */
export const decodeKeys = (texts: ReadonlyArray<SavedText>): ReadonlyArray<StackFinding> => {
  const found: Array<StackFinding> = []
  A.forEach(texts, (text) =>
    A.forEach(keyRules, (rule) =>
      A.forEach(A.fromIterable(Str.matchAll(text.value, rule.pattern)), (match) =>
        O.map(rule.host(match), (host) => {
          const name = O.fromNullishOr(getEntity(`https://${host}/`)).pipe(
            O.map((entity) => entity.name),
            O.getOrElse(() => host)
          )
          if (A.some(found, (finding) => finding.name === name)) return
          found.push(
            StackFinding.make({
              name,
              kind: FindingKind.Enum.Inferred,
              source: "PageKey",
              version: O.none(),
              categories: [],
              vulnerabilities: [],
              evidence: [
                text.cite({
                  part: CapturePart.Enum.Key,
                  rule: `key#${rule.id}`,
                  matched: `${Str.slice(0, 12)(match[0])}… names ${host}`
                })
              ]
            })
          )
        })
      )
    )
  )
  return found
}

const mergeSame = (same: A.NonEmptyReadonlyArray<StackFinding>): StackFinding => {
  const [first] = same
  return StackFinding.make(
    Struct.assign(first, {
      kind: A.some(same, (finding) => FindingKind.is.Observed(finding.kind))
        ? FindingKind.Enum.Observed
        : FindingKind.Enum.Inferred,
      version: O.firstSomeOf(A.map(same, (finding) => finding.version)),
      vulnerabilities: A.dedupe(A.flatMap(same, (finding) => finding.vulnerabilities)),
      evidence: A.flatMap(same, (finding) => finding.evidence)
    })
  )
}

// The findings of one name and source, split by version when they give two or more: each version keeps its own
// evidence, and the evidence that gives none stays a finding of its own beside them.
const byVersion = (
  same: A.NonEmptyReadonlyArray<StackFinding>
): ReadonlyArray<A.NonEmptyReadonlyArray<StackFinding>> => {
  const versions = A.dedupe(A.getSomes(A.map(same, (finding) => finding.version)))
  return versions.length < 2
    ? [same]
    : A.getSomes(
        A.map([...A.map(versions, O.some), O.none<string>()], (version) =>
          A.match(
            A.filter(same, (finding) =>
              O.match(version, {
                onNone: () => O.isNone(finding.version),
                onSome: (wanted) => O.contains(finding.version, wanted)
              })
            ),
            { onEmpty: () => O.none(), onNonEmpty: O.some }
          )
        )
      )
}

/**
 * Merge the findings of one name, source and version into one, and order them by name
 *
 * **Details**
 *
 * Findings that give no version join the one version the others give. Two versions of one name stay two findings,
 * each with its own evidence: a disagreement is written down, not settled.
 *
 * @category programs
 */
export const mergeFindings = (findings: ReadonlyArray<StackFinding>): ReadonlyArray<StackFinding> =>
  A.sortWith(
    A.map(
      A.flatMap(R.values(A.groupBy(findings, (finding) => `${finding.source}\u0000${finding.name}`)), byVersion),
      mergeSame
    ),
    (finding) => finding.name,
    Order.String
  )

const address = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i

/**
 * The apex hosts of a target's hosts, each once, for the one DNS query each gets. An address or a one-label name
 * (`localhost`) has none.
 *
 * @category programs
 */
export const apexes = (hosts: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.dedupe(
    A.getSomes(
      A.map(hosts, (host) =>
        O.liftThrowable(() => new URL(`https://${host}/`))().pipe(
          O.map((parsed) => parsed.hostname),
          O.flatMap((name) =>
            address.test(name) || !Str.includes(".")(name) ? O.none() : O.some(getRootDomain(`https://${name}/`))
          )
        )
      )
    )
  )
