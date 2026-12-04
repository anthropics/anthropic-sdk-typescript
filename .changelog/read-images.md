fix(tools): return images and PDFs from the agent toolset read tool as content blocks

The `read` tool used to return a PNG, JPEG, GIF, WebP or PDF file as garbled text. It now returns an `image` or `document` block, and takes the media type from the file's first bytes, so a text file named `.png` is still read as text. Two new options on `AgentToolContext` cap the size of these files: `maxImageBase64Bytes` (5 MiB by default) and `maxPdfBytes` (20 MiB by default).

`read` and `edit` now refuse text that isn't valid UTF-8. `read` used to return it with the invalid bytes replaced, and `edit` used to save the file that way. Both check the whole file, except that a `read` with `view_range` of a file over the size cap checks only the selected lines.
