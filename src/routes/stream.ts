// 流桥接路由：把 /stream/:source/:token 交给核心 handler 处理。
import type { Router } from '@songloft/plugin-sdk';
import { handleStream } from '../handlers/stream';

/** 注册流桥接路由。 */
export function registerStreamRoutes(router: Router): void {
  router.get('/stream/:source/:token', handleStream);
}
