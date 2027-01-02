// A slow consumer can accumulate thousands of events. Repeated Array.shift()
// moves the remaining backlog on every read, so compact only after draining half.
export class StreamEventBuffer<T> {
  private events: (T | undefined)[] = [];
  private head = 0;

  get length(): number {
    return this.events.length - this.head;
  }

  push(event: T): void {
    this.events.push(event);
  }

  shift(): T | undefined {
    if (!this.length) return undefined;
    const event = this.events[this.head];
    this.events[this.head++] = undefined;
    if (this.head === this.events.length) {
      this.events.length = 0;
      this.head = 0;
    } else if (this.head >= 1024 && this.head * 2 >= this.events.length) {
      this.events = this.events.slice(this.head);
      this.head = 0;
    }
    return event;
  }
}
