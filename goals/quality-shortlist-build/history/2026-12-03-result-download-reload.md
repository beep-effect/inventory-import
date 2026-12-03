---
type: History
title: "Result offers Reload when its CSV writer cannot load"
description: "The Result download in row 38 uses the client’s typed chunk loader and Reload action."
---

# Result download

The Result folder moved before the rest of ui-grammar step 12. Its download now uses the client's `loadChunk` when it asks for the CSV writer. A rejected module load reaches the existing error toast as `ChunkNotLoaded`, which offers Reload. A failure while writing or saving the CSV follows its original path. The upload, reader, Match and stored conversation findings remain in row 38.

In Chromium, confirmed 155 items from the messy sample and pressed **Download 45 not imported**. With only the CSV writer's module request withheld, the toast read **A newer version is out** and **The file was not saved. Reload to carry on.** Pressed **Reload** after releasing the request. The same Result opened and the next press downloaded `not-imported-items_messy.csv`.
