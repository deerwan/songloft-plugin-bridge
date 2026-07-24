import type { HTTPRequest, HTTPResponse } from '@songloft/plugin-sdk';
import { isValidSource, ACTION_RESOLVE } from '../contract';

const RESOLVE_TIMEOUT_MS = 8000;

// comm.call 跨插件返回的值可能已被序列化为字符串或包了信封，
// 这里尽力还原成 { url } 结构再取 url。
function extractUpstream(raw: unknown): { url?: string } | null {
  if (raw == null) return null;
  let obj: any = raw;
  if (typeof raw === 'string') {
    if (/^https?:\/\//.test(raw)) return { url: raw };
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const url =
    obj?.url || obj?.result?.url || obj?.data?.url || obj?.response?.url || null;
  return url ? { url } : null;
}

/**
 * 流端点：音箱请求 /stream/{source}/{token} 时，
 * 1) 让源插件把 token 解析成真实直链（go-music-dl 的 /music/download?...stream=1）；
 * 2) 直接 302 重定向到该直链，由音箱直连 go-music-dl 的真实 Go 服务器拉流。
 *
 * 为何用 302 而非代理缓冲：
 * SDK 的 HTTPResponse.body 只支持整段缓冲（string|Uint8Array），而音源常为数十 MB 的
 * FLAC，整段缓冲经 QuickJS 管道回吐会超过宿主 HTTP handler 的 8s 墙钟 → 504。
 * SDK 也不支持把远程响应以流方式透传，且无可用外部命令（curl 不在 PATH）下载到本地。
 * 因此最稳妥的做法是「重定向」：Bridge 只做地址解析与转发，把拉流压力交还给
 * 原生 Go 服务器（go-music-dl），音箱与它在同一可达网段（192.168.1.x），直连无碍。
 */
export async function handleStream(req: HTTPRequest): Promise<HTTPResponse> {
  const m = (req.path || '').match(/\/stream\/([^/]+)\/(.+)$/);
  if (!m) return { statusCode: 400, body: 'bad stream path' };
  const source = decodeURIComponent(m[1]);
  const token = decodeURIComponent(m[2]);
  if (!isValidSource(source) || !token) {
    return { statusCode: 400, body: 'invalid stream token' };
  }

  const log = (globalThis as any).songloft?.log;

  // 1) 解析真实直链
  let upstream = '';
  try {
    const raw = await (globalThis as any).songloft.comm.call(
      source,
      ACTION_RESOLVE,
      { token },
      RESOLVE_TIMEOUT_MS,
    );
    log?.info(`bridge: resolve raw response: ${typeof raw} ${JSON.stringify(raw)}`);
    upstream = extractUpstream(raw)?.url || '';
  } catch (err) {
    log?.error(`bridge: resolve failed: ${String(err)}`);
    return { statusCode: 502, body: 'resolve upstream failed' };
  }
  if (!upstream) return { statusCode: 502, body: 'empty upstream' };

  // 2) 302 重定向到真实直链，由音箱直连 go-music-dl（原生服务器，支持 Range / 大文件）
  log?.info(`bridge: redirect -> ${upstream}`);
  return {
    statusCode: 302,
    headers: {
      Location: upstream,
      'Cache-Control': 'no-store',
    },
    body: '',
  };
}
