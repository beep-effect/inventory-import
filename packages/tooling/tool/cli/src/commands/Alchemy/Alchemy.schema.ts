/**
 * The Alchemy packages this repository keeps as files (`vendor/alchemy`), as `beep vendor alchemy` reads and writes
 * them: `sources.json`, the pin (the commit and one entry for each file kept); the part of a package's manifest a move
 * reads; one member of a package's tarball as Python's `tarfile` read it; and the hosts an install asked the refusing
 * proxy for.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CivilDay } from "../../internal/time.ts"

const text = (description: string) => S.String.pipe(S.annotateKey({ description }))
const count = (description: string) => S.Int.pipe(S.annotateKey({ description }))

/**
 * One file kept: the package, its version and licence, the file's name here, its size and SHA-256, the address the
 * registry served it from (which names the SHA-256 of those bytes), their size, and how many sibling addresses its
 * manifest had replaced (0: the file is the registry's own bytes).
 *
 * @category schemas
 */
export class PinnedPackage extends S.Class<PinnedPackage, { readonly brand: unique symbol }>($I.id("PinnedPackage"))(
  {
    package: text("The package's name"),
    version: text("Its version, as its manifest states it"),
    license: S.NullOr(S.String).pipe(S.annotateKey({ description: "Its licence, as its manifest states it" })),
    file: text("The file kept in vendor/alchemy"),
    bytes: count("The size of the file kept"),
    sha256: text("The SHA-256 of the file kept, in hexadecimal"),
    registryAddress: text("The address the registry served the package from"),
    registryBytes: count("The size of what the registry served"),
    addressesRewritten: count("How many sibling addresses its manifest had replaced")
  },
  { description: "One Alchemy package kept as a file, as sources.json lists it" }
) {}

/** `PinnedPackage` as it is written. */
export declare namespace PinnedPackage {
  export interface Encoded {
    readonly package: string
    readonly version: string
    readonly license: string | null
    readonly file: string
    readonly bytes: number
    readonly sha256: string
    readonly registryAddress: string
    readonly registryBytes: number
    readonly addressesRewritten: number
  }
}

/**
 * `vendor/alchemy/sources.json`: the commit of the library's `main`, the day it was pinned, and every file kept.
 *
 * @category schemas
 */
export class Pin extends S.Class<Pin, { readonly brand: unique symbol }>($I.id("Pin"))(
  {
    commit: text("The library's commit, its first seven characters"),
    pinnedOn: CivilDay.pipe(S.annotateKey({ description: "The local calendar day of the move" })),
    packages: S.Array(PinnedPackage).pipe(S.annotateKey({ description: "Every file kept, by package name" }))
  },
  { description: "The commit the Alchemy packages are pinned to, and every file kept" }
) {
  static readonly encodeEffect = S.encodeEffect(Pin)
  static readonly FromJson = S.fromJsonString(Pin).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/** `Pin` as it is written. */
export declare namespace Pin {
  export interface Encoded {
    readonly commit: string
    readonly pinnedOn: string
    readonly packages: ReadonlyArray<PinnedPackage.Encoded>
  }
}

const dependencies = (description: string) =>
  S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description }), S.optionalKey)

/**
 * The part of a package's manifest a move reads: its version and licence, and what it depends on.
 *
 * @category schemas
 */
export class PackageManifest extends S.Class<PackageManifest, { readonly brand: unique symbol }>(
  $I.id("PackageManifest")
)(
  {
    version: text("The package's version"),
    license: S.Unknown.pipe(S.annotateKey({ description: "Its licence, whatever the manifest holds" }), S.optionalKey),
    dependencies: dependencies("What it depends on"),
    devDependencies: dependencies("What it is developed with"),
    peerDependencies: dependencies("What it needs beside it"),
    optionalDependencies: dependencies("What it uses when it is there"),
    peerDependenciesMeta: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Which of its peers are optional" }),
      S.optionalKey
    )
  },
  { description: "A package's manifest, the parts a move of the pin reads" }
) {}

/** `PackageManifest` as it is written. */
export declare namespace PackageManifest {
  export interface Encoded {
    readonly version: string
    readonly license?: unknown
    readonly dependencies?: { readonly [x: string]: unknown }
    readonly devDependencies?: { readonly [x: string]: unknown }
    readonly peerDependencies?: { readonly [x: string]: unknown }
    readonly optionalDependencies?: { readonly [x: string]: unknown }
    readonly peerDependenciesMeta?: { readonly [x: string]: unknown }
  }
}

/**
 * One member of a tarball, as Python's `tarfile` reads it: the header's fields, the ustar prefix joined to the name,
 * and a regular file's bytes. Writing the members back out in order gives the archive a move keeps
 * (`AlchemyTar.rules.ts`).
 *
 * @category schemas
 */
export class TarMember extends S.Class<TarMember, { readonly brand: unique symbol }>($I.id("TarMember"))(
  {
    name: text("Its path, a directory's without its trailing slash"),
    mode: count("Its mode, as the header states it"),
    uid: count("Its owner's number"),
    gid: count("Its group's number"),
    size: count("Its size, as the header states it"),
    mtime: count("When it was changed, in seconds since 1970"),
    type: count("Its type flag, one byte"),
    linkname: text("What a link points at"),
    uname: text("Its owner's name"),
    gname: text("Its group's name"),
    devmajor: count("A device's major number"),
    devminor: count("A device's minor number"),
    content: S.Option(S.Uint8Array).pipe(S.annotateKey({ description: "A regular file's bytes; none for the rest" }))
  },
  { description: "One member of a tarball, as Python's tarfile reads it" }
) {}

/** `TarMember` as it is written. */
export declare namespace TarMember {
  export interface Encoded {
    readonly name: string
    readonly mode: number
    readonly uid: number
    readonly gid: number
    readonly size: number
    readonly mtime: number
    readonly type: number
    readonly linkname: string
    readonly uname: string
    readonly gname: string
    readonly devmajor: number
    readonly devminor: number
    readonly content: O.Option<Uint8Array>
  }
}

/**
 * The verdict the refusing proxy gave one request: a tunnel to the host, the registry refused, or plain HTTP refused.
 *
 * @category schemas
 */
export const ProxyVerdict = LiteralKit(["Reached", "Refused", "RefusedPlainHttp"]).pipe(
  $I.annotate("ProxyVerdict", { description: "What the refusing proxy did with one request" }),
  withStatics((schema) => ({
    /**
     * What the run prints for each verdict.
     *
     * @category models
     */
    proxyVerdictWords: schema.match({
      Reached: () => "reached",
      Refused: () => "refused",
      RefusedPlainHttp: () => "refused, plain HTTP"
    })
  }))
)

/** The decoded value of `ProxyVerdict`. */
export type ProxyVerdict = typeof ProxyVerdict.Type

/** `ProxyVerdict` as it is written. */
export declare namespace ProxyVerdict {
  export type Encoded = "Reached" | "Refused" | "RefusedPlainHttp"
}

/**
 * One request the proxy was sent: what it did, and the host (or, for plain HTTP, the target) asked for.
 *
 * @category schemas
 */
export class ProxyAsked extends S.Class<ProxyAsked, { readonly brand: unique symbol }>($I.id("ProxyAsked"))(
  {
    verdict: ProxyVerdict.pipe(S.annotateKey({ description: "What the proxy did" })),
    host: text("The host asked for, or a plain request's target")
  },
  { description: "One request the refusing proxy was sent" }
) {
  static readonly equivalence = S.toEquivalence(ProxyAsked)
}

/** `ProxyAsked` as it is written. */
export declare namespace ProxyAsked {
  export interface Encoded {
    readonly verdict: ProxyVerdict.Encoded
    readonly host: string
  }
}

/**
 * The part of an installed package's manifest the install without the registry reads: its version, and the notice a
 * kept file's manifest carries.
 *
 * @category schemas
 */
export class InstalledManifest extends S.Class<InstalledManifest, { readonly brand: unique symbol }>(
  $I.id("InstalledManifest")
)(
  {
    version: S.Unknown.pipe(S.annotateKey({ description: "The version installed" }), S.optionalKey),
    "//": S.Unknown.pipe(S.annotateKey({ description: "The notice of a kept file, when it has one" }), S.optionalKey)
  },
  { description: "An installed package's version and notice" }
) {}

/** `InstalledManifest` as it is written. */
export declare namespace InstalledManifest {
  export interface Encoded {
    readonly version?: unknown
    readonly "//"?: unknown
  }
}

/**
 * A file the registry serves: the package, and the SHA-256 of its bytes, which its address names.
 *
 * @category schemas
 */
export class RegistryFile extends S.Opaque<RegistryFile, { readonly brand: unique symbol }>()(
  S.Struct({
    package: text("The package's name, its scope included"),
    sha256: text("The SHA-256 of the file's bytes, as 64 lowercase hex digits")
  }).pipe($I.annotate("RegistryFile", { description: "A file the registry serves, by package and SHA-256" }))
) {}

/** The encoded value of `RegistryFile`, written out. */
export declare namespace RegistryFile {
  export interface Encoded {
    readonly package: string
    readonly sha256: string
  }
}

/** An address of the registry: `https://pkg.alchemy.run/<package>/-/<64 hex>.tgz`. */
const registryAddress = /^https:\/\/pkg\.alchemy\.run\/((?:@[^/]+\/)?[^/]+)\/-\/([0-9a-f]{64})\.tgz$/

/**
 * An address the registry serves a file from, read into its package and SHA-256; written back as the same address.
 *
 * @example S.decodeOption(RegistryAddress)("https://pkg.alchemy.run/alchemy/-/<64 hex>.tgz") // Some({ package: "alchemy", sha256: "<64 hex>" })
 * @category schemas
 */
export const RegistryAddress = S.String.pipe(
  S.decodeTo(S.toType(RegistryFile), {
    decode: SchemaGetter.transformEffect((spec: string) =>
      Effect.mapError(
        Effect.fromOption(
          O.flatMap(Str.match(registryAddress)(spec), (found) =>
            O.map(O.all({ package: A.get(found, 1), sha256: A.get(found, 2) }), RegistryFile.make)
          )
        ),
        () => new SchemaIssue.InvalidValue({ message: "no address of pkg.alchemy.run" }, O.some(spec))
      )
    ),
    encode: SchemaGetter.transform(
      (file: RegistryFile.Encoded) => `https://pkg.alchemy.run/${file.package}/-/${file.sha256}.tgz`
    )
  }),
  $I.annotate("RegistryAddress", { description: "An address of the registry, read into its package and SHA-256" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/** The decoded value of `RegistryAddress`. */
export type RegistryAddress = typeof RegistryAddress.Type

/** The encoded value of `RegistryAddress`, written out. */
export declare namespace RegistryAddress {
  export type Encoded = string
}

/**
 * A version asked for that is a pinned one: `<version>-<seven hex>`.
 *
 * @category schemas
 */
export const PinnedSpec = S.String.check(
  S.isPattern(/^.+-[0-9a-f]{7}$/, { expected: "a version of the form <version>-<seven hex>" })
).pipe(
  $I.annotate("PinnedSpec", { description: "A pinned version asked for, <version>-<seven hex>" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `PinnedSpec`. */
export type PinnedSpec = typeof PinnedSpec.Type

/** The encoded value of `PinnedSpec`, written out. */
export declare namespace PinnedSpec {
  export type Encoded = string
}

/**
 * A commit of the library as a move asks for it: seven to forty lowercase hex characters.
 *
 * @category schemas
 */
export const CommitSha = S.String.check(
  S.isPattern(/^[0-9a-f]{7,40}$/, { expected: "seven to forty lowercase hex characters" })
).pipe(
  $I.annotate("CommitSha", { description: "A commit of the library, seven to forty hex characters" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `CommitSha`. */
export type CommitSha = typeof CommitSha.Type

/** The encoded value of `CommitSha`, written out. */
export declare namespace CommitSha {
  export type Encoded = string
}
