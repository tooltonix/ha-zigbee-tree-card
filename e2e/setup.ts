// Prepares a fresh Home Assistant: users, MQTT, the card as a dashboard resource and dashboards.
import { expect, test } from '@playwright/test';
import { HomeAssistant, saveLogin } from './home-assistant';

// Only for the throwaway test instance.
const WORD = 'test-only-1234';

test('prepare Home Assistant', async ({ baseURL }) => {
  const url = baseURL as string;
  const ha = new HomeAssistant(url);

  await test.step('create the administrator', async () => {
    await expect
      .poll(
        () =>
          fetch(`${url}/api/onboarding`).then(
            (r) => r.status,
            () => 0,
          ),
        {
          timeout: 240_000,
          intervals: [2000],
        },
      )
      .toBe(200);
    const { auth_code } = await ha.request<{ auth_code: string }>('/api/onboarding/users', {
      client_id: `${url}/`,
      name: 'Admin',
      username: 'admin',
      password: WORD,
      language: 'en',
    });
    saveLogin('admin', await ha.exchange(auth_code));
    await ha.request('/api/onboarding/core_config', {});
    await ha.request('/api/onboarding/analytics', {});
    await ha.request('/api/onboarding/integration', {
      client_id: `${url}/`,
      redirect_uri: `${url}/`,
    });
  });

  await test.step('create a user and a read-only user', async () => {
    for (const [role, group] of [
      ['user', 'system-users'],
      ['viewer', 'system-read-only'],
    ] as const) {
      const { user } = await ha.command<{ user: { id: string } }>({
        type: 'config/auth/create',
        name: role,
        group_ids: [group],
        local_only: false,
      });
      await ha.command({
        type: 'config/auth_provider/homeassistant/create',
        user_id: user.id,
        username: role,
        password: WORD,
      });
      saveLogin(role, await ha.login(role, WORD));
    }
  });

  await test.step('connect MQTT and wait for the devices', async () => {
    let step = await ha.request<{
      flow_id: string;
      type: string;
      data_schema: { name: string; type: string }[];
    }>('/api/config/config_entries/flow', { handler: 'mqtt' });
    // Newer versions group the optional settings.
    const tls = { set_client_cert: false, set_ca_cert: 'off' };
    const groups = step.data_schema.filter((field) => field.type === 'expandable');
    step = await ha.request(`/api/config/config_entries/flow/${step.flow_id}`, {
      broker: 'mosquitto',
      port: 1883,
      ...Object.fromEntries(groups.map((group) => [group.name, tls])),
    });
    expect(step.type).toBe('create_entry');
    await expect
      .poll(async () => {
        const devices = await ha.command<unknown[]>({ type: 'config/device_registry/list' });
        return devices.length;
      })
      .toBeGreaterThanOrEqual(35);
  });

  // The map sensor subscribes at startup, and MQTT did not exist then.
  await test.step('restart', () => ha.restart());

  await test.step('add the card and the dashboards', async () => {
    await ha.command({
      type: 'lovelace/resources/create',
      res_type: 'module',
      url: '/local/card/zigbee-tree-card.js',
    });
    const card = { type: 'custom:zigbee-tree-card' };
    for (const [url_path, cards] of [
      ['mesh-map', [card]],
      ['mesh-editor', []],
    ] as const) {
      await ha.command({
        type: 'lovelace/dashboards/create',
        url_path,
        title: url_path,
        mode: 'storage',
      });
      await ha.command({
        type: 'lovelace/config/save',
        url_path,
        config: { views: [{ title: 'Mesh', type: 'masonry', cards }] },
      });
    }
  });
});
