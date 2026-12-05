// 栗子空间 - 导出备份支持「另存为」选文件夹（桌面 Chromium：showSaveFilePicker；
// 其他环境/用户取消以外的情况自动回退为直接下载）
const fs = require('fs');
const CRLF = '\r\n';
function J(lines) { return lines.join(CRLF); }

const file = 'index.html';
let html = fs.readFileSync(file, 'utf8');
let changed = 0;

function replaceOnce(label, search, replace) {
    const i = html.indexOf(search);
    if (i < 0) { console.error('❌ 未找到锚点：' + label); process.exit(1); }
    if (html.indexOf(search, i + 1) >= 0) { console.error('❌ 锚点不唯一：' + label); process.exit(1); }
    html = html.slice(0, i) + replace + html.slice(i + search.length);
    changed++;
    console.log('[OK] ' + label);
}

if (html.indexOf('showSaveFilePicker') >= 0) { console.error('❌ 疑似重复执行，中止'); process.exit(1); }

replaceOnce('exportAllData 支持另存为', J([
    '    function exportAllData() {',
    '        try {',
    "            const payload = Object.assign({}, appData, { _liziBackup: true, _exportedAt: Date.now() });",
    '            const dataStr = JSON.stringify(payload, null, 2);',
    "            const blob = new Blob([dataStr], { type: 'application/json' });",
    '            const url = URL.createObjectURL(blob);',
    "            const a = document.createElement('a');",
    '            a.href = url;',
    '            const d = new Date();',
    "            const pad = function (n) { return String(n).padStart(2, '0'); };",
    "            a.download = '栗子空间_备份_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';",
    '            a.click();',
    "            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);",
    "            showToast('📤 备份已导出（本机全量数据，含完整聊天记录）');",
    '        } catch (e) { showToast(\'导出失败：\' + ((e && e.message) || e)); }',
    '    }'
]), J([
    '    async function exportAllData() {',
    '        try {',
    "            const payload = Object.assign({}, appData, { _liziBackup: true, _exportedAt: Date.now() });",
    '            const dataStr = JSON.stringify(payload, null, 2);',
    '            const d = new Date();',
    "            const pad = function (n) { return String(n).padStart(2, '0'); };",
    "            const fname = '栗子空间_备份_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';",
    "            // 优先：系统「另存为」对话框（可自选文件夹/文件名），桌面 Chrome/Edge 支持",
    "            if (typeof window.showSaveFilePicker === 'function') {",
    '                try {',
    '                    const handle = await window.showSaveFilePicker({',
    '                        suggestedName: fname,',
    "                        types: [{ description: '栗子空间备份', accept: { 'application/json': ['.json'] } }]",
    '                    });',
    '                    const w = await handle.createWritable();',
    "                    await w.write(new Blob([dataStr], { type: 'application/json' }));",
    '                    await w.close();',
    "                    showToast('📤 备份已保存（本机全量数据，含完整聊天记录）');",
    '                    return;',
    '                } catch (pickErr) {',
    "                    if (pickErr && pickErr.name === 'AbortError') { showToast('已取消导出'); return; } // 用户关掉对话框就不再下载",
    '                    // 其他异常（权限等）→ 走下面兜底下载',
    '                }',
    '            }',
    '            // 兜底：直接下载到浏览器下载目录（手机端走这里）',
    "            const blob = new Blob([dataStr], { type: 'application/json' });",
    '            const url = URL.createObjectURL(blob);',
    "            const a = document.createElement('a');",
    '            a.href = url;',
    '            a.download = fname;',
    '            a.click();',
    "            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);",
    "            showToast('📤 备份已导出到下载目录');",
    '        } catch (e) { showToast(\'导出失败：\' + ((e && e.message) || e)); }',
    '    }'
]));

fs.writeFileSync(file, html, 'utf8');
console.log('✅ index.html 已完成 ' + changed + ' 处修订。');
