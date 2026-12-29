import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HassConnection } from '../../src/ha/types';
import { LiveSource, loadCachedMap, requestScan } from '../../src/sources/z2m-live';

const response = JSON.stringify({
  status: 'ok',
  data: {
    type: 'raw',
    value: { nodes: [{ ieeeAddr: '0x00', type: 'Coordinator' }], links: [] },
  },
});

function storage(): void {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
}

function connection() {
  let receive: (message: { payload: string }) => void = () => {};
  const unsubscribe = vi.fn();
  const subscribeMessage = vi.fn(async (callback: typeof receive, _message: object) => {
    receive = callback;
    return unsubscribe;
  });
  return {
    connection: { subscribeMessage } as unknown as HassConnection,
    subscribeMessage,
    unsubscribe,
    send: (payload: string) => receive({ payload }),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('live source', () => {
  it('SRC-1 subscribes once to the response topic and keeps the map in the browser', async () => {
    storage();
    const fake = connection();
    const onMap = vi.fn();
    const source = new LiveSource(fake.connection, 'z2m', onMap);
    await source.start();
    await source.start();
    expect(fake.subscribeMessage).toHaveBeenCalledOnce();
    expect(fake.subscribeMessage.mock.calls[0]?.[1]).toEqual({
      type: 'mqtt/subscribe',
      topic: 'z2m/bridge/response/networkmap',
    });
    fake.send('nonsense');
    fake.send(response);
    expect(onMap).toHaveBeenCalledOnce();
    expect(loadCachedMap('z2m')?.nodes).toHaveLength(1);
    expect(loadCachedMap('other')).toBeNull();
    source.stop();
    expect(fake.unsubscribe).toHaveBeenCalledOnce();
    fake.send(response);
    expect(onMap).toHaveBeenCalledOnce();
  });

  it('SRC-1 unsubscribes if the subscription arrives after stop', async () => {
    const fake = connection();
    const source = new LiveSource(fake.connection, 'z2m', vi.fn());
    const started = source.start();
    source.stop();
    await started;
    expect(fake.unsubscribe).toHaveBeenCalledOnce();
  });

  it('SRC-1 can retry after a failed subscription', async () => {
    const subscribeMessage = vi.fn().mockRejectedValue(new Error('unauthorized'));
    const source = new LiveSource(
      { subscribeMessage } as unknown as HassConnection,
      'z2m',
      vi.fn(),
    );
    await expect(source.start()).rejects.toThrow('unauthorized');
    await expect(source.start()).rejects.toThrow('unauthorized');
    expect(subscribeMessage).toHaveBeenCalledTimes(2);
  });

  it('SRC-1 works without usable browser storage', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const fake = connection();
    const onMap = vi.fn();
    await new LiveSource(fake.connection, 'z2m', onMap).start();
    fake.send(response);
    expect(onMap).toHaveBeenCalledOnce();
    expect(loadCachedMap('z2m')).toBeNull();
  });

  it('SRC-1 ignores a damaged cache', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{"nodes":1}' });
    expect(loadCachedMap('z2m')).toBeNull();
  });

  it('SAFE-1 publishes exactly the scan request', async () => {
    const callService = vi.fn(async () => {});
    await requestScan(callService, 'z2m');
    expect(callService).toHaveBeenCalledWith('mqtt', 'publish', {
      topic: 'z2m/bridge/request/networkmap',
      payload: '{"type":"raw","routes":false}',
    });
  });
});
