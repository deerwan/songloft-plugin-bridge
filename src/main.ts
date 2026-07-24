/// <reference types="@songloft/plugin-sdk" />
import type { HTTPRequest, HTTPResponse } from '@songloft/plugin-sdk';
import { router } from './router';
import {
  BRIDGE_ENTRY,
  ACTION_MAKE_URL,
  isValidSource,
  type MakeUrlRequest,
  type MakeUrlResponse,
} from './contract';
import { getConfig } from './config';

// === 契约：make-url（由桥接实现） ===
// 源插件把 (source, token) 交给桥接，由桥接统一决定自身对外可达地址，
// 拼出音箱可直连的完整播放 URL。这样源插件无需感知 LAN 地址 / 端口。
function handleMakeUrl(payload: unknown): Promise<MakeUrlResponse> {
  const req = payload as MakeUrlRequest;
  if (!isValidSource(req.source) || !req.token) {
    throw new Error('invalid make-url request');
  }
  return buildPublicUrl(req.source, req.token, req.host);
}

function isLoopback(host: string): boolean {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(host);
}

function stripPort(host: string): string {
  return host.replace(/^(https?:\/\/)/, '').replace(/:\d+$/, '');
}

function buildStreamUrl(base: string, source: string, token: string): string {
  return (
    `${base.replace(/\/+$/, '')}/api/v1/jsplugin/${BRIDGE_ENTRY}/stream/` +
    `${encodeURIComponent(source)}/${encodeURIComponent(token)}`
  );
}

// 热路径缓存：onInit 预加载一次，避免 make-url 每次调用都做 storage/getHostUrl 慢 I/O
// （实测首次调用会超过 10s 调用超时，导致 go-music-dl 侧回退直链）。
let _config: { serverHost: string } | null = null;
let _hostUrl = '';
let _port = '';

function cachedPort(): string {
  if (_port) return _port;
  if (_hostUrl.startsWith('https:')) return '443';
  return '80';
}

async function buildPublicUrl(
  source: string,
  token: string,
  preferredHost?: string,
): Promise<MakeUrlResponse> {
  // 1) 显式配置的对外可达地址（最高优先，与 starlight server_host 同理）
  const cfg = _config || { serverHost: '' };
  if (cfg.serverHost) {
    songloft.log.info(`[bridge] make-url using configured serverHost: ${cfg.serverHost}`);
    return { url: buildStreamUrl(cfg.serverHost, source, token) };
  }

  const port = cachedPort();

  // 2) 源插件已知的可达 LAN host（如 go-music-dl 的 baseUrl 主机），最稳
  if (preferredHost && !isLoopback(preferredHost)) {
    const base = `http://${stripPort(preferredHost)}:${port}`;
    songloft.log.info(`[bridge] make-url using source host: ${base}`);
    return { url: buildStreamUrl(base, source, token) };
  }

  // 3) 宿主地址本身（非回环时可用，已缓存）
  let base = '';
  try {
    const u = new URL(_hostUrl);
    base = `${u.protocol}//${u.host}`;
  } catch {
    base = '';
  }

  // 4) 回环则尝试用网卡 LAN 地址替换主机部分（兜底，极少触发）
  if (base && isLoopback(base)) {
    const addrs = await songloft.plugin.getNetworkAddresses();
    const lan = addrs && addrs[0];
    if (lan) {
      base = base.replace(
        /^(https?:\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|$)/i,
        `$1${lan}$3`,
      );
    }
  }

  if (!base || isLoopback(base)) {
    songloft.log.warn(
      `[bridge] no non-loopback address available; set serverHost via /settings. base=${base}`,
    );
    if (!base) throw new Error('no reachable address available');
  }

  songloft.log.info(`[bridge] make-url resolved base: ${base}`);
  return { url: buildStreamUrl(base, source, token) };
}

async function onInit(): Promise<void> {
  songloft.comm.onMessage(ACTION_MAKE_URL, handleMakeUrl);
  // 预加载慢 I/O：config + hostUrl 在加载期完成，make-url 热路径即可瞬时返回。
  try {
    _config = await getConfig();
  } catch {
    _config = { serverHost: '' };
  }
  try {
    _hostUrl = (await songloft.plugin.getHostUrl()) || '';
    _port = new URL(_hostUrl).port;
  } catch {
    _port = '';
  }
  songloft.log.info('Bridge initialized');
}

async function onDeinit(): Promise<void> {
  songloft.log.info('Bridge deinitialized');
}

async function onHTTPRequest(req: HTTPRequest): Promise<HTTPResponse> {
  return await router.handle(req);
}

globalThis.onInit = onInit;
globalThis.onDeinit = onDeinit;
globalThis.onHTTPRequest = onHTTPRequest;
