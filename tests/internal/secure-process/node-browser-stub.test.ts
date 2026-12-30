import packageJSON from '../../../package.json';
import * as real from '../../../src/internal/secure-process/node';
import * as stub from '../../../src/internal/secure-process/node.browser';

describe('internal/secure-process/node.browser', () => {
  test('stubs every export of internal/secure-process/node', () => {
    expect(Object.keys(stub).sort()).toEqual(Object.keys(real).sort());
  });

  test('package.json gives it to a bundler for the browser', () => {
    expect(packageJSON.browser).toMatchObject({
      './internal/secure-process/node.js': './internal/secure-process/node.browser.js',
      './internal/secure-process/node.mjs': './internal/secure-process/node.browser.mjs',
    });
  });

  test.each<[string, () => unknown]>([
    ['Programs.notInside', () => stub.Programs.notInside([])],
    ['SecureProcessError', () => new stub.SecureProcessError('closed', '')],
    ['args', () => stub.args``],
  ])('%s throws on use', (name, use) => {
    expect(use).toThrow(`${name} requires Node.js or a Node-compatible runtime`);
  });
});
