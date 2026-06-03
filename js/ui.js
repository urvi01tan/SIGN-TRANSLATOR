/**
 * ui.js
 * Handles all DOM queries, click handlers, settings values, and UI state updates.
 */
'use strict';

window.UI = (function () {
  let isSkeletonVisible = true;
  let isAutoSpeakActive = false;

  // Initialize UI controls
  function init(handlers) {
    setupModalsAndDrawers();
    setupCollapsibles();
    renderAlphabetGrid();

    // Settings listeners
    setupSettingsListeners(handlers);

    // Tab switcher
    setupTabs();

    // Bind sentence buttons
    document.getElementById('btn-speak').addEventListener('click', handlers.onSpeakSentence);
    document.getElementById('btn-backspace').addEventListener('click', handlers.onBackspace);
    document.getElementById('btn-clear-sentence').addEventListener('click', handlers.onClearSentence);

    // Bind speech modes
    document.getElementById('btn-mic').addEventListener('click', handlers.onMicToggle);
    document.getElementById('btn-convert-text').addEventListener('click', () => {
      const text = document.getElementById('text-input-field').value;
      handlers.onConvertText(text);
    });
    document.getElementById('text-input-field').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        handlers.onConvertText(e.target.value);
      }
    });

    // Bind animator buttons
    document.getElementById('btn-anim-play').addEventListener('click', handlers.onAnimPlayToggle);
    document.getElementById('btn-anim-prev').addEventListener('click', handlers.onAnimPrev);
    document.getElementById('btn-anim-next').addEventListener('click', handlers.onAnimNext);

    document.getElementById('anim-speed').addEventListener('input', (e) => {
      const speed = parseFloat(e.target.value);
      document.getElementById('anim-speed-val').textContent = `${speed}×`;
      handlers.onAnimSpeedChange(speed);
    });

    // History clear
    document.getElementById('btn-clear-history').addEventListener('click', clearHistory);
  }

  // Modals & settings drawers
  function setupModalsAndDrawers() {
    const helpBtn = document.getElementById('btn-help');
    const settingsBtn = document.getElementById('btn-settings');
    const helpModal = document.getElementById('help-overlay');
    const settingsDrawer = document.getElementById('settings-drawer');
    const drawerOverlay = document.getElementById('drawer-overlay');
    const closeHelp = document.getElementById('btn-close-help');
    const closeSettings = document.getElementById('btn-close-settings');

    helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
    closeHelp.addEventListener('click', () => helpModal.classList.add('hidden'));
    helpModal.addEventListener('click', (e) => {
      if (e.target === helpModal) helpModal.classList.add('hidden');
    });

    settingsBtn.addEventListener('click', () => {
      settingsDrawer.classList.remove('hidden');
      drawerOverlay.classList.remove('hidden');
    });
    const hideDrawer = () => {
      settingsDrawer.classList.add('hidden');
      drawerOverlay.classList.add('hidden');
    };
    closeSettings.addEventListener('click', hideDrawer);
    drawerOverlay.addEventListener('click', hideDrawer);
  }

  // Collapsible cards (alphabet reference)
  function setupCollapsibles() {
    const toggle = document.getElementById('ref-toggle');
    const grid = document.getElementById('alphabet-grid');
    const arrow = toggle.querySelector('.collapse-arrow');

    toggle.addEventListener('click', () => {
      const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', !isExpanded);
      grid.classList.toggle('collapsed');
      arrow.textContent = isExpanded ? '▾' : '▴';
    });

    // Keyboard support
    toggle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle.click();
      }
    });
  }

  // Settings values change updates
  function setupSettingsListeners(handlers) {
    const speechRate = document.getElementById('speech-rate');
    const rateVal = document.getElementById('rate-val');
    speechRate.addEventListener('input', (e) => {
      rateVal.textContent = `${e.target.value}×`;
      handlers.onSpeechRateChange(e.target.value);
    });

    const speechPitch = document.getElementById('speech-pitch');
    const pitchVal = document.getElementById('pitch-val');
    speechPitch.addEventListener('input', (e) => {
      pitchVal.textContent = parseFloat(e.target.value).toFixed(1);
      handlers.onSpeechPitchChange(e.target.value);
    });

    const holdTime = document.getElementById('hold-time-input');
    const holdVal = document.getElementById('hold-val');
    holdTime.addEventListener('input', (e) => {
      holdVal.textContent = `${e.target.value}s`;
      handlers.onHoldTimeChange(parseFloat(e.target.value) * 1000);
    });

    const minConf = document.getElementById('min-conf-input');
    const confVal = document.getElementById('conf-val');
    minConf.addEventListener('input', (e) => {
      confVal.textContent = `${e.target.value}%`;
      handlers.onMinConfidenceChange(parseInt(e.target.value) / 100);
    });

    // Checkboxes
    const toggleSkeletonCheck = document.getElementById('toggle-skeleton');
    const quickSkeletonBtn = document.getElementById('btn-toggle-skeleton');
    
    const setSkeleton = (val) => {
      isSkeletonVisible = val;
      toggleSkeletonCheck.checked = val;
      if (val) {
        quickSkeletonBtn.classList.add('active-ctrl');
      } else {
        quickSkeletonBtn.classList.remove('active-ctrl');
      }
      handlers.onToggleSkeleton(val);
    };

    toggleSkeletonCheck.addEventListener('change', (e) => setSkeleton(e.target.checked));
    quickSkeletonBtn.addEventListener('click', () => setSkeleton(!isSkeletonVisible));

    const toggleAutospeak = document.getElementById('toggle-autospeak');
    toggleAutospeak.addEventListener('change', (e) => {
      isAutoSpeakActive = e.target.checked;
    });

    const voiceSelect = document.getElementById('voice-select');
    voiceSelect.addEventListener('change', (e) => {
      handlers.onVoiceChange(e.target.value);
    });
  }

  // Tabbing panels setup
  function setupTabs() {
    const signBtn = document.getElementById('btn-sign-to-text');
    const speechBtn = document.getElementById('btn-speech-to-sign');
    const signPanel = document.getElementById('panel-sign-to-text');
    const speechPanel = document.getElementById('panel-speech-to-sign');

    const switchTab = (activeBtn, activePanel, inactiveBtn, inactivePanel) => {
      activeBtn.classList.add('active');
      activeBtn.setAttribute('aria-selected', 'true');
      activePanel.classList.add('active');

      inactiveBtn.classList.remove('active');
      inactiveBtn.setAttribute('aria-selected', 'false');
      inactivePanel.classList.remove('active');
    };

    signBtn.addEventListener('click', () => switchTab(signBtn, signPanel, speechBtn, speechPanel));
    speechBtn.addEventListener('click', () => switchTab(speechBtn, speechPanel, signBtn, signPanel));
  }

  // Render static grid showing images/emoji symbols representing ASL alphabet
  function renderAlphabetGrid() {
    const grid = document.getElementById('alphabet-grid');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    
    // Emojis as stylistic fallback placeholders representing fingerspelling
    const gestures = {
      'A': '✊', 'B': '✋', 'C': '👌', 'D': '☝️', 'E': '✊',
      'F': '👌', 'G': '👈', 'H': '👈', 'I': '🤙', 'J': '🤙',
      'K': '✌️', 'L': '🤞', 'M': '✊', 'N': '✊', 'O': '👌',
      'P': '☝️', 'Q': '👈', 'R': '🤞', 'S': '✊', 'T': '✊',
      'U': '✌️', 'V': '✌️', 'W': '🖐️', 'X': '🤞', 'Y': '🤙', 'Z': '☝️'
    };

    grid.innerHTML = '';
    alphabet.forEach(ltr => {
      const key = document.createElement('div');
      key.className = 'alphabet-key';
      key.innerHTML = `
        <span class="key-letter">${ltr}</span>
        <span class="key-gesture">${gestures[ltr]}</span>
      `;
      grid.appendChild(key);
    });
  }

  // Update real-time camera state overlays
  function setCameraStatus(status, text) {
    const dot = document.getElementById('camera-status-dot');
    const label = document.getElementById('camera-status-text');
    const overlay = document.getElementById('camera-overlay');

    dot.className = `status-dot ${status}`;
    label.textContent = text;

    if (status === 'active') {
      overlay.style.display = 'none';
    } else {
      overlay.style.display = 'flex';
      overlay.querySelector('p').textContent = text;
    }
  }

  // Update hand statistics in camera side card
  function updateHandStats(detected, details) {
    const handBadge = document.getElementById('hand-badge');
    const fingersStat = document.getElementById('stat-fingers');
    const handStat = document.getElementById('stat-hand');

    if (!detected) {
      handBadge.textContent = 'No hands detected';
      handBadge.className = 'hand-badge';
      fingersStat.textContent = '—';
      handStat.textContent = '—';
    } else {
      const handLabel = details.handedness;
      handBadge.textContent = `${handLabel} Hand Tracked`;
      handBadge.className = 'hand-badge active-badge';

      handStat.textContent = handLabel;

      if (details.fingers) {
        const up = details.fingers.filter(Boolean).length;
        fingersStat.textContent = `${up}/5`;
      }
    }
  }

  // Update current detection cards
  function updateDetection(letter, confidence, progress, stability, holdTimeText) {
    const letterDisplay = document.getElementById('sign-letter');
    const wordDisplay = document.getElementById('sign-word');
    const confPct = document.getElementById('confidence-percent');
    const confFill = document.getElementById('confidence-fill');
    const pulse = document.getElementById('detection-pulse');
    
    const stabilityStat = document.getElementById('stat-stability');
    const holdStat = document.getElementById('stat-hold');

    stabilityStat.textContent = stability ? `${Math.round(stability * 100)}%` : '—';
    holdStat.textContent = holdTimeText || '0.0s';

    if (!letter) {
      letterDisplay.textContent = '?';
      wordDisplay.textContent = 'Show a hand sign…';
      confPct.textContent = '0%';
      confFill.style.width = '0%';
      pulse.classList.remove('active-pulse');
      return;
    }

    letterDisplay.textContent = letter;
    pulse.classList.add('active-pulse');

    const roundedConf = Math.round(confidence * 100);
    confPct.textContent = `${roundedConf}%`;
    confFill.style.width = `${roundedConf}%`;

    if (letter === 'HELLO') {
      wordDisplay.textContent = 'HELLO';
    } else if (letter === 'SPACE') {
      wordDisplay.textContent = 'SPACE (Adds space)';
    } else {
      wordDisplay.textContent = `Letter "${letter}"`;
    }

    // Set hold progress styling
    if (progress > 0 && progress < 1) {
      confFill.style.background = 'linear-gradient(90deg, #10b981, #67e8f9)';
    } else {
      confFill.style.background = '';
    }
  }

  // Update Sentence Displays
  function updateSentence(textData) {
    const display = document.getElementById('sentence-display');
    const buffer = document.getElementById('letter-buffer');

    buffer.textContent = textData.letterBuffer || '—';

    if (!textData.fullText) {
      display.innerHTML = '<span class="placeholder">Hold a sign for ~1s to add letters…</span>';
    } else {
      display.textContent = textData.fullText;
    }
  }

  // Microphone state STT triggers
  function setMicListening(listening) {
    const btn = document.getElementById('btn-mic');
    const hint = document.getElementById('mic-hint');

    btn.setAttribute('aria-pressed', listening);
    if (listening) {
      btn.classList.add('recording');
      hint.textContent = 'Listening… speak clearly';
    } else {
      btn.classList.remove('recording');
      hint.textContent = 'Tap to speak';
    }
  }

  function setRecognizedSpeech(text) {
    const box = document.getElementById('speech-text-display');
    if (!text) {
      box.innerHTML = '<span class="placeholder">Your speech will appear here…</span>';
    } else {
      box.textContent = text;
    }
  }

  // Animator Panel Updates
  function updateAnimatorProgress(percentage) {
    const fill = document.getElementById('anim-progress-fill');
    fill.style.width = `${percentage}%`;
    fill.setAttribute('aria-valuenow', Math.round(percentage));
  }

  function updateAnimatorLetter(letter) {
    document.getElementById('anim-letter-display').textContent = letter || '—';
  }

  function renderWordStrip(text, activeIdx) {
    const strip = document.getElementById('anim-word-strip');
    strip.innerHTML = '';

    if (!text) return;

    for (let i = 0; i < text.length; i++) {
      const wordSpan = document.createElement('span');
      wordSpan.className = `strip-letter ${i === activeIdx ? 'active-letter' : ''}`;
      wordSpan.textContent = text[i];
      wordSpan.setAttribute('role', 'listitem');
      strip.appendChild(wordSpan);
    }
  }

  function setAnimPlayButtonState(playing) {
    const btn = document.getElementById('btn-anim-play');
    btn.textContent = playing ? '⏸ Pause' : '▶ Play';
  }

  // Voices configuration
  function populateVoicesList(voices) {
    const select = document.getElementById('voice-select');
    select.innerHTML = '';
    
    voices.forEach(voice => {
      const opt = document.createElement('option');
      opt.value = voice.name;
      opt.textContent = `${voice.name} (${voice.lang})`;
      if (voice.default) opt.selected = true;
      select.appendChild(opt);
    });
  }

  // Toast / System updates alerts
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 400);
    }, 3000);
  }

  // History panel manager
  function addHistoryItem(sourceText, translationText, type) {
    const list = document.getElementById('history-list');
    const emptyMsg = list.querySelector('.history-empty');
    if (emptyMsg) emptyMsg.remove();

    const item = document.createElement('div');
    item.className = 'history-item glass-card';
    
    const icon = type === 'speech' ? '🎤' : '👋';
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    item.innerHTML = `
      <div class="hist-header">
        <span class="hist-icon">${icon}</span>
        <span class="hist-time">${timestamp}</span>
      </div>
      <div class="hist-body">
        <div class="hist-source">"${sourceText}"</div>
        <div class="hist-translation">→ ${translationText}</div>
      </div>
    `;

    list.insertBefore(item, list.firstChild);
  }

  function clearHistory() {
    const list = document.getElementById('history-list');
    list.innerHTML = '<div class="history-empty" aria-label="No history">No translations yet — start signing or speaking! 🤟</div>';
    showToast('Session history cleared', 'success');
  }

  return {
    init,
    setCameraStatus,
    updateHandStats,
    updateDetection,
    updateSentence,
    setMicListening,
    setRecognizedSpeech,
    updateAnimatorProgress,
    updateAnimatorLetter,
    renderWordStrip,
    setAnimPlayButtonState,
    populateVoicesList,
    showToast,
    addHistoryItem,
    isAutoSpeak: () => isAutoSpeakActive
  };
})();
