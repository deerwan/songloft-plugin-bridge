// 回源地址安全校验（SSRF 兜底）。
//
// 关键原则：回源 URL 只能来自 resolve-stream-url 契约的返回值，
// 绝不来自请求参数或用户输入。这里做网络层最后一道兜底，
// 阻断最危险的回源目标（回环 / 云元数据），同时保留对私网源
// 的可达性——因为桥接的本意就是帮音箱访问"服务端可达但音箱不可直连"的私网流。

/** 始终拒绝的主机（回环 + 云元数据）。 */
const BLOCKED_HOSTS = new Set<string>([
  'localhost',
  '0.0.0.0',
  '127.0.0.1',
  '::1',
  '169.254.169.254', // 云元数据服务
]);

/** 判定回源 URL 是否允许访问。允许私网（192.168.x / 10.x / 172.16-31.x），拒绝回环与链路本地。 */
export function isSafeUpstream(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;

  const host = (url.hostname || '').toLowerCase();
  if (BLOCKED_HOSTS.has(host)) return false;
  if (isLoopbackOrLinkLocal(host)) return false;

  return true;
}

function isLoopbackOrLinkLocal(host: string): boolean {
  if (host.startsWith('127.')) return true; // IPv4 回环
  if (host.startsWith('169.254.')) return true; // IPv4 链路本地 / 云元数据
  if (host === '::1' || host === '[::1]') return true; // IPv6 回环
  return false;
}
