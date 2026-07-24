// 路由表装配：新增路由时在各 routes/* 模块中注册，这里统一汇总。
import { createRouter, type Router } from '@songloft/plugin-sdk';
import { registerStreamRoutes } from './routes/stream';
import { registerHealthRoutes } from './routes/health';
import { registerSettingsRoutes } from './routes/settings';

/** 构建桥接插件路由表。 */
export function createBridgeRouter(): Router {
  const router = createRouter();
  registerStreamRoutes(router);
  registerHealthRoutes(router);
  registerSettingsRoutes(router);
  return router;
}

export const router = createBridgeRouter();
