// Content script for injecting lock overlay on pages.

// Check if overlay already exists to avoid duplicates
if (!document.getElementById('secure-lock-overlay')) {
  chrome.storage.local.get('isLocked', (data) => {
    if (data.isLocked) {
      showOverlay();
    }
  });
}

// Listen for lock updates
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'updateLock') {
    if (message.isLocked) {
      showOverlay();
    } else {
      removeOverlay();
    }
  }
});

// Show lock overlay
function showOverlay() {
  if (document.getElementById('secure-lock-overlay')) return;

  const overlay = document.createElement('div');
  overlay.id = 'secure-lock-overlay';
  overlay.className = 'lock-overlay';

  const container = document.createElement('div');
  container.className = 'lock-container';

  const lockIcon = document.createElement('div');
  lockIcon.className = 'lock-icon';
  lockIcon.innerHTML = '🔒'; // Simple lock emoji, can replace with SVG for animation

  const input = document.createElement('input');
  input.type = 'password';
  input.placeholder = 'Enter Password';
  input.className = 'password-input';

  const button = document.createElement('button');
  button.textContent = 'Unlock';
  button.className = 'unlock-button';

  const error = document.createElement('p');
  error.className = 'error-message';
  error.style.display = 'none';

  button.addEventListener('click', () => handleUnlock(input, error, button));
  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleUnlock(input, error, button);
  });

  container.appendChild(lockIcon);
  container.appendChild(input);
  container.appendChild(button);
  container.appendChild(error);
  overlay.appendChild(container);
  document.body.appendChild(overlay);

  // Animate lock icon (simple CSS pulse)
  lockIcon.style.animation = 'pulse 1.5s infinite';
}

// Remove overlay
function removeOverlay() {
  const overlay = document.getElementById('secure-lock-overlay');
  if (overlay) overlay.remove();
}

// Handle unlock attempt
function handleUnlock(input, error, button) {
  const password = input.value;
  if (!password) return;

  button.disabled = true;
  error.style.display = 'none';

  chrome.runtime.sendMessage({ action: 'unlock', password }, (response) => {
    button.disabled = false;
    if (response.success) {
      removeOverlay();
    } else if (response.error === 'wrong') {
      error.textContent = 'Wrong password';
      error.style.display = 'block';
    } else if (response.error === 'cooldown') {
      error.textContent = `Too many attempts. Wait ${Math.ceil(response.remaining / 1000)} seconds.`;
      error.style.display = 'block';
    }
  });
}