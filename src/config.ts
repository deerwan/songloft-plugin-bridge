// Bridge 插件配置：对外可达地址（音箱访问 Songloft 的地址）。
// 与 starlight 的 server_host 同理——运行时往往只能拿到回环地址，
// 必须由用户显式配置一个音箱可直连的地址（如 http://192.168.1.190:58091）。
export interface BridgeConfig {
  /** 对外可达地址（音箱访问 Songloft 的地址），如 http://192.168.1.190:58091。
   *  留空则自动推导（源插件提供的 host / getHostUrl / 网卡地址），
   *  但自动推导在部分运行时只能拿到回环地址，此时音箱仍无法播放。 */
  serverHost: string
}

const CONFIG_KEY = 'bridge_config'

const DEFAULT_CONFIG: BridgeConfig = { serverHost: '' }

/** 归一化对外地址：去首尾空白与结尾斜杠。 */
export function normalizeServerHost(raw: string): string {
  return (raw || '').trim().replace(/\/+$/, '')
}

export async function getConfig(): Promise<BridgeConfig> {
  try {
    const val = await (globalThis as any).songloft?.storage?.get(CONFIG_KEY)
    if (val) {
      const parsed = { ...DEFAULT_CONFIG, ...JSON.parse(val as string) }
      parsed.serverHost = normalizeServerHost(parsed.serverHost)
      return parsed
    }
  } catch (err) {
    console.error('Failed to get bridge config', String(err))
  }
  return { ...DEFAULT_CONFIG }
}

export async function saveConfig(config: BridgeConfig): Promise<void> {
  const s = (globalThis as any).songloft?.storage
  if (s) await s.set(CONFIG_KEY, JSON.stringify(config))
}
