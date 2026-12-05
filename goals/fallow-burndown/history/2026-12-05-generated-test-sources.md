---
type: History
title: Package source ownership for generated tests
description: Trace the duplicate package discovery in the example and Encoded test generators and check nested package ownership.
---

# Package source ownership for generated tests

Fallow found a 188-token duplicate in the documentation example and Encoded comparison generators
on `f5b83a78f`. Both still ran the same zero-delimited git listing on `742e49ecc`, removed the
same excluded paths and hashed kit files, and sorted folders containing package manifests. Both
selected TypeScript sources under each package's own `src` directory, excluded declarations, and
assigned files beneath a nested package to the deepest matching package.
[Duplicate report](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/artifacts/15932081471)

The fixture on `c87a15a57` puts a package inside its parent's `src` directory and a declaration file
alongside the parent's source. Generating comparisons for the parent must write its own schema
comparison, omit the nested schema and declaration file, and leave the nested package's output
absent. Each command retains its own findings for a failed git listing or a requested folder
without a package, along with its own checks for missing, stale and obsolete output.
