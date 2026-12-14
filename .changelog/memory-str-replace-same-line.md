fix(tools): reject an `old_str` that appears twice on one line in the memory tool's `str_replace`

It used to replace the first one. An empty `old_str` now only works on an empty file.
