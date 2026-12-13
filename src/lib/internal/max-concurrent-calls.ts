export function checkMaxConcurrentCalls(value: number | null | undefined): void {
  if (value != null && !(value >= 1)) {
    throw new RangeError(`maxConcurrentCalls must be at least 1, or null for no limit (got ${value})`);
  }
}
