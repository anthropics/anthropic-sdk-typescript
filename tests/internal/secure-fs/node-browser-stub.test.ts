import packageJSON from '../../../package.json';
import * as real from '../../../src/internal/secure-fs/node';
import * as stub from '../../../src/internal/secure-fs/node.browser';

describe('internal/secure-fs/node.browser', () => {
  test('stubs every export of internal/secure-fs/node', () => {
    expect(Object.keys(stub).sort()).toEqual(Object.keys(real).sort());
  });

  test('package.json gives it to a bundler for the browser', () => {
    expect(packageJSON.browser).toMatchObject({
      './internal/secure-fs/node.js': './internal/secure-fs/node.browser.js',
      './internal/secure-fs/node.mjs': './internal/secure-fs/node.browser.mjs',
    });
  });

  test.each<[string, () => unknown]>([
    ['TrustedPath.home', () => stub.TrustedPath.home()],
    ['SecureFSError', () => new stub.SecureFSError('io', '')],
    ['readSecretFile', () => stub.readSecretFile(real.TrustedPath.home())],
  ])('%s throws on use', (name, use) => {
    expect(use).toThrow(`${name} requires Node.js or a Node-compatible runtime`);
  });
});
