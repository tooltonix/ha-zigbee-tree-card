import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scan } from '../../src/scan';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const ok = () => Promise.resolve();

describe('scan state', () => {
  it('MAP-2 runs until the map changes and ignores a second start', async () => {
    const scan = new Scan(vi.fn());
    const request = vi.fn(ok);
    await scan.start(1, request);
    await scan.start(1, request);
    scan.observe(1);
    scan.observe(null);
    expect(scan.status).toBe('scanning');
    expect(request).toHaveBeenCalledOnce();
    scan.observe(2);
    expect(scan.status).toBe('idle');
    vi.advanceTimersByTime(200_000);
    expect(scan.status).toBe('idle');
  });

  it('MAP-3 times out after 180 s and accepts a late map', async () => {
    const scan = new Scan(vi.fn());
    await scan.start(null, ok);
    vi.advanceTimersByTime(179_999);
    expect(scan.status).toBe('scanning');
    vi.advanceTimersByTime(1);
    expect(scan.status).toBe('timeout');
    scan.observe(5);
    expect(scan.status).toBe('idle');
  });

  it('SRC-2 reports a rejected request', async () => {
    const scan = new Scan(vi.fn());
    await scan.start(1, () => Promise.reject(new Error('unauthorized')));
    expect(scan.status).toBe('error');
    scan.reset();
    scan.reset();
    expect(scan.status).toBe('idle');
  });

  it('SRC-2 ignores a failure that arrives after the map', async () => {
    const scan = new Scan(vi.fn());
    let reject: (error: Error) => void = () => {};
    const started = scan.start(1, () => new Promise((_, no) => (reject = no)));
    scan.observe(2);
    reject(new Error('late'));
    await started;
    expect(scan.status).toBe('idle');
  });

  it('SRC-2 ignores a failure of an earlier request during the next scan', async () => {
    const scan = new Scan(vi.fn());
    let reject: (error: Error) => void = () => {};
    const first = scan.start(1, () => new Promise((_, no) => (reject = no)));
    scan.disconnected();
    await scan.start(1, ok);
    reject(new Error('late'));
    await first;
    expect(scan.status).toBe('scanning');
  });

  it('MAP-9 reports a lost connection only during a scan', async () => {
    const scan = new Scan(vi.fn());
    scan.disconnected();
    expect(scan.status).toBe('idle');
    await scan.start(1, ok);
    scan.disconnected();
    expect(scan.status).toBe('disconnected');
  });
});
