fix(environments): fail a `write` or `edit` that the memory store does not save

In the environment worker, a `write` or `edit` of a memory file now uploads the content first. If the store refuses it, another session changed the memory, or the store does not confirm the upload within 30 seconds, the call returns an error with the reason. The change is then not made to the file. After a conflict, the worker downloads the other session's version at once. If the store saved an upload that it did not confirm, the next sync downloads that version.

The call also fails for the store's `.anthropic-memory-store` file under any spelling of its name, a path with a backslash, and a folder that lost that file. A memory whose name is another spelling of `.anthropic-memory-store` no longer syncs. A memory file written by `write` or `edit` is readable only by its owner.

After the first download, each try of a background sync request now times out after 30 seconds, even if the client's `timeout` is longer.
