// Talks to the test instance of Home Assistant over its public APIs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

export type Role = 'admin' | 'user' | 'viewer';

interface Login {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

type Json = Record<string, unknown>;

const FOLDER = new URL('.auth/', import.meta.url);
const file = (role: Role): URL => new URL(`${role}.json`, FOLDER);

export function saveLogin(role: Role, login: Login): void {
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(file(role), JSON.stringify(login));
}

const loadLogin = (role: Role): Login => JSON.parse(readFileSync(file(role), 'utf8')) as Login;

export class HomeAssistant {
  constructor(readonly url: string) {}

  private get token(): string {
    return loadLogin('admin').access_token;
  }

  async request<T>(path: string, body?: unknown, form = false): Promise<T> {
    const isPublic = path.startsWith('/auth/') || path === '/api/onboarding/users';
    const response = await fetch(this.url + path, {
      ...(body === undefined
        ? {}
        : {
            method: 'POST',
            body: form ? new URLSearchParams(body as Record<string, string>) : JSON.stringify(body),
          }),
      headers: isPublic ? {} : { Authorization: `Bearer ${this.token}` },
    });
    if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
    return (await response.json()) as T;
  }

  exchange(code: string): Promise<Login> {
    const body = { client_id: `${this.url}/`, code, grant_type: 'authorization_code' };
    return this.request<Login>('/auth/token', body, true);
  }

  async login(username: string, word: string): Promise<Login> {
    const client_id = `${this.url}/`;
    const flow = await this.request<{ flow_id: string }>('/auth/login_flow', {
      client_id,
      handler: ['homeassistant', null],
      redirect_uri: client_id,
    });
    const done = await this.request<{ result: string }>(`/auth/login_flow/${flow.flow_id}`, {
      client_id,
      username,
      password: word,
    });
    return this.exchange(done.result);
  }

  callService(domain: string, service: string, data: Json = {}): Promise<unknown> {
    return this.request(`/api/services/${domain}/${service}`, data);
  }

  state(entityId: string): Promise<{ state: string; attributes: Json }> {
    return this.request(`/api/states/${entityId}`);
  }

  /** Tells the Zigbee2MQTT stand-in how to behave. */
  async standIn(mode: 'normal' | 'silent' | 'failed' | 'offline'): Promise<void> {
    await this.callService('mqtt', 'publish', { topic: 'stand-in/mode', payload: mode });
  }

  async ready(): Promise<boolean> {
    try {
      const { state } = await this.request<{ state: string }>('/api/config');
      return state === 'RUNNING';
    } catch {
      return false;
    }
  }

  async restart(): Promise<void> {
    // The connection may close before the answer arrives.
    await this.callService('homeassistant', 'restart').catch(() => {});
    await expect.poll(() => this.ready(), { timeout: 60_000 }).toBe(false);
    await expect.poll(() => this.ready(), { timeout: 120_000 }).toBe(true);
  }

  /** Sends one WebSocket command and returns its result. */
  command<T = unknown>(command: Json): Promise<T> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(`${this.url.replace('http', 'ws')}/api/websocket`);
      socket.onerror = () => reject(new Error(`WebSocket failed: ${command.type}`));
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(String(data)) as Json;
        if (message.type === 'auth_required') {
          socket.send(JSON.stringify({ type: 'auth', access_token: this.token }));
        } else if (message.type === 'auth_ok') {
          socket.send(JSON.stringify({ id: 1, ...command }));
        } else if (message.type === 'result') {
          socket.close();
          if (message.success) resolve(message.result as T);
          else reject(new Error(`${command.type}: ${JSON.stringify(message.error)}`));
        }
      };
    });
  }
}

/** Opens a page of the frontend as one of the test users. */
export async function open(page: Page, role: Role, path: string, language = 'en'): Promise<void> {
  const login = loadLogin(role);
  await page.addInitScript(
    ({ login, language }) => {
      const hassUrl = location.origin;
      localStorage.setItem(
        'hassTokens',
        JSON.stringify({
          ...login,
          hassUrl,
          clientId: `${hassUrl}/`,
          expires: Date.now() + login.expires_in * 1000,
        }),
      );
      localStorage.setItem('selectedLanguage', JSON.stringify(language));
    },
    { login, language },
  );
  await page.goto(path);
}
