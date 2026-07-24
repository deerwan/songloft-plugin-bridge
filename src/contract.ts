// 通用流桥接插件与其他音源插件之间的契约（inter-plugin）。
//
// 设计原则：本文件零音源知识，不得出现任何具体音源
// （go-music-dl / subsonic 等）的名称或字段。它只描述两个动作，
// 任何音源都按同一套动作接入，从而获得"音箱可直连"的流能力。

/** 本插件 entryPath，同时作为 comm 伙伴名与对外 URL 前缀。 */
export const BRIDGE_ENTRY = 'bridge';

/** 契约动作：源插件实现 —— 把不透明 token 解析为真实回源直链。 */
export const ACTION_RESOLVE = 'resolve-stream-url';

/** 契约动作：桥接实现 —— 把 (source, token) 拼成音箱可直连的完整对外 URL。 */
export const ACTION_MAKE_URL = 'make-url';

export interface ResolveRequest {
  token: string;
}

export interface ResolveResponse {
  url: string;
}

export interface MakeUrlRequest {
  source: string;
  token: string;
  /** 可选：源插件已知的可达 LAN host（如 go-music-dl 的 baseUrl 主机），
   *  用于桥接拼出音箱可直连地址；缺省时桥接自行推导。 */
  host?: string;
}

export interface MakeUrlResponse {
  url: string;
}

/**
 * 把任意对象/字符串编码为 URL 安全的 base64url token（无填充）。
 * 源插件用它把自身需要的任意 source_data 打包成一个不透明字符串。
 */
export function encodeToken(obj: unknown): string {
  const json = typeof obj === 'string' ? obj : JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * 解码 base64url token。桥接插件**永不**调用此函数——token 对它是不透明的，
 * 它只负责转发给源插件，由源插件自行解码。
 */
export function decodeToken<T = unknown>(tok: string): T {
  const b64 = tok.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(decodeURIComponent(escape(atob(b64))));
}

/** 校验 source 路由键格式：小写字母开头，仅含小写字母 / 数字 / 连字符。 */
export function isValidSource(source: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(source);
}
