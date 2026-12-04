---
name: collect-with-a-filter
subject: "Collecting accepted values from a pure reader."
requirement: "Use a Result-returning reader directly with A.filterMap, or adapt a unary Option reader with Filter.fromPredicateOption, when this removes a map-and-compact pass or repeated extraction."
applicability: "Owned TypeScript. Preserve indices, evaluation order and meaningful failures. Keep existing collections of Options and simple boolean filtering."
purpose: "Keep acceptance and extraction together and avoid intermediate collections."
---

A.getSomes(A.map(lines, readLine)) can use A.filterMap(lines, Filter.fromPredicateOption(readLine)) for a unary reader. A map callback that uses its index needs that same index after migration.
