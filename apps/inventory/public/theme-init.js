/**
 * Sets the theme and likely reader language before first paint.
 * A file rather than an inline script, so the content security policy can forbid inline scripts.
 *
 * @packageDocumentation
 */

try {
  var t = localStorage.getItem("theme")
  // Dark and System as stored now, dark and system as a browser stored them before the words were PascalCase.
  var dark = t === "Dark" || t === "dark"
  var system = t === "System" || t === "system"
  if (dark || (system && matchMedia("(prefers-color-scheme: dark)").matches)) {
    document.documentElement.classList.add("dark")
  }
} catch (e) {}

;(() => {
  // This hint is local to this browser. The decoded session supplies the authoritative language.
  let language
  try {
    language = localStorage.getItem("reader-language")
  } catch {}
  if (language !== "en" && language !== "es" && language !== "es-MX") {
    language = "en"
    for (const preference of navigator.languages) {
      const [base, region] = preference.toLowerCase().split("-")
      if (base === "en") break
      if (base === "es") {
        language = region === "mx" ? "es-MX" : "es"
        break
      }
    }
  }
  document.documentElement.lang = language
  Object.assign(window, { initialReaderLanguage: language })
})()
