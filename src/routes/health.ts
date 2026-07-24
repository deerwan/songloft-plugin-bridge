// 健康与契约自述路由：便于运维排查与源插件对接时查阅契约。
import { jsonResponse, type Router } from '@songloft/plugin-sdk';
import { BRIDGE_ENTRY, ACTION_RESOLVE, ACTION_MAKE_URL } from '../contract';

/** 注册健康检查 / 契约自述路由。 */
export function registerHealthRoutes(router: Router): void {
  router.get('/health', () => jsonResponse({ ok: true, entry: BRIDGE_ENTRY }));

  // 把契约暴露为只读文档，源插件对接时可直接读取
  router.get('/contract', () =>
    jsonResponse({
      entry: BRIDGE_ENTRY,
      resolves: {
        action: ACTION_RESOLVE,
        implementedBy: 'source plugin',
        request: { token: 'string' },
        response: { url: 'string' },
      },
      makes: {
        action: ACTION_MAKE_URL,
        implementedBy: BRIDGE_ENTRY,
        request: { source: 'string', token: 'string' },
        response: { url: 'string' },
      },
    }),
  );
}
