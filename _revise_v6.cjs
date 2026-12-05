// 栗子空间 - 设置页新增「数据备份（纯本机）」：一键导出 / 导入备份 JSON
// 导出：本机全量 appData（聊天记录完整不截断）+ 元信息标记；导入：选文件→校验→二次确认→覆盖本机→自动云同步→刷新
// 零网络请求（导入后的云同步走既有自动推送，不新增任何云开销）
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

if (html.indexOf('triggerImportFile') >= 0) { console.error('❌ 疑似重复执行，中止'); process.exit(1); }

// —— 1) 设置页：保存设置按钮后插入备份卡片（含隐藏文件输入） ——
replaceOnce('设置页备份卡片', J([
    '            <button onclick="saveSettings()" class="w-full btn-primary py-4 rounded-2xl font-semibold text-base mb-4 shadow-lg">💾 保存设置</button>'
]), J([
    '            <div class="bg-white rounded-2xl border border-[#F5DEC2] p-4 mb-4">',
    '                <div class="flex items-center gap-3">',
    '                    <span class="text-xl">💾</span>',
    '                    <div class="flex-1">',
    '                        <p class="text-sm font-semibold text-[#5E3A20]">数据备份（纯本机）</p>',
    '                        <p class="text-[11px] text-[#B08968] mt-0.5">导出本机该空间全部数据：聊天/手帐/真心话/备忘/倒数日/账目等，聊天记录完整不截断。换设备：导出文件发微信，在另一台设备导入即可</p>',
    '                    </div>',
    '                </div>',
    '                <div class="flex gap-2 mt-3">',
    '                    <button onclick="exportAllData()" class="flex-1 py-2.5 rounded-xl text-sm font-semibold text-[#85532E] bg-[#FFF4E5] border border-[#F5DEC2] active:scale-95 transition-transform">📤 导出备份</button>',
    '                    <button onclick="triggerImportFile()" class="flex-1 py-2.5 rounded-xl text-sm font-semibold text-[#85532E] bg-[#FFF4E5] border border-[#F5DEC2] active:scale-95 transition-transform">📥 导入备份</button>',
    '                </div>',
    '                <input type="file" id="liziImportFile" accept=".json,application/json" class="hidden" onchange="importAllData(this)">',
    '            </div>',
    '',
    '            <button onclick="saveSettings()" class="w-full btn-primary py-4 rounded-2xl font-semibold text-base mb-4 shadow-lg">💾 保存设置</button>'
]));

// —— 2) 导出函数增强（元信息标记 + 时间戳文件名）+ 新增导入函数 ——
replaceOnce('exportAllData 重写 + importAllData 新增', J([
    '    function exportAllData() {',
    '        const dataStr = JSON.stringify(appData, null, 2);',
    "        const blob = new Blob([dataStr], { type: 'application/json' });",
    '        const url = URL.createObjectURL(blob);',
    "        const a = document.createElement('a');",
    '        a.href = url;',
    '        a.download = `栗子空间_备份_${new Date().toLocaleDateString()}.json`;',
    '        a.click();',
    '        URL.revokeObjectURL(url);',
    "        showToast('数据导出成功');",
    '    }'
]), J([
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
    '    }',
    '',
    '    // 导入备份：选择文件入口',
    '    function triggerImportFile() {',
    "        const inp = document.getElementById('liziImportFile');",
    "        if (!inp) { showToast('导入组件未就绪，请刷新页面重试'); return; }",
    "        inp.value = '';",
    '        inp.click();',
    '    }',
    '',
    '    // 导入备份：校验 → 二次确认 → 覆盖本机数据 → 迁移补字段 → 保存（自动云同步）→ 刷新',
    '    function importAllData(inp) {',
    '        const file = inp && inp.files && inp.files[0];',
    '        if (!file) return;',
    '        const reader = new FileReader();',
    '        reader.onload = function () {',
    '            let obj = null;',
    "            try { obj = JSON.parse(String(reader.result)); } catch (e) { obj = null; }",
    "            const looksValid = obj && typeof obj === 'object' && (obj._liziBackup === true || (obj.users && typeof obj.users === 'object' && obj.currentUserId));",
    "            if (!looksValid) { showToast('❌ 不是有效的栗子空间备份文件'); return; }",
    "            const when = obj._exportedAt ? new Date(obj._exportedAt).toLocaleString('zh-CN') : '未知时间（旧版导出）';",
    "            const spaceMark = obj.spaceId ? ('空间 ' + String(obj.spaceId).slice(0, 12)) : '未标注空间';",
    "            if (!confirm('导入备份会覆盖本机当前数据！\\r\\n\\r\\n· 备份导出时间：' + when + '\\r\\n· 备份所属：' + spaceMark + '\\r\\n· 本机当前数据将被替换（建议先导出一份留底）\\r\\n· 导入后会自动同步到云端\\r\\n\\r\\n确定继续吗？')) { inp.value = ''; return; }",
    '            try {',
    '                const clean = Object.assign({}, obj);',
    "                delete clean._liziBackup; delete clean._exportedAt;",
    '                appData = clean;',
    '                migrateData();',
    '                saveData();',
    "                showToast('📥 备份已导入，正在刷新…');",
    "                setTimeout(function () { location.reload(); }, 800);",
    '            } catch (e) {',
    "                showToast('导入失败：' + ((e && e.message) || e));",
    "                inp.value = '';",
    '            }',
    '        };',
    "        reader.onerror = function () { showToast('读取文件失败，请重试'); inp.value = ''; };",
    "        try { reader.readAsText(file, 'utf-8'); } catch (e) { showToast('读取文件失败：' + ((e && e.message) || e)); inp.value = ''; }",
    '    }'
]));

// —— 3) 全局 onclick 挂载列表补充 ——
replaceOnce('expose 列表补充', J([
    "            'saveSettings', 'dissolveSpace', 'leaveSpace', 'copyInviteCode', 'fallbackCopyText', 'exportAllData',"
]), J([
    "            'saveSettings', 'dissolveSpace', 'leaveSpace', 'copyInviteCode', 'fallbackCopyText', 'exportAllData', 'triggerImportFile', 'importAllData',"
]));

fs.writeFileSync(file, html, 'utf8');
console.log('✅ index.html 已完成 ' + changed + ' 处修订。');
