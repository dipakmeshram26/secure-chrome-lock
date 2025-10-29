// popup.js
document.addEventListener('DOMContentLoaded', () => {
  chrome.runtime.sendMessage({ action: 'getStatus' }, (response) => {
    const statusEl = document.getElementById('status');
    const button = document.getElementById('lock-button');
    const warning = document.getElementById('warning');

    // Safety: response might be undefined
    if (!response || typeof response.isLocked !== 'boolean') {
      statusEl.textContent = 'Error: Not connected';
      console.error('Invalid response from background:', response);
      return;
    }

    if (response.isLocked) {
      statusEl.textContent = 'Locked';
      button.style.display = 'none';
    } else {
      statusEl.textContent = 'Unlocked';
      button.style.display = 'block';
    }

    // Manual lock
    button.onclick = () => {
      chrome.runtime.sendMessage({ action: 'lock' }, (res) => {
        if (res && res.success) {
          statusEl.textContent = 'Locked';
          button.style.display = 'none';
        }
      });
    };

    // Warn about chrome:// tabs
    chrome.tabs.query({}, (tabs) => {
      const hasInternal = tabs.some(tab =>
        tab.url.startsWith('chrome://') ||
        tab.url.startsWith('edge://') ||
        tab.url.startsWith('chrome-extension://')
      );
      warning.style.display = hasInternal ? 'block' : 'none';
    });
  });
});