// 设置路由：让用户配置「对外可达地址」(serverHost)。
// 音箱必须能直连此地址，否则播放失败——与 starlight 的 server_host 要求一致。
import { jsonResponse, type Router } from '@songloft/plugin-sdk';
import { getConfig, saveConfig, normalizeServerHost } from '../config';

/** 注册设置路由。 */
export function registerSettingsRoutes(router: Router): void {
  router.get('/settings', async () => {
    const cfg = await getConfig();
    return jsonResponse({ success: true, data: { serverHost: cfg.serverHost } });
  });

  router.post('/settings', async (req: any) => {
    let body: any = {};
    try {
      const raw =
        typeof req?.body === 'string'
          ? req.body
          : req?.body
            ? JSON.stringify(req.body)
            : '{}';
      body = JSON.parse(raw || '{}');
    } catch {
      body = {};
    }
    const serverHost = normalizeServerHost(
      typeof body?.serverHost === 'string' ? body.serverHost : '',
    );
    const cfg = await getConfig();
    cfg.serverHost = serverHost;
    await saveConfig(cfg);
    return jsonResponse({ success: true, data: { serverHost: cfg.serverHost } });
  });
}
