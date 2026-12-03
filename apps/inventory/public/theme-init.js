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
  const root = document.documentElement
  const shipped = (root.dataset.readerLanguages || root.lang).split(" ")
  if (!language || !shipped.includes(language)) {
    language = root.lang
    for (const preference of navigator.languages) {
      const parts = preference.toLowerCase().split("-")
      const regional = shipped.find((tag) => tag.toLowerCase() === parts.slice(0, 2).join("-"))
      const match = regional || shipped.find((tag) => tag === parts[0])
      if (match) {
        language = match
        break
      }
    }
  }
  document.documentElement.lang = language
  Object.assign(window, { initialReaderLanguage: language })
})()
