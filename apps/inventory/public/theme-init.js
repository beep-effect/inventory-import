/**
 * Sets the theme class before first paint so the page never flashes the wrong one.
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
