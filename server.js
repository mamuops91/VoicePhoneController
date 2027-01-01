require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- Google AI Studio (Gemini) configuration ---
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

// MULTIPLE_API_KEYS: comma-separated list of Google AI Studio keys for load balancing / rotation
const MULTIPLE_API_KEYS = (process.env.MULTIPLE_API_KEYS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

function rotateKey() {
  if (MULTIPLE_API_KEYS.length > 1) {
    const key = MULTIPLE_API_KEYS[currentKeyIndex];
    currentKeyIndex = (currentKeyIndex + 1) % MULTIPLE_API_KEYS.length;
    return key;
  }
  return MULTIPLE_API_KEYS[0] || GEMINI_API_KEY || '';
}

let currentKeyIndex = 0;

const VOICE_COMMANDS = [
  'open_app', 'call', 'send_sms', 'take_photo', 'record_video', 'open_camera',
  'open_settings', 'open_browser', 'search_web', 'play_music', 'stop_music',
  'take_screenshot', 'toggle_wifi', 'toggle_bluetooth', 'toggle_flashlight',
  'set_brightness', 'set_volume', 'get_battery', 'get_location', 'list_files',
  'open_file', 'create_note', 'set_alarm', 'open_calendar', 'open_contacts',
  'open_gallery', 'open_clock', 'open_calculator', 'shutdown', 'restart', 'custom',
];

let commandHistory = [];

function executeCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false });
    let out = '', err = '';
    child.stdout.on('data', d => (out += d));
    child.stderr.on('data', d => (err += d));
    child.on('close', code => {
      if (code === 0) resolve({ success: true, output: out.trim(), code });
      else reject({ success: false, output: err.trim() || out.trim(), code });
    });
    child.on('error', reject);
  });
}

async function runAction(action, payload) {
  const results = [];
  try {
    switch (action) {
      case 'open_app': {
        const pkg = payload.packageName || payload.app;
        if (!pkg) throw new Error('packageName required');
        await executeCommand('am', ['start', '-n', pkg]);
        results.push({ action, packageName: pkg, success: true });
        break;
      }
      case 'call': {
        if (!payload.number) throw new Error('number required');
        await executeCommand('am', ['start', '-a', 'android.intent.action.CALL', '-d', `tel:${payload.number}`]);
        results.push({ action: 'call', number: payload.number, success: true });
        break;
      }
      case 'send_sms': {
        if (!payload.number) throw new Error('number required');
        await executeCommand('am', ['start', '-a', 'android.intent.action.SENDTO', '-d', `smsto:${payload.number}`, '--es', 'sms_body', payload.message || '']);
        results.push({ action: 'send_sms', number: payload.number, success: true });
        break;
      }
      case 'open_camera':
      case 'take_photo': {
        await executeCommand('am', ['start', '-a', 'android.media.action.IMAGE_CAPTURE']);
        results.push({ action, success: true });
        break;
      }
      case 'record_video': {
        await executeCommand('am', ['start', '-a', 'android.media.action.VIDEO_CAPTURE']);
        results.push({ action, success: true });
        break;
      }
      case 'open_settings': {
        await executeCommand('am', ['start', '-a', 'android.settings.SETTINGS']);
        results.push({ action, success: true });
        break;
      }
      case 'open_browser': {
        await executeCommand('am', ['start', '-a', 'android.intent.action.VIEW', '-d', 'https://www.google.com']);
        results.push({ action, success: true });
        break;
      }
      case 'search_web': {
        const q = encodeURIComponent(payload.query || '');
        await executeCommand('am', ['start', '-a', 'android.intent.action.VIEW', '-d', `https://www.google.com/search?q=${q}`]);
        results.push({ action, query: payload.query, success: true });
        break;
      }
      case 'play_music': {
        await executeCommand('am', ['start', '-a', 'android.intent.action.MEDIA_PLAY_FROM_SEARCH']);
        results.push({ action, success: true });
        break;
      }
      case 'stop_music': {
        await executeCommand('input', ['keyevent', '85']);
        results.push({ action, success: true });
        break;
      }
      case 'take_screenshot': {
        await executeCommand('input', ['keyevent', '120']);
        results.push({ action, success: true });
        break;
      }
      case 'toggle_wifi': {
        await executeCommand('am', ['start', '-a', 'android.settings.WIFI_SETTINGS']);
        results.push({ action, success: true });
        break;
      }
      case 'toggle_bluetooth': {
        await executeCommand('am', ['start', '-a', 'android.settings.BLUETOOTH_SETTINGS']);
        results.push({ action, success: true });
        break;
      }
      case 'toggle_flashlight': {
        await executeCommand('termux-torch', []);
        results.push({ action, success: true });
        break;
      }
      case 'set_brightness': {
        const level = Math.max(0, Math.min(255, parseInt(payload.level, 10) || 128));
        await executeCommand('su', ['-c', `echo ${level} > /sys/class/leds/lcd-backlight/brightness`]).catch(() => {
          executeCommand('am', ['start', '-a', 'android.settings.DISPLAY_SETTINGS']);
        });
        results.push({ action, level, success: true });
        break;
      }
      case 'set_volume': {
        const vol = Math.max(0, Math.min(15, parseInt(payload.level, 10) || 7));
        await executeCommand('su', ['-c', `media volume ${vol}`]).catch(() => {
          executeCommand('am', ['start', '-a', 'android.settings.VOLUME_SETTINGS']);
        });
        results.push({ action, level: vol, success: true });
        break;
      }
      case 'get_battery': {
        const res = await executeCommand('termux-battery-status', []);
        results.push({ action, success: true, output: res.output });
        break;
      }
      case 'get_location': {
        const res = await executeCommand('termux-location', []);
        results.push({ action, success: true, output: res.output });
        break;
      }
      case 'list_files': {
        const dir = payload.dir || '/sdcard';
        const entries = fs.readdirSync(dir, { withFileTypes: true }).map(e => ({ name: e.name, isDirectory: e.isDirectory() }));
        results.push({ action, dir, entries, success: true });
        break;
      }
      case 'open_file': {
        if (!payload.path) throw new Error('path required');
        await executeCommand('am', ['start', '-a', 'android.intent.action.VIEW', '-d', `file://${payload.path}`, '-t', payload.mime || '*/*']);
        results.push({ action, path: payload.path, success: true });
        break;
      }
      case 'create_note': {
        await executeCommand('am', ['start', '-a', 'android.intent.action.SEND', '-t', 'text/plain', '--es', 'android.intent.extra.TEXT', payload.text || '', '--es', 'android.intent.extra.SUBJECT', payload.title || 'Note']);
        results.push({ action, success: true });
        break;
      }
      case 'set_alarm': {
        await executeCommand('am', ['start', '-a', 'android.intent.action.SET_ALARM']);
        results.push({ action, success: true });
        break;
      }
      case 'open_calendar': {
        try {
          await executeCommand('am', ['start', '-a', 'android.intent.action.MAIN', '-n', 'com.google.android.calendar/.WelcomeActivity']);
        } catch (e) {
          await executeCommand('am', ['start', '-a', 'android.settings.SETTINGS']);
        }
        results.push({ action, success: true });
        break;
      }
      case 'open_contacts': {
        try {
          await executeCommand('am', ['start', '-a', 'android.intent.action.MAIN', '-n', 'com.android.contacts/.activities.PeopleActivity']);
        } catch (e) {
          await executeCommand('am', ['start', '-a', 'android.intent.action.VIEW', '-d', 'content://com.android.contacts/contacts']);
        }
        results.push({ action, success: true });
        break;
      }
      case 'open_gallery': {
        await executeCommand('am', ['start', '-a', 'android.intent.action.VIEW', '-d', 'content://media/external/images/media']);
        results.push({ action, success: true });
        break;
      }
      case 'open_clock': {
        try {
          await executeCommand('am', ['start', '-a', 'android.intent.action.MAIN', '-n', 'com.android.deskclock/.MainActivity']);
        } catch (e) {
          await executeCommand('am', ['start', '-a', 'android.settings.SETTINGS']);
        }
        results.push({ action, success: true });
        break;
      }
      case 'open_calculator': {
        try {
          await executeCommand('am', ['start', '-a', 'android.intent.action.MAIN', '-n', 'com.android.calculator2/.Calculator']);
        } catch (e) {
          await executeCommand('am', ['start', '-a', 'android.settings.SETTINGS']);
        }
        results.push({ action, success: true });
        break;
      }
      case 'shutdown': {
        await executeCommand('su', ['-c', 'reboot -p']);
        results.push({ action, success: true });
        break;
      }
      case 'restart': {
        await executeCommand('su', ['-c', 'reboot']);
        results.push({ action, success: true });
        break;
      }
      case 'custom': {
        const cmd = payload.command || 'am';
        const args = payload.args || [];
        const res = await executeCommand(cmd, args);
        results.push({ action, success: res.success, output: res.output, error: res.error });
        break;
      }
      default: {
        results.push({ action, success: false, error: 'Unknown command' });
      }
    }
  } catch (e) {
    results.push({ action, success: false, error: e.message || String(e) });
  }
  return results;
}

// --- API Routes ---

app.get('/api/commands', (req, res) => {
  res.json({ commands: VOICE_COMMANDS });
});

app.post('/api/understand', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'text required' });

  const key = rotateKey();
  if (!key) {
    return res.status(500).json({ error: 'No Gemini API key configured. Set MULTIPLE_API_KEYS or GEMINI_API_KEY in .env' });
  }

  const systemPrompt = `You are a phone-control AI. Convert the user's voice command into a structured action.
Available actions: ${VOICE_COMMANDS.join(', ')}.

Reply ONLY with valid JSON:
{"action":"<action>","payload":{...}}

Rules:
- open_app: payload = { packageName: "<app package>" } or { app: "<name>" }
- call: payload = { number: "<phone number>" }
- send_sms: payload = { number: "<number>", message: "<text>" }
- take_photo / open_camera: payload = {}
- record_video: payload = {}
- open_settings / open_browser: payload = {}
- search_web: payload = { query: "<search>" }
- play_music / stop_music / take_screenshot: payload = {}
- toggle_wifi / toggle_bluetooth / toggle_flashlight: payload = {}
- set_brightness: payload = { level: 0-255 }
- set_volume: payload = { level: 0-15 }
- get_battery / get_location: payload = {}
- list_files: payload = { dir: "/sdcard" }
- open_file: payload = { path: "/sdcard/...", mime: "*/*" }
- create_note: payload = { title: "...", text: "..." }
- set_alarm: payload = {}
- open_calendar / open_contacts / open_gallery / open_clock / open_calculator: payload = {}
- shutdown / restart: payload = {}
- custom: payload = { command: "am", args: [...] }

If you cannot determine an action, reply: {"action":"custom","payload":{"command":"am","args":["start","-a","android.intent.action.VIEW","-d","https://www.google.com/search?q=<encoded text>"]}}

Examples:
"open camera" -> {"action":"open_camera","payload":{}}
"call mom at 9876543210" -> {"action":"call","payload":{"number":"9876543210"}}
"search weather in delhi" -> {"action":"search_web","payload":{"query":"weather in delhi"}}
"set brightness to 70%" -> {"action":"set_brightness","payload":{"level":179}}
"take a screenshot" -> {"action":"take_screenshot","payload":{}}

User: "${text}"`;

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 512 },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return res.status(502).json({ error: 'Gemini API error', detail: errText });
    }

    const data = await geminiRes.json();
    let reply = '';
    if (data.candidates && data.candidates[0] && data.candidates[0].content) {
      reply = data.candidates[0].content.parts.map(p => p.text || '').join('');
    }

    let parsed;
    try {
      const start = reply.indexOf('{');
      const end = reply.lastIndexOf('}');
      parsed = JSON.parse(reply.slice(start, end + 1));
    } catch (e) {
      parsed = {
        action: 'custom',
        payload: {
          command: 'am',
          args: ['start', '-a', 'android.intent.action.VIEW', '-d', `https://www.google.com/search?q=${encodeURIComponent(text)}`],
        },
      };
    }

    res.json({ action: parsed.action, payload: parsed.payload || {}, raw: reply });
  } catch (e) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

app.post('/api/execute', async (req, res) => {
  const { action, payload } = req.body;
  if (!action) return res.status(400).json({ error: 'action required' });

  const results = await runAction(action, payload || {});
  const record = { id: uuidv4(), ts: Date.now(), action, payload, results };
  commandHistory.push(record);
  if (commandHistory.length > 200) commandHistory.shift();

  res.json({ success: true, results, id: record.id });
});

app.post('/api/voice', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'text required' });

  const understand = await fetch(`http://localhost:${PORT}/api/understand`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  }).then(r => r.json());

  let results = [];
  if (understand.action && understand.action !== 'error') {
    const exec = await fetch(`http://localhost:${PORT}/api/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: understand.action, payload: understand.payload }),
    }).then(r => r.json());
    results = exec.results;
  }

  res.json({ understand, results });
});

app.get('/api/history', (req, res) => res.json({ history: commandHistory }));
app.delete('/api/history', (req, res) => {
  commandHistory = [];
  res.json({ ok: true });
});

app.get('/api/status', (req, res) => {
  res.json({
    port: PORT,
    model: GEMINI_MODEL,
    keysConfigured: MULTIPLE_API_KEYS.length || (GEMINI_API_KEY ? 1 : 0),
    uptime: process.uptime(),
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`VoicePhoneController server running on http://0.0.0.0:${PORT}`);
  console.log(`Gemini model: ${GEMINI_MODEL}`);
  console.log(`API keys: ${MULTIPLE_API_KEYS.length || (GEMINI_API_KEY ? 1 : 0)}`);
});
