/** What a stand-in for browsers exports in place of a value that needs Node. Every use throws. */
export function unavailable<T extends object>(name: string): T {
  const refuse = (what: string): never => {
    throw new Error(`${what} requires Node.js or a Node-compatible runtime`);
  };
  return new Proxy(function () {} as T, {
    get: (_target, property) => (typeof property === 'symbol' ? undefined : refuse(`${name}.${property}`)),
    apply: () => refuse(name),
    construct: () => refuse(name),
  });
}
