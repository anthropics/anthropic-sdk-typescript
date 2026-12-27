import { describe, expect, test } from 'vitest';
import { LineDecoder } from '@anthropic-ai/sdk/internal/decoders/line';

describe('LineDecoder linear buffering and edge cases', () => {
  test('decodes a 4 MB JSONL line split into 1,024 x 4 KB chunks in linear time', () => {
    const chunkCount = 1024;
    const chunkSize = 4096;
    const prefix = '{"custom_id":"req-001","result":{"type":"succeeded","payload":"';
    const suffix = '"}}';
    const payloadLength = chunkCount * chunkSize - prefix.length - suffix.length;
    const fullLine = `${prefix}${'a'.repeat(payloadLength)}${suffix}`;

    const encoded = new TextEncoder().encode(fullLine);
    expect(encoded.byteLength).toBe(chunkCount * chunkSize);

    const chunks: Uint8Array[] = [];
    for (let offset = 0; offset < encoded.byteLength; offset += chunkSize) {
      chunks.push(encoded.subarray(offset, offset + chunkSize));
    }
    expect(chunks).toHaveLength(chunkCount);

    // Warm up TextDecoder / JIT with a tiny line.
    const warmup = new LineDecoder();
    warmup.decode('{"warmup":true}\n');

    const decoder = new LineDecoder();
    const lines: string[] = [];

    const startNs = process.hrtime.bigint();
    for (const chunk of chunks) {
      lines.push(...decoder.decode(chunk));
    }
    lines.push(...decoder.flush());
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;

    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(fullLine);
    expect(elapsedMs).toBeLessThan(250);
  });

  test('does not corrupt queued bytes when caller reuses the same Uint8Array buffer', () => {
    const decoder = new LineDecoder();
    const sharedBuf = new Uint8Array(8);
    sharedBuf.set(new TextEncoder().encode('hello   '));
    expect(decoder.decode(sharedBuf.subarray(0, 5))).toEqual([]);

    // Overwrite caller buffer before next decode() — must not corrupt queued "hello"
    sharedBuf.set(new TextEncoder().encode(' world!\n'));
    expect(decoder.decode(sharedBuf)).toEqual(['hello world!']);

    // Also verify trailing partial line after a newline is isolated from caller mutation
    sharedBuf.set(new TextEncoder().encode('ok\ntail '));
    expect(decoder.decode(sharedBuf.subarray(0, 7))).toEqual(['ok']);
    sharedBuf.fill(0x58); // 'X'
    expect(decoder.flush()).toEqual(['tail']);
  });

  test('handles CRLF split across chunk boundaries (\\r at end of chunk 1, \\n at start of chunk 2)', () => {
    const decoder = new LineDecoder();
    expect(decoder.decode('first-line\r')).toEqual([]);
    expect(decoder.decode('\nsecond-line\r')).toEqual(['first-line']);
    expect(decoder.decode('\n')).toEqual(['second-line']);
    expect(decoder.flush()).toEqual([]);
  });

  test('handles multi-line chunks with trailing partial line and flush()', () => {
    const decoder = new LineDecoder();
    expect(decoder.decode('line1\nline2\r\nline3\npart')).toEqual(['line1', 'line2', 'line3']);
    expect(decoder.decode('ial-4')).toEqual([]);
    expect(decoder.flush()).toEqual(['partial-4']);
    expect(decoder.flush()).toEqual([]);
  });

  test('handles empty, null, and undefined chunks without corrupting pending buffer', () => {
    const decoder = new LineDecoder();
    expect(decoder.decode(null)).toEqual([]);
    expect(decoder.decode(undefined)).toEqual([]);
    expect(decoder.decode('')).toEqual([]);
    expect(decoder.decode(new Uint8Array(0))).toEqual([]);
    expect(decoder.decode('hello')).toEqual([]);
    expect(decoder.decode('')).toEqual([]);
    expect(decoder.decode(new Uint8Array(0))).toEqual([]);
    expect(decoder.decode(' world\n')).toEqual(['hello world']);
    expect(decoder.flush()).toEqual([]);
  });

  test('handles flush() on empty decoder and trailing single \\r', () => {
    const emptyDecoder = new LineDecoder();
    expect(emptyDecoder.flush()).toEqual([]);

    const crDecoder = new LineDecoder();
    expect(crDecoder.decode('alpha\r')).toEqual([]);
    expect(crDecoder.decode('beta')).toEqual([]);
    expect(crDecoder.flush()).toEqual(['alpha', 'beta']);
    expect(crDecoder.flush()).toEqual([]);
  });

  test('preserves multi-byte UTF-8 sequences split across delimiter-free chunks', () => {
    const decoder = new LineDecoder();
    const text = 'こんにちは世界-🚀-batch';
    const bytes = new TextEncoder().encode(text);
    // Feed 1 byte at a time with no delimiter, then flush.
    for (let i = 0; i < bytes.length; i++) {
      expect(decoder.decode(bytes.subarray(i, i + 1))).toEqual([]);
    }
    expect(decoder.flush()).toEqual([text]);
  });
});
