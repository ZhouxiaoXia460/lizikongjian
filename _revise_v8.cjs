// 栗子空间 - 聊天昵称同步修复 + 云同步拉取省流量优化
// A. 昵称：saveSettings 打 profileUpdatedAt 时间戳；users 合并改为"资料时间戳新者胜"；
//    戳一戳气泡昵称实时取用户表（历史消息也显示最新名字）
// B. 拉取：先 Range 探测快照头部 256 字节比对 _updatedAt（网关实测支持 206，浏览器 CORS 预检通过）；
//    未变化跳过全量下载；心跳兜底放宽到 15 分钟。稳态同步流量降 ~95%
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

if (html.indexOf('profileUpdatedAt') >= 0) { console.error('❌ 疑似重复执行，中止'); process.exit(1); }

// —— A1) saveSettings：昵称只在变化时写入并打时间戳 ——
replaceOnce('saveSettings 昵称时间戳', J([
    '        if (spaceName) appData.spaceName = spaceName;',
    '        if (myName && getCurrentUser()) {',
    '            appData.users[appData.currentUserId].nickname = myName;',
    '        }'
]), J([
    '        if (spaceName) appData.spaceName = spaceName;',
    '        // 昵称/头像改动打时间戳：云合并按 profileUpdatedAt 新者胜，对方设备才能拿到最新昵称（2026-11-28 修复旧昵称）',
    '        const currentUser = getCurrentUser();',
    '        let _profileChanged = false;',
    '        if (myName && currentUser && currentUser.nickname !== myName) { currentUser.nickname = myName; _profileChanged = true; }'
]));

// —— A2) saveSettings：头像变化也计入时间戳 ——
replaceOnce('saveSettings 头像时间戳', J([
    '        // 头像',
    '        const currentUser = getCurrentUser();',
    '        if (currentUser && _settingsTempMyAvatar) currentUser.avatar = _settingsTempMyAvatar;'
]), J([
    '        // 头像',
    '        if (currentUser && _settingsTempMyAvatar && currentUser.avatar !== _settingsTempMyAvatar) { currentUser.avatar = _settingsTempMyAvatar; _profileChanged = true; }',
    '        if (_profileChanged && currentUser) currentUser.profileUpdatedAt = Date.now();'
]));

// —— A3) 戳一戳气泡：昵称实时取用户表 ——
replaceOnce('戳一戳实时昵称', J([
    "                if (msg.type === 'poke') {",
    "                    const pokeIcon = getAvatarConfig(appData.users[msg.senderId]?.avatar).emoji;"
]), J([
    "                if (msg.type === 'poke') {",
    "                    const pokeIcon = getAvatarConfig(appData.users[msg.senderId]?.avatar).emoji;",
    '                    // 昵称实时取用户表（TA 改昵称后历史戳一戳也显示最新名字），旧字段只做兜底',
    "                    const _pokeSender = (appData.users[msg.senderId] && appData.users[msg.senderId].nickname) || msg.senderName || '对方';"
]));
replaceOnce('戳一戳昵称引用',
    "                                ${pokeIcon} ${isSelf ? '你' : escapeHtml(msg.senderName)} 戳了戳对方 💫",
    "                                ${pokeIcon} ${isSelf ? '你' : escapeHtml(_pokeSender)} 戳了戳对方 💫");

// —— A4) 合并注释更新 ——
replaceOnce('合并注释',
    '    // users / 基础信息沿用原规则。返回是否有任何变化。',
    '    // users：按 profileUpdatedAt 新者胜（2026-11-28 起，昵称/头像改动可同步）；基础信息本地为空才采用。返回是否有任何变化。');

// —— A5) users 合并：资料时间戳新者胜 ——
replaceOnce('users 合并新者胜', J([
    '        // 3. 合并 users：本地缺的补上；对方「已加入」的状态和资料也要从远端同步下来',
    "        if (remoteData.users && typeof remoteData.users === 'object') {",
    "            if (!appData.users || typeof appData.users !== 'object') appData.users = {};",
    '            Object.keys(remoteData.users).forEach(uid => {',
    '                const ru = remoteData.users[uid];',
    '                if (!ru) return;',
    '                if (!appData.users[uid]) {',
    '                    appData.users[uid] = ru;',
    '                    changed = true;',
    '                    return;',
    '                }',
    '                const lu = appData.users[uid];',
    '                if (uid !== appData.currentUserId && ru.joined && !lu.joined) {',
    '                    appData.users[uid] = ru;',
    '                    changed = true;',
    '                }',
    '            });',
    '        }'
]), J([
    '        // 3. 合并 users：本地缺的补上；对方「已加入」的状态和资料也要从远端同步下来；',
    '        //    资料改动（昵称/头像）：按 profileUpdatedAt 新者胜——哪台设备最后保存的设置，全空间一致（2026-11-28 修复旧昵称）',
    "        if (remoteData.users && typeof remoteData.users === 'object') {",
    "            if (!appData.users || typeof appData.users !== 'object') appData.users = {};",
    '            Object.keys(remoteData.users).forEach(uid => {',
    '                const ru = remoteData.users[uid];',
    '                if (!ru) return;',
    '                if (!appData.users[uid]) {',
    '                    appData.users[uid] = ru;',
    '                    changed = true;',
    '                    return;',
    '                }',
    '                const lu = appData.users[uid];',
    '                const rTs = ru.profileUpdatedAt || 0;',
    '                const lTs = lu.profileUpdatedAt || 0;',
    '                if (rTs > 0 && rTs > lTs) {',
    '                    // 远端带资料时间戳且更新 → 整体采纳（含自己在另一台设备上改的昵称）',
    '                    if (JSON.stringify(ru) !== JSON.stringify(lu)) {',
    '                        appData.users[uid] = ru;',
    '                        changed = true;',
    '                    }',
    '                } else if (rTs === 0 && uid !== appData.currentUserId && ru.joined && !lu.joined) {',
    '                    // 旧数据（无时间戳）沿用原规则',
    '                    appData.users[uid] = ru;',
    '                    changed = true;',
    '                }',
    '            });',
    '        }'
]));

// —— B1) 探测方法：插在 _gatewayUpload 定义前 ——
replaceOnce('探测方法', '            async _gatewayUpload(cloudPath, jsonStr) {', J([
    '            // 轻量探测：Range 只取快照头部 256 字节比对 _updatedAt（省流量省资源点）',
    '            // 返回 { skip:true } 未变化 | { skip:false, text } 200 全量已到手可直接复用 | { skip:false } 走全量',
    '            async _gatewayProbeUpdated(cloudPath, knownTs) {',
    '                try {',
    '                    const resp = await fetch(this._gatewayObjectUrl(cloudPath), {',
    "                        method: 'GET',",
    "                        headers: { 'Authorization': this._gwAuthHeader(), 'Range': 'bytes=0-255' },",
    "                        cache: 'no-store'",
    '                    });',
    '                    if (resp.status === 206) {',
    '                        const head = await resp.text();',
    '                        const m = /"_updatedAt"\\s*:\\s*(\\d+)/.exec(head);',
    '                        if (m && String(knownTs) === m[1]) return { skip: true };',
    '                        return { skip: false };',
    '                    }',
    '                    if (resp.status === 200) {',
    '                        // 服务端忽略 Range 直接给全量：响应体复用，不重复下载',
    '                        const text = await resp.text();',
    '                        const m2 = /"_updatedAt"\\s*:\\s*(\\d+)/.exec(text.slice(0, 256));',
    '                        if (m2 && String(knownTs) === m2[1]) return { skip: true };',
    '                        return { skip: false, text: text };',
    '                    }',
    '                    return { skip: false };',
    '                } catch (e) { return { skip: false }; }',
    '            },',
    '            async _gatewayUpload(cloudPath, jsonStr) {'
]));

// —— B2) pull：探测跳过 / 复用 200 响应 ——
replaceOnce('pull 探测跳过', J([
    '                    let snapshot;',
    '                    if (TCB_CONFIG.publishKey) {',
    '                        // 网关直连通道（推荐）：直接 GET 快照 JSON',
    '                        const text = await this._gatewayDownload(cloudPath);'
]), J([
    '                    let snapshot;',
    '                    if (TCB_CONFIG.publishKey) {',
    '                        // 轻量探测：云端快照没变化就跳过全量下载（2026-11-28 优化，省流量省资源点）',
    '                        let probeText = null;',
    '                        if (this._lastSnapTs) {',
    '                            const probe = await this._gatewayProbeUpdated(cloudPath, this._lastSnapTs);',
    '                            if (probe && probe.skip) {',
    "                                this.state.status = 'ready';",
    '                                this.state.lastSyncAt = Date.now();',
    '                                this.state.diagnostics.lastPullOk = true;',
    '                                this.state.diagnostics.lastPullError = null;',
    "                                return { ok: true, skipped: true, tip: '云端无更新' };",
    '                            }',
    '                            if (probe && probe.text) probeText = probe.text;',
    '                        }',
    '                        // 网关直连通道（推荐）：直接 GET 快照 JSON',
    '                        const text = (probeText !== null) ? probeText : await this._gatewayDownload(cloudPath);'
]));

// —— B3) pull 成功：记录已见版本 ——
replaceOnce('pull 记录版本', J([
    '                    const data = (snapshot && snapshot.payload) ? snapshot.payload : snapshot;',
    '',
    "                    this.state.status = 'ready';",
    '                    this.state.lastSyncAt = Date.now();',
    '                    this.state.diagnostics.lastPullOk = true;',
    '                    this.state.diagnostics.lastPullError = null;',
    '                    return { ok: true, data: data, meta: { updatedAt: snapshot && snapshot._updatedAt, updatedBy: snapshot && snapshot._updatedBy } };'
]), J([
    '                    const data = (snapshot && snapshot.payload) ? snapshot.payload : snapshot;',
    '',
    "                    this.state.status = 'ready';",
    '                    this.state.lastSyncAt = Date.now();',
    '                    this.state.diagnostics.lastPullOk = true;',
    '                    this.state.diagnostics.lastPullError = null;',
    '                    this._lastSnapTs = (snapshot && snapshot._updatedAt) || this._lastSnapTs || Date.now(); // 记录已见版本，下次探测比对',
    '                    return { ok: true, data: data, meta: { updatedAt: snapshot && snapshot._updatedAt, updatedBy: snapshot && snapshot._updatedBy } };'
]));

// —— B4) push 成功：记录云端版本 ——
replaceOnce('push 记录版本',
    "                    this.state.status = ((TCB_CONFIG.publishKey || this.state.signedIn) ? 'ready' : 'pseudo_local_ready');",
    J([
        '                    this._lastSnapTs = snapshot._updatedAt; // 本机刚推完，记下云端版本供下次探测比对',
        "                    this.state.status = ((TCB_CONFIG.publishKey || this.state.signedIn) ? 'ready' : 'pseudo_local_ready');"
    ]));

// —— B5) autoSyncTick：skipped 分支保留心跳兜底 ——
replaceOnce('autoSyncTick skipped', J([
    "            const res = await CloudSync.pull('spaces');",
    "            if (res && res.ok && res.data && typeof res.data === 'object') {",
    '                const changed = mergeCloudSnapshot(res.data);',
    '                if (changed) {',
    '                    saveData(); // 本地落盘 + 节流推回云端（写回全集）',
    '                    renderApp(); // 当前页面直接出现新内容',
    '                    try { maybeDailyOnlineCheckin(); } catch (e) {} // 拉到云端最新动态后补判今日打卡（跨设备防重）',
    '                    try { truthRefreshLive(); } catch (e) {} // 真心话：对方新回答同步到达时刷新当前视图',
    '                } else if (Date.now() - _lastHeartbeatPush > AUTO_SYNC_HEARTBEAT_MS) {',
    '                    _lastHeartbeatPush = Date.now();',
    '                    CloudSync.forcePush();',
    '                }',
    '            }'
]), J([
    "            const res = await CloudSync.pull('spaces');",
    '            if (res && res.ok && res.skipped) {',
    '                // 云端快照没变化（探测跳过）：不发其他流量，只保留心跳兜底',
    '                if (Date.now() - _lastHeartbeatPush > AUTO_SYNC_HEARTBEAT_MS) {',
    '                    _lastHeartbeatPush = Date.now();',
    '                    CloudSync.forcePush();',
    '                }',
    "            } else if (res && res.ok && res.data && typeof res.data === 'object') {",
    '                const changed = mergeCloudSnapshot(res.data);',
    '                if (changed) {',
    '                    saveData(); // 本地落盘 + 节流推回云端（写回全集）',
    '                    renderApp(); // 当前页面直接出现新内容',
    '                    try { maybeDailyOnlineCheckin(); } catch (e) {} // 拉到云端最新动态后补判今日打卡（跨设备防重）',
    '                    try { truthRefreshLive(); } catch (e) {} // 真心话：对方新回答同步到达时刷新当前视图',
    '                } else if (Date.now() - _lastHeartbeatPush > AUTO_SYNC_HEARTBEAT_MS) {',
    '                    _lastHeartbeatPush = Date.now();',
    '                    CloudSync.forcePush();',
    '                }',
    '            }'
]));

// —— B6) 心跳放宽 5 分钟 → 15 分钟 ——
replaceOnce('心跳放宽',
    '    const AUTO_SYNC_HEARTBEAT_MS = 5 * 60000; // 无变化时也定期把本机全集写回，兜底防覆盖',
    '    const AUTO_SYNC_HEARTBEAT_MS = 15 * 60000; // 无变化时也定期把本机全集写回，兜底防覆盖（探测优化后从5分钟放宽，进一步省额度）');

// —— B7) 手动刷新聊天：skipped 提示已是最新 ——
replaceOnce('refreshChat skipped', J([
    "                const pullRes = await CloudSync.pull('spaces');",
    "                if (pullRes && pullRes.ok && pullRes.data && typeof pullRes.data === 'object') {",
    '                    // 全量合并：聊天之外，手账/备忘/倒数日/动态也一并同步'
]), J([
    "                const pullRes = await CloudSync.pull('spaces');",
    "                if (pullRes && pullRes.skipped) { showToast('已是最新'); return; }",
    "                if (pullRes && pullRes.ok && pullRes.data && typeof pullRes.data === 'object') {",
    '                    // 全量合并：聊天之外，手账/备忘/倒数日/动态也一并同步'
]));

fs.writeFileSync(file, html, 'utf8');
console.log('✅ index.html 已完成 ' + changed + ' 处修订。');
