// Invented Zigbee networks as Zigbee2MQTT reports them. Nothing in here comes from a real home.
//
//   node test/fixtures/generate.ts        rewrites home.json
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Place {
  name: string;
  type: 'Coordinator' | 'Router' | 'EndDevice';
  /** Metres, and the floor. */
  at: [x: number, y: number, floor: number];
}

const router = (name: string, x: number, y: number, floor: number): Place => ({
  name,
  type: 'Router',
  at: [x, y, floor],
});
const device = (name: string, x: number, y: number, floor: number): Place => ({
  name,
  type: 'EndDevice',
  at: [x, y, floor],
});

export const HOME: Place[] = [
  { name: 'Coordinator', type: 'Coordinator', at: [3, 3, 0] },
  router('Living room plug', 5, 4, 0),
  router('Bookshelf light', 1, 6, 0),
  router('Kitchen counter plug', 9, 3, 0),
  router('Dishwasher plug', 10, 5, 0),
  router('Hallway repeater', 6, 8, 0),
  router('Landing repeater', 6, 7, 1),
  router('Studio desk plug', 11, 9, 1),
  router('Kids room lamp', 1, 8, 1),
  router('Bedroom lamp', 2, 2, 1),
  router('Laundry plug', 8, 9, -1),
  router('Garage socket', 15, 4, 0),
  device('Living room thermostat left', 4, 1, 0),
  device('Living room thermostat right', 6, 1, 0),
  device('Living room climate sensor', 2, 5, 0),
  device('Terrace door contact', 5, 1, 0),
  device('Kitchen thermostat', 10, 1, 0),
  device('Kitchen climate sensor', 9, 4, 0),
  device('Kitchen window contact', 11, 2, 0),
  device('Leak sensor sink', 10, 2, 0),
  device('Front door contact', 7, 10, 0),
  device('Hallway motion sensor', 6, 9, 0),
  device('Guest bathroom window contact', 9, 10, 0),
  device('Studio climate sensor', 10, 10, 1),
  device('Studio window contact', 12, 10, 1),
  device('Skylight contact', 11, 7, 1),
  device('Kids room climate sensor', 1, 9, 1),
  device('Kids room window contact', 0, 8, 1),
  device('Bathroom climate sensor', 8, 6, 1),
  device('Bathroom window contact', 9, 6, 1),
  device('Bedroom climate sensor', 3, 2, 1),
  device('Bedroom window contact', 2, 0, 1),
  device('Bedside button', 1, 2, 1),
  device('Laundry leak sensor', 9, 9, -1),
  device('Cellar climate sensor', 4, 9, -1),
  device('Garage door contact', 16, 4, 0),
];

/** A home of any size: a grid of rooms with one router for every four devices. */
export function largeHome(size: number): Place[] {
  const width = Math.ceil(Math.sqrt(size));
  return Array.from({ length: size }, (_, i): Place => {
    const at: Place['at'] = [(i % width) * 2, Math.floor(i / width) * 2, 0];
    if (i === 0) return { name: 'Coordinator', type: 'Coordinator', at };
    return i % 4 === 1 ? router(`Router ${i}`, ...at) : device(`Device ${i}`, ...at);
  });
}

/** Deterministic pseudo-random numbers from 0 to 1 (mulberry32). */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const REPORTED = 20;

/**
 * The answer to a scan. It has the quirks that real answers show:
 * - A link has a different quality in each direction; the coordinator hears best.
 * - A router names the device it once joined through as its parent, even if that is no longer
 *   its best way to the coordinator.
 * - `brokenPage`: this router sends one page of its table twice, so the last two devices in the
 *   table are missing from the map.
 */
export function networkMap(places: Place[], options: { brokenPage?: string } = {}) {
  const next = random(1);
  const ieee = (index: number): string => `0x${(0xa000 + index).toString(16).padStart(16, '0')}`;
  const address = (index: number) => ({ ieeeAddr: ieee(index), networkAddress: index });
  const quality = (a: Place, b: Place): number => {
    const distance = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
    const floors = Math.abs(a.at[2] - b.at[2]);
    return Math.round(Math.min(255, 240 - 25 * distance - 50 * floors + 30 * (next() - 0.5)));
  };
  const listeners = places.flatMap((place, index) => (place.type === 'EndDevice' ? [] : [index]));
  const best = (index: number, candidates: number[]): number | undefined => {
    const place = places[index] as Place;
    const away = (other: number): number => {
      const [x, y, floor] = (places[other] as Place).at;
      return Math.hypot(place.at[0] - x, place.at[1] - y) + 3 * Math.abs(place.at[2] - floor);
    };
    return [...candidates].sort((a, b) => away(a) - away(b))[0];
  };

  const parents = places.map((place, index) => {
    if (place.type === 'Coordinator') return undefined;
    if (place.type === 'EndDevice') return best(index, listeners);
    return best(
      index,
      listeners.filter((other) => other < index),
    );
  });

  const links = listeners.flatMap((reporter) => {
    const table = places.flatMap((place, index) => {
      if (index === reporter) return [];
      const isChild = place.type === 'EndDevice';
      if (isChild && parents[index] !== reporter) return [];
      const heard = quality(places[reporter] as Place, place) + (reporter === 0 ? 20 : 0);
      const lqi = Math.min(255, isChild ? Math.max(REPORTED, heard) : heard);
      if (lqi < REPORTED) return [];
      const relationship = isChild ? 1 : parents[reporter] === index ? 0 : 2;
      return [
        {
          source: address(index),
          target: address(reporter),
          sourceIeeeAddr: ieee(index),
          targetIeeeAddr: ieee(reporter),
          sourceNwkAddr: index,
          deviceType: place.type,
          depth: relationship === 2 ? 15 : 1,
          linkquality: lqi,
          lqi,
          relationship,
          routes: [],
        },
      ];
    });
    if (places[reporter]?.name !== options.brokenPage) return table;
    return [...table.slice(0, -2), ...table.slice(-4, -2)];
  });

  const nodes = places.map((place, index) => ({
    ...address(index),
    friendlyName: place.name,
    type: place.type,
    failed: [],
    ...(place.type === 'Coordinator'
      ? {}
      : { lastSeen: Date.UTC(2026, 0, 1, 12) - Math.round(next() * 3_600_000) }),
  }));
  return { status: 'ok', data: { type: 'raw', routes: false, value: { nodes, links } } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const map = networkMap(HOME, { brokenPage: 'Studio desk plug' });
  const { nodes, links } = map.data.value;
  const lines = (items: unknown[]): string =>
    items.map((item) => `      ${JSON.stringify(item)}`).join(',\n');
  writeFileSync(
    new URL('home.json', import.meta.url),
    `{\n  "status": "ok",\n  "data": {\n    "type": "raw",\n    "routes": false,\n    "value": {\n    "nodes": [\n${lines(nodes)}\n    ],\n    "links": [\n${lines(links)}\n    ]\n    }\n  }\n}\n`,
  );
}
