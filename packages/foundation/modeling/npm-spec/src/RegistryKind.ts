/**
 * Registry URL classification: the public npm registry, GitHub Packages, JSR, or a custom host.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The public npm registry, used when a read names no other.
 *
 * **Example** (Read the default registry URL)
 *
 * ```ts
 * import { DEFAULT_REGISTRY } from "@beep/npm-spec/RegistryKind"
 *
 * void DEFAULT_REGISTRY
 * ```
 *
 * @category constants
 */
export const DEFAULT_REGISTRY = "https://registry.npmjs.org"

/**
 * Which well-known registry a URL points at.
 *
 * **Details**
 *
 * The distinction is behavioral: npm's `--provenance` applies only to the public npm registry, GitHub Packages needs
 * `_authToken` auth, and JSR is not an npm-protocol registry.
 *
 * **Example** (Decode a known registry kind)
 *
 * ```ts
 * import { RegistryKind } from "@beep/npm-spec/RegistryKind"
 *
 * RegistryKind.is("GithubPackages")
 * ```
 *
 * @see {@link RegistryKind.Encoded} for the input alternatives including `"Npm"` and `"GithubPackages"`
 * @category models
 */
export const RegistryKind = LiteralKit(["Npm", "GithubPackages", "Jsr", "Custom"]).pipe(
  $I.annotate("RegistryKind", { description: "Which well-known registry a URL points at." })
)

export type RegistryKind = typeof RegistryKind.Type
export declare namespace RegistryKind {
  /**
   * `RegistryKind` as it is encoded.
   *
   * @see {@link RegistryKind} for the schema that distinguishes the cases including `"Npm"` and `"GithubPackages"`
   * @category models
   */
  export type Encoded = "Npm" | "GithubPackages" | "Jsr" | "Custom"
}

const parseUrl = O.liftThrowable((value: string): URL => new URL(value))

const lowerCasedHostnameRetryingABareHostWithAScheme = (registry: string): O.Option<string> =>
  parseUrl(registry).pipe(
    O.orElse(() => parseUrl(`https://${registry}`)),
    O.map((url) => url.hostname)
  )

const isDomainOrADotGuardedSubdomain: {
  (hostname: O.Option<string>, domain: string): boolean
  (domain: string): (hostname: O.Option<string>) => boolean
} = dual(2, (hostname: O.Option<string>, domain: string): boolean =>
  O.exists(hostname, (host) => host === domain || Str.endsWith(`.${domain}`)(host))
)

/**
 * Classify a registry URL.
 *
 * **Details**
 *
 * An absent or empty registry classifies as `"Npm"`, matching every npm client's default and
 * {@link DEFAULT_REGISTRY}.
 *
 * **Example** (Classify public and custom registry URLs)
 *
 * ```ts
 * import { classifyRegistry } from "@beep/npm-spec/RegistryKind"
 *
 * classifyRegistry("https://registry.npmjs.org/")
 * classifyRegistry("https://npm.pkg.github.com/")
 * classifyRegistry("https://npm.jsr.io/")
 * classifyRegistry("https://registry.example.com/")
 * ```
 *
 * @category converting
 */
export const classifyRegistry = (registry: string | undefined): RegistryKind =>
  O.match(O.fromUndefinedOr(registry), {
    onNone: () => "Npm",
    onSome: (value) => {
      if (Str.isEmpty(value)) return "Npm"
      const hostname = lowerCasedHostnameRetryingABareHostWithAScheme(value)
      if (isDomainOrADotGuardedSubdomain(hostname, "npmjs.org")) return "Npm"
      if (isDomainOrADotGuardedSubdomain(hostname, "pkg.github.com")) return "GithubPackages"
      if (isDomainOrADotGuardedSubdomain(hostname, "jsr.io")) return "Jsr"
      return "Custom"
    }
  })

const withoutScheme = (registry: string): string =>
  Str.startsWith("https://")(registry)
    ? Str.slice(8)(registry)
    : Str.startsWith("http://")(registry)
      ? Str.slice(7)(registry)
      : registry

const beforeFirstSlashScannedNotRegexMatched = (value: string): string =>
  O.match(Str.indexOf("/")(value), {
    onNone: () => value,
    onSome: (slash) => Str.slice(0, slash)(value)
  })

/**
 * The host of a registry URL, for use as a label.
 *
 * **Details**
 *
 * Preserves the port so two custom registries on the same host with different ports stay distinct. Falls back to
 * stripping the scheme and everything from the first `/` when the input does not parse as a URL.
 *
 * **Example** (Preserve a custom registry port)
 *
 * ```ts
 * import { registryHost } from "@beep/npm-spec/RegistryKind"
 *
 * registryHost("https://registry.example.com:4873/path")
 * ```
 *
 * @category formatting
 */
export const registryHost = (registry: string): string =>
  O.match(parseUrl(registry), {
    onNone: () => beforeFirstSlashScannedNotRegexMatched(withoutScheme(registry)),
    onSome: (url) => url.host
  })

/**
 * A compact label for a registry: `npm`, `github`, `jsr`, or the host.
 *
 * **Details**
 *
 * Collapses well-known registries to short labels and falls back to {@link registryHost} for custom hosts.
 *
 * **Example** (Label a known registry and reject a look-alike)
 *
 * ```ts
 * import { registryShortLabel } from "@beep/npm-spec/RegistryKind"
 *
 * registryShortLabel("https://npm.pkg.github.com/")
 * registryShortLabel("https://evil-npmjs.org/")
 * ```
 *
 * @category formatting
 */
export const registryShortLabel = (registry: string): string =>
  RegistryKind.match(classifyRegistry(registry), {
    Npm: () => "npm",
    GithubPackages: () => "github",
    Jsr: () => "jsr",
    Custom: () => registryHost(registry)
  })

/**
 * A human-readable display name for a registry: `npm`, `GitHub Packages`, `JSR`, or the host.
 *
 * **Details**
 *
 * Absent or empty registries explicitly resolve to `"npm"`.
 *
 * **Example** (Render configured and default registry names)
 *
 * ```ts
 * import { registryDisplayName } from "@beep/npm-spec/RegistryKind"
 *
 * registryDisplayName("https://npm.pkg.github.com/")
 * registryDisplayName(undefined)
 * ```
 *
 * @category formatting
 */
export const registryDisplayName = (registry: string | null | undefined): string =>
  O.match(O.fromNullishOr(registry), {
    onNone: () => "npm",
    onSome: (value) =>
      Str.isEmpty(value)
        ? "npm"
        : RegistryKind.match(classifyRegistry(value), {
            Npm: () => "npm",
            GithubPackages: () => "GitHub Packages",
            Jsr: () => "JSR",
            Custom: () => registryHost(value)
          })
  })
