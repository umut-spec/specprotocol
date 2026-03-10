#!/usr/bin/env node

/**
 * SpecProtocol Web Panel — Control your bot from the browser.
 * 
 * Usage:
 *   specprotocol-web
 *   specprotocol-web --host mc.server.com --port 25565 --username Bot --panel-port 3000
 */

const { createBot } = require('../dist/index.js');
const http = require('http');
const readline = require('readline');

const args = process.argv.slice(2);

function getArg(name) {
    const idx = args.indexOf(`--${name}`);
    if (idx !== -1 && args[idx + 1]) return args[idx + 1];
    return null;
}

function ask(question) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer);
        });
    });
}

// ─── Bot State ──────────────────────────────────────────
const state = {
    status: 'disconnected',
    username: '',
    host: '',
    position: { x: 0, y: 0, z: 0 },
    health: 20,
    food: 20,
    dimension: '',
    entityId: 0,
    chatLog: [],
    connectedAt: null,
};

let bot = null;
const sseClients = new Set();

function broadcast(event, data) {
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
        res.write(msg);
    }
}

function addChat(msg) {
    const entry = { time: new Date().toLocaleTimeString(), text: msg };
    state.chatLog.push(entry);
    if (state.chatLog.length > 100) state.chatLog.shift();
    broadcast('chat', entry);
}

// ─── HTML Dashboard ─────────────────────────────────────
function getHTML() {
    return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SpecProtocol — Web Panel</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
:root {
  --bg: #0a0a0f;
  --card: #12121a;
  --card-border: #1e1e2e;
  --accent: #7c3aed;
  --accent-glow: rgba(124, 58, 237, 0.3);
  --green: #22c55e;
  --red: #ef4444;
  --yellow: #eab308;
  --text: #e2e8f0;
  --text-dim: #64748b;
  --chat-bg: #0f0f17;
}
body {
  font-family: 'Inter', sans-serif;
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
}
.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 0;
  border-bottom: 1px solid var(--card-border);
  margin-bottom: 24px;
}
header h1 {
  font-size: 24px;
  font-weight: 700;
  background: linear-gradient(135deg, #7c3aed, #a78bfa);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}
.status-badge {
  display: flex; align-items: center; gap: 8px;
  padding: 6px 14px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  background: rgba(34,197,94,0.1);
  border: 1px solid rgba(34,197,94,0.3);
  color: var(--green);
}
.status-badge.offline {
  background: rgba(239,68,68,0.1);
  border-color: rgba(239,68,68,0.3);
  color: var(--red);
}
.status-dot {
  width: 8px; height: 8px;
  border-radius: 50%;
  background: var(--green);
  animation: pulse 2s infinite;
}
.status-badge.offline .status-dot {
  background: var(--red);
  animation: none;
}
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
.grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}
.stat-card {
  background: var(--card);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 20px;
  transition: border-color 0.2s;
}
.stat-card:hover { border-color: var(--accent); }
.stat-label {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--text-dim);
  margin-bottom: 8px;
}
.stat-value {
  font-size: 24px;
  font-weight: 700;
  font-family: 'JetBrains Mono', monospace;
}
.health-bar {
  width: 100%;
  height: 6px;
  background: #1e1e2e;
  border-radius: 3px;
  margin-top: 10px;
  overflow: hidden;
}
.health-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.5s ease;
  background: linear-gradient(90deg, var(--red), var(--green));
}
.main-grid {
  display: grid;
  grid-template-columns: 1fr 350px;
  gap: 20px;
}
.chat-panel {
  background: var(--card);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  height: 450px;
}
.panel-header {
  padding: 14px 18px;
  font-weight: 600;
  font-size: 14px;
  border-bottom: 1px solid var(--card-border);
  display: flex; align-items: center; gap: 8px;
}
.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 12px 18px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  background: var(--chat-bg);
}
.chat-messages::-webkit-scrollbar { width: 4px; }
.chat-messages::-webkit-scrollbar-thumb { background: var(--card-border); border-radius: 2px; }
.chat-msg {
  padding: 4px 0;
  line-height: 1.5;
  animation: fadeIn 0.2s;
}
.chat-msg .time { color: var(--text-dim); }
@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; } }
.chat-input-wrap {
  display: flex;
  border-top: 1px solid var(--card-border);
}
.chat-input-wrap input {
  flex: 1;
  background: transparent;
  border: none;
  color: var(--text);
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  padding: 14px 18px;
  outline: none;
}
.chat-input-wrap button {
  background: var(--accent);
  border: none;
  color: white;
  padding: 0 20px;
  cursor: pointer;
  font-weight: 600;
  font-size: 13px;
  border-radius: 0 0 12px 0;
  transition: background 0.2s;
}
.chat-input-wrap button:hover { background: #6d28d9; }
.actions-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.action-card {
  background: var(--card);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 18px;
}
.action-card h3 {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
  display: flex; align-items: center; gap: 8px;
}
.btn-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.btn {
  background: #1e1e2e;
  border: 1px solid var(--card-border);
  color: var(--text);
  padding: 10px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  transition: all 0.2s;
  font-family: 'Inter', sans-serif;
}
.btn:hover { background: var(--accent); border-color: var(--accent); }
.btn.danger { border-color: rgba(239,68,68,0.3); }
.btn.danger:hover { background: var(--red); border-color: var(--red); }
.btn.full { grid-column: 1 / -1; }
.coord-display {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  background: var(--chat-bg);
  padding: 12px;
  border-radius: 8px;
  line-height: 1.8;
}
.coord-display span { color: var(--accent); font-weight: 600; }
@media (max-width: 768px) {
  .grid { grid-template-columns: repeat(2, 1fr); }
  .main-grid { grid-template-columns: 1fr; }
}
</style>
</head>
<body>
<div class="container">
  <header>
    <h1>🎮 SpecProtocol</h1>
    <div class="status-badge" id="statusBadge">
      <div class="status-dot"></div>
      <span id="statusText">Bağlanıyor...</span>
    </div>
  </header>

  <div class="grid">
    <div class="stat-card">
      <div class="stat-label">❤️ Can</div>
      <div class="stat-value" id="health">20</div>
      <div class="health-bar"><div class="health-fill" id="healthBar" style="width:100%"></div></div>
    </div>
    <div class="stat-card">
      <div class="stat-label">🍖 Açlık</div>
      <div class="stat-value" id="food">20</div>
      <div class="health-bar"><div class="health-fill" id="foodBar" style="width:100%;background:linear-gradient(90deg,var(--yellow),var(--green))"></div></div>
    </div>
    <div class="stat-card">
      <div class="stat-label">🌍 Boyut</div>
      <div class="stat-value" id="dimension" style="font-size:14px">—</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">⏱️ Bağlantı</div>
      <div class="stat-value" id="uptime" style="font-size:18px">00:00</div>
    </div>
  </div>

  <div class="main-grid">
    <div class="chat-panel">
      <div class="panel-header">💬 Chat</div>
      <div class="chat-messages" id="chatBox"></div>
      <div class="chat-input-wrap">
        <input type="text" id="chatInput" placeholder="Mesaj yaz..." autocomplete="off">
        <button onclick="sendChat()">Gönder</button>
      </div>
    </div>

    <div class="actions-panel">
      <div class="action-card">
        <h3>📍 Pozisyon</h3>
        <div class="coord-display" id="coords">
          X: <span>0</span><br>
          Y: <span>0</span><br>
          Z: <span>0</span>
        </div>
      </div>

      <div class="action-card">
        <h3>⚡ Komutlar</h3>
        <div class="btn-grid">
          <button class="btn" onclick="sendAction('jump')">⬆️ Zıpla</button>
          <button class="btn" onclick="sendAction('sneak')">🔽 Eğil</button>
          <button class="btn" onclick="sendAction('slot', 0)">1️⃣ Slot 1</button>
          <button class="btn" onclick="sendAction('slot', 4)">5️⃣ Slot 5</button>
          <button class="btn full danger" onclick="sendAction('disconnect')">🔌 Bağlantıyı Kes</button>
        </div>
      </div>

      <div class="action-card">
        <h3>👤 Bot Bilgisi</h3>
        <div class="coord-display">
          İsim: <span id="botName">—</span><br>
          Sunucu: <span id="serverAddr">—</span><br>
          Entity ID: <span id="entityId">—</span>
        </div>
      </div>
    </div>
  </div>
</div>

<script>
const chatBox = document.getElementById('chatBox');
const chatInput = document.getElementById('chatInput');

// SSE for real-time updates
const evtSource = new EventSource('/events');

evtSource.addEventListener('state', (e) => {
  const s = JSON.parse(e.data);
  document.getElementById('health').textContent = Math.round(s.health);
  document.getElementById('food').textContent = Math.round(s.food);
  document.getElementById('healthBar').style.width = (s.health / 20 * 100) + '%';
  document.getElementById('foodBar').style.width = (s.food / 20 * 100) + '%';
  document.getElementById('dimension').textContent = (s.dimension || '—').replace('minecraft:', '');
  document.getElementById('botName').textContent = s.username || '—';
  document.getElementById('serverAddr').textContent = s.host || '—';
  document.getElementById('entityId').textContent = s.entityId || '—';

  const badge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');
  if (s.status === 'connected') {
    badge.classList.remove('offline');
    statusText.textContent = 'Bağlı';
  } else {
    badge.classList.add('offline');
    statusText.textContent = 'Bağlı Değil';
  }
});

evtSource.addEventListener('position', (e) => {
  const p = JSON.parse(e.data);
  document.getElementById('coords').innerHTML =
    'X: <span>' + p.x.toFixed(1) + '</span><br>' +
    'Y: <span>' + p.y.toFixed(1) + '</span><br>' +
    'Z: <span>' + p.z.toFixed(1) + '</span>';
});

evtSource.addEventListener('chat', (e) => {
  const msg = JSON.parse(e.data);
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = '<span class="time">[' + msg.time + ']</span> ' + escapeHtml(msg.text);
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
});

function escapeHtml(t) {
  return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function sendChat() {
  const msg = chatInput.value.trim();
  if (!msg) return;
  fetch('/api/chat', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({message: msg}) });
  chatInput.value = '';
}

function sendAction(action, value) {
  fetch('/api/action', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({action, value}) });
}

chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });

// Uptime counter
setInterval(() => {
  fetch('/api/state').then(r => r.json()).then(s => {
    if (s.connectedAt) {
      const diff = Math.floor((Date.now() - new Date(s.connectedAt).getTime()) / 1000);
      const m = String(Math.floor(diff / 60)).padStart(2, '0');
      const sec = String(diff % 60).padStart(2, '0');
      document.getElementById('uptime').textContent = m + ':' + sec;
    }
  }).catch(() => {});
}, 1000);
</script>
</body>
</html>`;
}

// ─── HTTP Server ────────────────────────────────────────
function startServer(panelPort) {
    const server = http.createServer((req, res) => {
        // CORS
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(getHTML());
        }
        else if (req.method === 'GET' && req.url === '/events') {
            // SSE
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            });
            sseClients.add(res);
            // Send initial state
            res.write(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
            for (const msg of state.chatLog) {
                res.write(`event: chat\ndata: ${JSON.stringify(msg)}\n\n`);
            }
            req.on('close', () => sseClients.delete(res));
        }
        else if (req.method === 'GET' && req.url === '/api/state') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(state));
        }
        else if (req.method === 'POST' && req.url === '/api/chat') {
            let body = '';
            req.on('data', c => body += c);
            req.on('end', () => {
                try {
                    const { message } = JSON.parse(body);
                    if (bot && message) {
                        bot.chat(message);
                        addChat(`[Sen] ${message}`);
                    }
                } catch (e) { }
                res.writeHead(200);
                res.end('ok');
            });
        }
        else if (req.method === 'POST' && req.url === '/api/action') {
            let body = '';
            req.on('data', c => body += c);
            req.on('end', () => {
                try {
                    const { action, value } = JSON.parse(body);
                    if (!bot) { res.writeHead(200); res.end('no bot'); return; }
                    switch (action) {
                        case 'jump':
                            const p = bot.position;
                            bot.setPosition(p.x, p.y + 1.25, p.z);
                            addChat('[Sistem] Zıpladı');
                            break;
                        case 'sneak':
                            addChat('[Sistem] Eğildi');
                            break;
                        case 'slot':
                            bot.setHeldItem(value || 0);
                            addChat(`[Sistem] Slot ${(value || 0) + 1} seçildi`);
                            break;
                        case 'disconnect':
                            bot.disconnect();
                            addChat('[Sistem] Bağlantı kesildi');
                            break;
                    }
                } catch (e) { }
                res.writeHead(200);
                res.end('ok');
            });
        }
        else {
            res.writeHead(404);
            res.end('Not found');
        }
    });

    server.listen(panelPort, () => {
        console.log(`  🌐 Web Panel: http://localhost:${panelPort}`);
        console.log('');
    });
}

// ─── Main ───────────────────────────────────────────────
async function main() {
    console.log('');
    console.log('  ╔═══════════════════════════════════╗');
    console.log('  ║    🎮 SpecProtocol Web Panel       ║');
    console.log('  ║   Minecraft Bot Framework (1.21.4) ║');
    console.log('  ╚═══════════════════════════════════╝');
    console.log('');

    const host = getArg('host') || await ask('  Sunucu adresi (localhost): ') || 'localhost';
    const port = parseInt(getArg('port') || await ask('  Port (25565): ') || '25565');
    const username = getArg('username') || await ask('  Bot adı (SpecBot): ') || 'SpecBot';
    const panelPort = parseInt(getArg('panel-port') || await ask('  Panel portu (3000): ') || '3000');
    const auth = getArg('auth') || 'offline';

    state.host = `${host}:${port}`;
    state.username = username;

    // Start web panel
    startServer(panelPort);

    console.log(`  → ${host}:${port} adresine "${username}" olarak bağlanılıyor...`);
    console.log('');

    try {
        bot = await createBot({ host, port, username, auth });

        state.status = 'connected';
        state.connectedAt = new Date().toISOString();
        broadcast('state', state);
        addChat('[Sistem] Sunucuya bağlandı');

        bot.on('spawn', () => {
            state.dimension = bot.world?.dimension || 'overworld';
            state.entityId = bot.entityId;
            broadcast('state', state);
            addChat(`[Sistem] Dünyada doğuldu! (${state.dimension})`);
            console.log(`  ✅ Spawned! Web Panel: http://localhost:${panelPort}`);
        });

        bot.on('position', (pos) => {
            state.position = { x: pos.x, y: pos.y, z: pos.z };
            broadcast('position', state.position);
        });

        bot.on('health', (health, food) => {
            state.health = health;
            state.food = food;
            broadcast('state', state);
            if (health <= 0) addChat('[Sistem] 💀 Bot öldü!');
        });

        bot.on('chat', (message, isOverlay) => {
            if (!isOverlay) addChat(message);
        });

        bot.on('kicked', (reason) => {
            addChat(`[Sistem] 🚫 Sunucudan atıldı: ${reason}`);
            state.status = 'disconnected';
            broadcast('state', state);
        });

        bot.on('error', (err) => {
            addChat(`[Hata] ${err.message}`);
        });

        bot.on('end', () => {
            state.status = 'disconnected';
            broadcast('state', state);
            addChat('[Sistem] Bağlantı kesildi');
            console.log('  🔌 Bağlantı kesildi');
        });

    } catch (err) {
        addChat(`[Hata] Bağlantı kurulamadı: ${err.message}`);
        state.status = 'disconnected';
        broadcast('state', state);
        console.error(`  ❌ ${err.message}`);
    }
}

main();
