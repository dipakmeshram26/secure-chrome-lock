// options.js - Fixed version with proper async handling
document.addEventListener('DOMContentLoaded', () => {
  const errorEl = document.getElementById('password-error');

  // Load current settings
  chrome.runtime.sendMessage({ action: 'getSettings' }, (settings) => {
    if (chrome.runtime.lastError || !settings) {
      console.error('Failed to load settings');
      return;
    }
    document.getElementById('lock-timeout').value = settings.lockTimeout || 300;
    document.getElementById('require-startup').checked = settings.requireOnStartup !== false;
  });

  // Save password
  document.getElementById('save-password').addEventListener('click', () => {
    const oldPass = document.getElementById('old-password').value.trim();
    const newPass = document.getElementById('new-password').value;
    const confirmPass = document.getElementById('confirm-password').value;

    errorEl.style.display = 'none';

    if (!newPass) {
      errorEl.textContent = 'New password is required';
      errorEl.style.display = 'block';
      return;
    }
    if (newPass !== confirmPass) {
      errorEl.textContent = 'Passwords do not match';
      errorEl.style.display = 'block';
      return;
    }

    const message = oldPass
      ? { action: 'changePassword', oldPassword: oldPass, newPassword: newPass }
      : { action: 'setPassword', password: newPass };

    // Send message with proper response handling
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Runtime error:', chrome.runtime.lastError);
        errorEl.textContent = 'Connection error. Try reloading extension.';
        errorEl.style.display = 'block';
        return;
      }

      if (!response) {
        errorEl.textContent = 'No response from background. Check console.';
        errorEl.style.display = 'block';
        return;
      }

      if (response.success) {
        errorEl.style.display = 'none';
        alert('Password saved successfully!');
        // Clear fields
        document.getElementById('old-password').value = '';
        document.getElementById('new-password').value = '';
        document.getElementById('confirm-password').value = '';
      } else {
        errorEl.textContent =
          response.error === 'wrong_old'
            ? 'Incorrect old password'
            : 'Failed to save password';
        errorEl.style.display = 'block';
      }
    });
  });

  // Save timeout
  document.getElementById('save-timeout').addEventListener('click', () => {
    const timeout = parseInt(document.getElementById('lock-timeout').value);
    if (isNaN(timeout) || timeout < 60) {
      alert('Timeout must be at least 60 seconds');
      return;
    }
    chrome.runtime.sendMessage(
      { action: 'setSettings', lockTimeout: timeout },
      (res) => {
        if (res && res.success) alert('Timeout saved');
      }
    );
  });

  // Save startup toggle
  document.getElementById('save-startup').addEventListener('click', () => {
    const require = document.getElementById('require-startup').checked;
    chrome.runtime.sendMessage(
      { action: 'setSettings', requireOnStartup: require },
      (res) => {
        if (res && res.success) alert('Setting saved');
      }
    );
  });
});