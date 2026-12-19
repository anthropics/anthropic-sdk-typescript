fix(streaming): preserve initial message events during accumulation

The `message_start` event retains its original content, usage and stop metadata while the final message accumulates. Buffered event iterators can be serialized and replayed with `fromReadableStream()` without duplicating text or content blocks.
