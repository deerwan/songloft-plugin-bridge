# Bridge — 通用流桥接插件

为 songloft 提供一个**与任何具体音源无关**的通用流桥接基础设施。

解决的问题：某些音源的回源直链**音箱不知道该连哪个地址**（多网卡 / LAN 私网地址、
需服务端推导对外 host:port）。音箱只认"自己能直接 GET 的 URL"。Bridge 把"源插件的
不透明 token"转成"音箱可直连的 songloft 流出 URL"，并**以 302 重定向**把真实回源
直链交给音箱自行 GET——Bridge 本身**不代拉、不缓冲**音频流。

> **当前定位：地址转发器，而非流代理。** 上文三类"不可直连"成因的真实覆盖度：
> - ✅ **地址可达性发现**：音箱不知道连哪个 LAN 地址时，由 Bridge 推导并下发（本插件解决的就是这一类）。
> - ❌ **私网隔离**：若上游只有服务端能连、音箱根本连不上，302 同样连不上。
> - ❌ **特殊鉴权头 / 服务端二次解析**：302 不带任何鉴权头，音箱直连会 401 / 失败。
>

## 目录结构（路由模块化）

```
src/
├── main.ts            # 入口：注册契约 make-url，委托路由
├── router.ts          # 路由表装配（汇总各 routes/*）
├── contract.ts        # 跨插件契约常量 + token 编解码 + 类型（零音源知识）
├── security.ts        # 回源 SSRF 兜底
├── handlers/
│   └── stream.ts      # 流桥接核心：resolve → 302 重定向到真实回源直链（不回吐、不代拉）
└── routes/
    ├── stream.ts      # GET /stream/:source/:token
    └── health.ts      # GET /health、GET /contract（自述）
```

新增路由：在 `routes/` 下加模块，于 `router.ts` 中 `registerXxxRoutes(router)` 汇总。

## 对外 URL 形态

```
http://{LAN_IP}:{PORT}/api/v1/jsplugin/bridge/stream/{source}/{token}
```

- `/stream` 已在 `plugin.json` 的 `publicPaths` 声明，音箱拉流免 JWT。
- `{source}` 同时是路由键与 `comm.call` 的目标插件 entryPath。
- `{token}` 对 Bridge **不透明**，仅转发给源插件解析。

## 双向 Inter-plugin 契约

| 动作 | 实现方 | 入参 | 返回 | 说明 |
| --- | --- | --- | --- | --- |
| `resolve-stream-url` | **源插件** | `{ token }` | `{ url }` | 把 token 解析为真实回源直链 |
| `make-url` | **Bridge** | `{ source, token }` | `{ url }` | 拼出音箱可直连的完整对外 URL |

约定见 `src/contract.ts`（可作为唯一事实来源）。

## 任意音源接入（只需两步）

1. **实现 `resolve-stream-url`**：在源插件 `onInit` 中
   `songloft.comm.onMessage('resolve-stream-url', ({ token }) => { ... })`
   解码 token（用 `decodeToken`，源插件自行 import bridge 的 contract 或自行实现同款 base64url），
   复用自身解析逻辑得到真实回源直链并返回 `{ url }`。

2. **把对外 URL 改为 Bridge 的输出**：源插件原本要返回给主程序的直链，改为
   `await songloft.comm.call('bridge', 'make-url', { source: '<本插件entryPath>', token })`，
   用返回的 `url` 作为对外播放地址。其中 `token = encodeToken(source_data)`。

Done。主程序 / miot / 核心逻辑**无需任何改动**。

## 安全

- 回源 URL 只能源于 `resolve-stream-url` 契约返回值（token 对 Bridge 不透明），绝不取自请求。
- 302 模式下，**音箱直连上游**，因此上游必须处于音箱可达网段。`security.ts` 提供的
  `isSafeUpstream` 用于拒绝回环（127.* / ::1）、链路本地与云元数据（169.254.*），
  同时**保留**私网（192.168.x / 10.x / 172.16-31.x）可达性——这正是桥接的本意。
- **信任下放给源插件**：token 内容校验（如 `song?.id`、来源合法性）由源插件在 `resolve-stream-url`
  内自行完成；Bridge 仅校验 `source` 格式与 token 非空。某个源插件若随意实现 resolve（例如
  把 token 直接当 URL 回），即可引入 SSRF。因此接入方务必严格校验 token。
- **已知限制**：`isSafeUpstream` 目前**未在 `/stream` 路径实际调用**（handler 尚未接入），
  对 resolve 返回值的 SSRF 兜底暂未生效。当前唯一防线即上一条的"源插件严格校验 token"。
  该漏点已记录，待补强（见"未来方向"）。

## 开发

```bash
npm install
npm run dev         # watch + 自动上传到本地 songloft
npm run build       # 产出 dist/bridge.jsplugin.zip
npm run validate    # 校验 plugin.json 哈希
```

