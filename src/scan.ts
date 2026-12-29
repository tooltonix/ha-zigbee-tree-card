export const SCAN_TIMEOUT = 180_000;

export type ScanStatus = 'idle' | 'scanning' | 'timeout' | 'error' | 'disconnected';

/** The state of one scan request. A scan ends when the map stamp changes. */
export class Scan {
  status: ScanStatus = 'idle';
  private before: string | number | null = null;
  /** Counts the requests, so that a late failure does not end a newer scan. */
  private run = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly changed: () => void) {}

  /** `stamp` identifies the current map; `request` asks for a new one. */
  async start(stamp: string | number | null, request: () => Promise<unknown>): Promise<void> {
    if (this.status === 'scanning') return;
    const run = ++this.run;
    this.before = stamp;
    this.set('scanning');
    this.timer = setTimeout(() => this.set('timeout'), SCAN_TIMEOUT);
    try {
      await request();
    } catch {
      if (run === this.run && this.current() === 'scanning') this.set('error');
    }
  }

  /** Call whenever the map may have changed. */
  observe(stamp: string | number | null): void {
    if (this.status === 'idle' || stamp === null || stamp === this.before) return;
    this.set('idle');
  }

  disconnected(): void {
    if (this.status === 'scanning') this.set('disconnected');
  }

  reset(): void {
    if (this.status !== 'idle') this.set('idle');
  }

  private current(): ScanStatus {
    return this.status;
  }

  private set(status: ScanStatus): void {
    if (status !== 'scanning') clearTimeout(this.timer);
    this.status = status;
    this.changed();
  }
}
