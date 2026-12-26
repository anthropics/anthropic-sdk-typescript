import { inspect } from 'node:util';
import { buildHeaders, type HeadersLike, type NullableHeaders } from '@anthropic-ai/sdk/internal/headers';

function inspectNullableHeaders(headers: NullableHeaders) {
  return `NullableHeaders {${[
    ...[...headers.values.entries()].map(([name, value]) => ` ${inspect(name)}: ${inspect(value)}`),
    ...[...headers.nulls].map((name) => ` ${inspect(name)}: null`),
  ].join(', ')} }`;
}

describe('buildHeaders', () => {
  test.each<[HeadersLike]>([
    [{ Authorization: 'Bearer made-up-secret\nmore' }],
    [{ Authorization: 'Bearer \r\nmade-up-secret' }],
    [{ Authorization: ['Bearer made-up-secret\0'] }],
    [[['Authorization', 'Bearer made-up-secret\rmore']]],
  ])('names the header and not the value that it refuses: %j', (headers) => {
    let error: unknown;

    try {
      buildHeaders([headers]);
    } catch (e) {
      error = e;
    }

    expect(error).toBeInstanceOf(TypeError);
    expect(inspect(error)).toContain('`Authorization` header');
    expect(inspect(error)).not.toContain('made-up-secret');
  });

  const cases: [HeadersLike[], string][] = [
    [[new Headers({ 'content-type': 'text/plain' })], `NullableHeaders { 'content-type': 'text/plain' }`],
    [
      [
        {
          'content-type': 'text/plain',
        },
        {
          'Content-Type': undefined,
        },
      ],
      `NullableHeaders { 'content-type': 'text/plain' }`,
    ],
    [
      [
        {
          'content-type': 'text/plain',
        },
        {
          'Content-Type': null,
        },
      ],
      `NullableHeaders { 'content-type': null }`,
    ],
    [
      [
        {
          cookie: 'name1=value1',
          Cookie: 'name2=value2',
        },
      ],
      `NullableHeaders { 'cookie': 'name2=value2' }`,
    ],
    [
      [
        {
          cookie: 'name1=value1',
          Cookie: undefined,
        },
      ],
      `NullableHeaders { 'cookie': 'name1=value1' }`,
    ],
    [
      [
        {
          cookie: ['name1=value1', 'name2=value2'],
        },
      ],
      `NullableHeaders { 'cookie': 'name1=value1; name2=value2' }`,
    ],
    [
      [
        {
          'x-foo': ['name1=value1', 'name2=value2'],
        },
      ],
      `NullableHeaders { 'x-foo': 'name1=value1, name2=value2' }`,
    ],
    [
      [
        [
          ['cookie', 'name1=value1'],
          ['cookie', 'name2=value2'],
          ['Cookie', 'name3=value3'],
        ],
      ],
      `NullableHeaders { 'cookie': 'name1=value1; name2=value2; name3=value3' }`,
    ],
    [[{ authorization: 'Bearer token\r\n' }], `NullableHeaders { 'authorization': 'Bearer token' }`],
    [[undefined], `NullableHeaders { }`],
    [[null], `NullableHeaders { }`],
  ];
  for (const [input, expected] of cases) {
    test(expected, () => {
      expect(inspectNullableHeaders(buildHeaders(input))).toEqual(expected);
    });
  }
});

describe('buildHeaders APPEND_HEADERS (x-stainless-helper)', () => {
  const cases: [HeadersLike[], string][] = [
    [
      [{ 'x-stainless-helper': 'a' }, { 'x-stainless-helper': 'b' }],
      `NullableHeaders { 'x-stainless-helper': 'a, b' }`,
    ],
    [
      [{ 'X-Stainless-Helper': 'a' }, { 'x-stainless-helper': 'b' }],
      `NullableHeaders { 'x-stainless-helper': 'a, b' }`,
    ],
    [
      [{ 'x-stainless-helper': 'a' }, { 'x-stainless-helper': 'a' }],
      `NullableHeaders { 'x-stainless-helper': 'a' }`,
    ],
    [
      [{ 'x-stainless-helper': 'a, b' }, { 'x-stainless-helper': 'b, c' }],
      `NullableHeaders { 'x-stainless-helper': 'a, b, c' }`,
    ],
    [
      [{ 'x-stainless-helper': 'a' }, { 'x-stainless-helper': null }],
      `NullableHeaders { 'x-stainless-helper': null }`,
    ],
  ];
  for (const [input, expected] of cases) {
    test(expected, () => {
      expect(inspectNullableHeaders(buildHeaders(input))).toEqual(expected);
    });
  }
});
