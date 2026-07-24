/**
 * Bridge — 前端状态页（纯展示，无业务交互）。
 * 仅调用真实存在的端点 /health 与 /contract，避免 404。
 * SongloftPlugin 由主程序注入（apiGet 等）。
 */
const { apiGet } = SongloftPlugin;

async function init() {
  const output = document.getElementById('output');
  try {
    const health = await apiGet('/health');
    let text = '状态: ' + (health && health.ok ? '正常' : '异常') + '\n';
    text += 'entry: ' + (health && health.entry) + '\n\n';
    const contract = await apiGet('/contract');
    text += '契约:\n' + JSON.stringify(contract, null, 2);
    output.textContent = text;
  } catch (err) {
    output.textContent = '加载失败: ' + (err && err.message ? err.message : err);
    output.className = 'err';
  }
}

document.addEventListener('DOMContentLoaded', init);
