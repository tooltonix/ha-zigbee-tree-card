// Stands in for Zigbee2MQTT: publishes devices through MQTT discovery and answers scans.
// No radio is needed. The tests choose how it behaves with the topic "stand-in/mode".
import { connect } from 'mqtt';
import { HOME, networkMap } from '../test/fixtures/generate.ts';

const BASE = 'zigbee2mqtt';
/** `silent`: no answer. `failed`: a router does not answer the scan. `offline`: it lost power. */
type Mode = 'normal' | 'silent' | 'failed' | 'offline';

const ROUTER = 'Kitchen counter plug';
/** Unavailable in the mode `offline`: the router and two devices behind it. */
const OFFLINE = [ROUTER, 'Kitchen thermostat', 'Kitchen climate sensor'];
let mode: Mode = 'normal';

const { nodes } = networkMap(HOME).data.value;
const client = connect('mqtt://mosquitto:1883');
const publish = (topic: string, payload: unknown, retain = true): void => {
  client.publish(topic, typeof payload === 'string' ? payload : JSON.stringify(payload), {
    retain,
  });
};

function announce(): void {
  for (const [index, node] of nodes.entries()) {
    if (node.type === 'Coordinator') continue;
    const id = node.ieeeAddr;
    const battery = node.type === 'EndDevice';
    const entity = (component: string, key: string, config: object): void =>
      publish(`homeassistant/${component}/${id}/${key}/config`, {
        unique_id: `${id}_${key}_${BASE}`,
        state_topic: `${BASE}/${node.friendlyName}`,
        value_template: `{{ value_json.${key} }}`,
        availability: [{ topic: `${BASE}/${node.friendlyName}/availability` }],
        device: { identifiers: [`${BASE}_${id}`], name: node.friendlyName, model: 'Invented' },
        ...config,
      });
    if (battery) {
      entity('sensor', 'temperature', { device_class: 'temperature', unit_of_measurement: '°C' });
      entity('sensor', 'battery', {
        device_class: 'battery',
        unit_of_measurement: '%',
        entity_category: 'diagnostic',
      });
    } else {
      entity('switch', 'state', { name: null, command_topic: `${BASE}/${node.friendlyName}/set` });
    }
    // Zigbee2MQTT disables these two by default. Here a user has enabled them for the routers.
    const diagnostic = { entity_category: 'diagnostic', enabled_by_default: !battery };
    entity('sensor', 'linkquality', { ...diagnostic, unit_of_measurement: 'lqi' });
    entity('sensor', 'last_seen', { ...diagnostic, device_class: 'timestamp' });
    publish(`${BASE}/${node.friendlyName}/availability`, 'online');
    publish(`${BASE}/${node.friendlyName}`, {
      state: 'ON',
      temperature: 20.5,
      battery: 100 - index,
      linkquality: 200 + index,
      last_seen: new Date().toISOString(),
    });
  }
}

function answer(): void {
  if (mode === 'silent') return;
  const map = networkMap(HOME, { brokenPage: 'Studio desk plug' });
  const { value } = map.data;
  const failed = mode === 'failed' ? value.nodes.find((n) => n.friendlyName === ROUTER) : undefined;
  const answered = {
    nodes: value.nodes.map((node) => ({
      ...node,
      ...(node.type === 'Coordinator' ? {} : { lastSeen: Date.now() - 60_000 }),
      failed: node === failed ? ['lqi'] : [],
    })),
    links: value.links.filter((link) => link.target.ieeeAddr !== failed?.ieeeAddr),
  };
  const response = { ...map, data: { ...map.data, value: answered } };
  publish(`${BASE}/bridge/response/networkmap`, response, false);
}

client.on('connect', () => {
  client.subscribe([`${BASE}/bridge/request/networkmap`, 'stand-in/mode']);
  announce();
});
client.on('message', (topic, payload) => {
  if (topic === 'stand-in/mode') {
    mode = payload.toString() as Mode;
    for (const name of OFFLINE) {
      publish(`${BASE}/${name}/availability`, mode === 'offline' ? 'offline' : 'online');
    }
    return;
  }
  const request = JSON.parse(payload.toString()) as { type?: string; routes?: boolean };
  // Exactly what the card and the package must ask for. Anything else gets no answer.
  if (request.type === 'raw' && request.routes === false) setTimeout(answer, 1000);
});
