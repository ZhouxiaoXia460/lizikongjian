// 栗子空间 - 底部导航聊天图标统一 + 聊天未读红点修复
// 1) 聊天图标：对方果子(🍅/🌰) → 统一 💬（与首页聊天入口一致）
// 2) 修复：refreshBottomNavTheme 用 textContent 换图标时删掉了 navUnread-chat 红点，
//    导致 updateUnreadBadges() 永远找不到聊天红点元素。改为内层 emoji span，红点常驻 DOM。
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

if (html.indexOf('navChatEmoji') >= 0) { console.error('❌ 疑似重复执行，中止'); process.exit(1); }

// —— 1) 聊天图标统一为 💬，emoji 独立成 span，红点不再被覆盖 ——
replaceOnce('导航聊天图标结构',
    '<span class="nav-icon text-xl text-[#B08968]" id="navChatIcon">🍅<span class="nav-unread-dot" id="navUnread-chat"></span></span>',
    '<span class="nav-icon text-xl text-[#B08968]" id="navChatIcon"><span id="navChatEmoji">💬</span><span class="nav-unread-dot" id="navUnread-chat"></span></span>');

// —— 2) refreshBottomNavTheme 不再按对方果子换图标（统一 💬），不再破坏红点 ——
replaceOnce('refreshBottomNavTheme 改造', J([
    '        // 底部导航的主题细节：聊天图标显示"对方的果子"（栗子找柿子聊 → 🍅）',
    '        function refreshBottomNavTheme() {',
    "            const chatIcon = document.getElementById('navChatIcon');",
    '            if (!chatIcon) return;',
    '            try {',
    '                const partner = getPartnerUser();',
    "                chatIcon.textContent = partner ? getAvatarEmoji(partner.id) : '🍅';",
    "            } catch (e) { chatIcon.textContent = '🍅'; }",
    '        }'
]), J([
    "        // 底部导航聊天图标已统一为 💬（与首页聊天入口一致）；emoji 放在内层 span，",
    "        // 未读红点 navUnread-chat 常驻 DOM，updateUnreadBadges() 可正常点亮",
    '        function refreshBottomNavTheme() {',
    "            const emoji = document.getElementById('navChatEmoji');",
    "            if (emoji && emoji.textContent !== '💬') emoji.textContent = '💬';",
    '        }'
]));

fs.writeFileSync(file, html, 'utf8');
console.log('✅ index.html 已完成 ' + changed + ' 处修订。');
