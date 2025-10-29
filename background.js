// background.js - FINAL FIXED VERSION
const DEFAULT_TIMEOUT = 300;
const COOLDOWN_TIME = 5000;
const MAX_ATTEMPTS = 3;

// Fallback for older Chrome
function generateSalt() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// Derive key using PBKDF2
async function deriveKey(password, salt) {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

async function hashPassword(password, salt) {
  try {
    const key = await deriveKey(password, salt);
    const exported = await crypto.subtle.exportKey('raw', key);
    return Array.from(new Uint8Array(exported))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (err) {
    console.error('Hash error:', err);
    throw err;
  }
}

async function verifyPassword(inputPassword) {
  try {
    const settings = await chrome.storage.local.get(['salt', 'hashedPassword']);
    if (!settings.salt || !settings.hashedPassword) return false;
    const hashedInput = await hashPassword(inputPassword, settings.salt);
    return hashedInput === settings.hashedPassword;
  } catch (err) {
    console.error('Verify error:', err);
    return false;
  }
}

async function setLocked(locked) {
  await chrome.storage.local.set({ isLocked: locked });
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.url?.startsWith('chrome://') && !tab.url?.startsWith('edge://')) {
      chrome.tabs.sendMessage(tab.id, { action: 'updateLock', isLocked: locked }).catch(() => {});
    }
  }
}

// MAIN MESSAGE LISTENER - ALWAYS RESPOND
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message.action === 'unlock') {
        const data = await chrome.storage.local.get(['failedAttempts', 'cooldownUntil']);
        let failed = data.failedAttempts || 0;
        const now = Date.now();

        if (data.cooldownUntil && now < data.cooldownUntil) {
          sendResponse({ success: false, error: 'cooldown', remaining: data.cooldownUntil - now });
          return;
        }

        const valid = await verifyPassword(message.password);
        if (valid) {
          await setLocked(false);
          await chrome.storage.local.set({ lastActivity: now, failedAttempts: 0 });
          sendResponse({ success: true });
        } else {
          failed++;
          await chrome.storage.local.set({ failedAttempts: failed });
          if (failed >= MAX_ATTEMPTS) {
            const until = now + COOLDOWN_TIME;
            await chrome.storage.local.set({ cooldownUntil: until });
            sendResponse({ success: false, error: 'cooldown', remaining: COOLDOWN_TIME });
          } else {
            sendResponse({ success: false, error: 'wrong' });
          }
        }

      } else if (message.action === 'lock') {
        await setLocked(true);
        sendResponse({ success: true });

      } else if (message.action === 'getStatus') {
        const { isLocked } = await chrome.storage.local.get('isLocked');
        sendResponse({ isLocked: !!isLocked });

      } else if (message.action === 'setPassword') {
        const salt = generateSalt();
        const hashed = await hashPassword(message.password, salt);
        await chrome.storage.local.set({ salt, hashedPassword: hashed });
        sendResponse({ success: true });

      } else if (message.action === 'changePassword') {
        const valid = await verifyPassword(message.oldPassword);
        if (!valid) {
          sendResponse({ success: false, error: 'wrong_old' });
          return;
        }
        const salt = generateSalt();
        const hashed = await hashPassword(message.newPassword, salt);
        await chrome.storage.local.set({ salt, hashedPassword: hashed });
        sendResponse({ success: true });

      } else if (message.action === 'getSettings') {
        const data = await chrome.storage.local.get(['lockTimeout', 'requireOnStartup']);
        sendResponse({
          lockTimeout: data.lockTimeout || DEFAULT_TIMEOUT,
          requireOnStartup: data.requireOnStartup !== false
        });

      } else if (message.action === 'setSettings') {
        const timeout = message.lockTimeout || DEFAULT_TIMEOUT;
        await chrome.storage.local.set({
          lockTimeout: timeout,
          requireOnStartup: message.requireOnStartup ?? true
        });
        chrome.idle.setDetectionInterval(timeout);
        sendResponse({ success: true });

      } else {
        sendResponse({ success: false, error: 'unknown' });
      }
    } catch (err) {
      console.error('Background error:', err);
      sendResponse({ success: false, error: 'internal' });
    }
  })();

  return true; // Keep port open
});

// Startup & Install
chrome.runtime.onStartup.addListener(async () => {
  const { requireOnStartup } = await chrome.storage.local.get('requireOnStartup');
  if (requireOnStartup !== false) await setLocked(true);
  const timeout = (await chrome.storage.local.get('lockTimeout')).lockTimeout || DEFAULT_TIMEOUT;
  chrome.idle.setDetectionInterval(timeout);
});

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.set({
    lockTimeout: DEFAULT_TIMEOUT,
    requireOnStartup: true,
    isLocked: false
  });
  chrome.idle.setDetectionInterval(DEFAULT_TIMEOUT);
});

chrome.idle.onStateChanged.addListener(async (state) => {
  if (state === 'idle') await setLocked(true);
});