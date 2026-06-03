/**
 * app.js
 * Application entry point and controller orchestrating tracking, recognition, settings, and animation modules.
 */
'use strict';

document.addEventListener('DOMContentLoaded', () => {
  let minConfidenceSetting = 0.70;
  let fpsLastTime = performance.now();
  let fpsFrames = 0;
  let fpsText = '-- FPS';

  // ── 1. Initialize Supporting Modules ─────────────────────────────
  
  // Sentence builder callback
  window.SentenceBuilder.init({
    minHoldTime: 1000,
    onUpdate: (data) => {
      window.UI.updateSentence(data);
    }
  });

  // Speech API callback
  window.SpeechInterface.init({
    onResult: (transcript) => {
      window.UI.setRecognizedSpeech(transcript);
      window.UI.addHistoryItem(transcript, 'ASL Animations', 'speech');
      
      // Convert spoken words to sign animator sequences
      window.SignAnimator.setSequence(transcript);
      window.SignAnimator.play();
      window.UI.setAnimPlayButtonState(true);
      window.UI.renderWordStrip(transcript, 0);
    },
    onStatus: (status, details) => {
      if (status === 'listening') {
        window.UI.setMicListening(true);
      } else if (status === 'idle') {
        window.UI.setMicListening(false);
      } else if (status === 'error') {
        window.UI.setMicListening(false);
        window.UI.showToast(`Speech error: ${details}`, 'danger');
      } else if (status === 'unsupported') {
        window.UI.showToast('Speech recognition not supported in this browser.', 'warning');
      }
    }
  });

  // Populate voice options after browser initializes synthesis engines
  setTimeout(() => {
    const voices = window.SpeechInterface.getVoices();
    window.UI.populateVoicesList(voices);
    
    // Choose default voice if available
    if (voices.length > 0) {
      window.SpeechInterface.setVoice(voices[0].name);
    }
  }, 600);

  // Sign Animator Canvas Callbacks
  const canvasEl = document.getElementById('sign-canvas');
  window.SignAnimator.init(canvasEl, {
    onProgress: (pct) => {
      window.UI.updateAnimatorProgress(pct);
    },
    onLetterChange: (letter, index) => {
      window.UI.updateAnimatorLetter(letter);
      
      const textQueue = window.SignAnimator.getQueue();
      window.UI.renderWordStrip(textQueue.join(''), index);
    }
  });

  // ── 2. Real-Time Camera Detection Loop ────────────────────────────
  
  const videoEl = document.getElementById('input-video');
  const canvasElTracker = document.getElementById('output-canvas');

  // MediaPipe hands processing loop
  const onHandTrackerResults = (handData) => {
    // 1. Calculate FPS
    const now = performance.now();
    fpsFrames++;
    if (now > fpsLastTime + 1000) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsLastTime));
      fpsText = `${fps} FPS`;
      document.getElementById('fps-counter').textContent = fpsText;
      fpsFrames = 0;
      fpsLastTime = now;
    }

    if (!handData) {
      // Clear classification UI
      window.GestureClassifier.reset();
      window.UI.updateHandStats(false);
      
      const holdTimeSecs = '0.0s';
      window.UI.updateDetection(null, 0, 0, 0, holdTimeSecs);
      
      // Let sentence builder know hand is missing (resets debounce)
      window.SentenceBuilder.processDetection(null, 0, minConfidenceSetting);
      return;
    }

    // 2. Classify gesture
    const classification = window.GestureClassifier.classify(
      handData.landmarks,
      handData.handedness
    );

    // Update camera indicators
    window.UI.updateHandStats(true, {
      handedness: handData.handedness,
      fingers: classification ? classification.fingers : null
    });

    if (classification) {
      // 3. Process detection through hold-time logic
      const progress = window.SentenceBuilder.processDetection(
        classification.letter,
        classification.confidence,
        minConfidenceSetting
      );

      // Determine hold time text based on progress
      const elapsedHold = (progress * parseFloat(document.getElementById('hold-time-input').value)).toFixed(1);
      const holdTimeStr = `${elapsedHold}s`;

      window.UI.updateDetection(
        classification.letter,
        classification.confidence,
        progress,
        classification.stability,
        holdTimeStr
      );

      // 4. Auto speak completed sentence triggers
      if (progress === 1 && window.UI.isAutoSpeak()) {
        const fullText = window.SentenceBuilder.getFullText();
        if (fullText) {
          window.SpeechInterface.speak(fullText);
        }
      }
    }
  };

  // Initialize tracker stream
  window.HandTracker.init(videoEl, canvasElTracker, onHandTrackerResults);

  // Auto-start webcam tracking
  window.UI.setCameraStatus('loading', 'Starting camera stream…');
  window.HandTracker.start()
    .then(() => {
      window.UI.setCameraStatus('active', 'Camera Active');
      window.UI.showToast('Camera stream successfully loaded!', 'success');
    })
    .catch((err) => {
      window.UI.setCameraStatus('error', 'Camera Blocked');
      window.UI.showToast('Could not load camera. Please check permissions.', 'danger');
      console.error(err);
    });

  // ── 3. Bind Core Control Actions ──────────────────────────────────
  
  const uiHandlers = {
    // Camera settings
    onToggleSkeleton: (visible) => {
      window.HandTracker.setSkeletonVisible(visible);
    },
    // TTS triggers
    onSpeakSentence: () => {
      const sentence = window.SentenceBuilder.getFullText();
      if (sentence) {
        window.SpeechInterface.speak(sentence);
        window.UI.addHistoryItem(sentence, 'Audio Spoken', 'sign');
        window.UI.showToast('Speaking sentence...', 'info');
      } else {
        window.UI.showToast('Nothing to speak!', 'warning');
      }
    },
    onBackspace: () => {
      window.SentenceBuilder.backspace();
    },
    onClearSentence: () => {
      window.SentenceBuilder.clear();
      window.UI.showToast('Sentence cleared', 'info');
    },
    // Voice configurations
    onVoiceChange: (voiceName) => {
      window.SpeechInterface.setVoice(voiceName);
    },
    onSpeechRateChange: (rate) => {
      window.SpeechInterface.setRate(rate);
    },
    onSpeechPitchChange: (pitch) => {
      window.SpeechInterface.setPitch(pitch);
    },
    // STT triggers
    onMicToggle: () => {
      window.SpeechInterface.toggleListening();
    },
    onConvertText: (text) => {
      if (text && text.trim() !== '') {
        window.UI.setRecognizedSpeech(text);
        window.UI.addHistoryItem(text, 'ASL Animations', 'speech');
        
        window.SignAnimator.setSequence(text);
        window.SignAnimator.play();
        window.UI.setAnimPlayButtonState(true);
        window.UI.renderWordStrip(text, 0);
        
        document.getElementById('text-input-field').value = '';
      } else {
        window.UI.showToast('Please type some text first', 'warning');
      }
    },
    // Detection configs
    onHoldTimeChange: (ms) => {
      window.SentenceBuilder.setMinHoldTime(ms);
    },
    onMinConfidenceChange: (pct) => {
      minConfidenceSetting = pct;
    },
    // Animator speed and controls
    onAnimPlayToggle: () => {
      const active = window.SignAnimator.isPlaying();
      if (active) {
        window.SignAnimator.pause();
        window.UI.setAnimPlayButtonState(false);
      } else {
        window.SignAnimator.play();
        window.UI.setAnimPlayButtonState(true);
      }
    },
    onAnimPrev: () => {
      window.SignAnimator.prev();
      window.UI.setAnimPlayButtonState(false);
    },
    onAnimNext: () => {
      window.SignAnimator.next();
      window.UI.setAnimPlayButtonState(false);
    },
    onAnimSpeedChange: (speed) => {
      window.SignAnimator.setSpeed(speed);
    }
  };

  // Initialize UI controls with handlers callback
  window.UI.init(uiHandlers);

  // Setup pause camera button listener
  document.getElementById('btn-pause-camera').addEventListener('click', (e) => {
    const isRunning = window.HandTracker.isActive();
    if (isRunning) {
      window.HandTracker.stop();
      window.UI.setCameraStatus('error', 'Camera Paused');
      e.target.innerHTML = '▶ Resume';
      window.UI.showToast('Camera paused', 'info');
    } else {
      window.UI.setCameraStatus('loading', 'Resuming camera...');
      window.HandTracker.start()
        .then(() => {
          window.UI.setCameraStatus('active', 'Camera Active');
          e.target.innerHTML = '⏸ Pause';
          window.UI.showToast('Camera resumed', 'success');
        })
        .catch(() => {
          window.UI.setCameraStatus('error', 'Failed to restart camera');
        });
    }
  });

  // Setup flip camera button listener
  let cameraFlipped = true;
  document.getElementById('btn-flip-camera').addEventListener('click', () => {
    cameraFlipped = !cameraFlipped;
    window.HandTracker.setFlipped(cameraFlipped);
    window.UI.showToast(cameraFlipped ? 'Camera mirrored' : 'Camera normal', 'info');
  });

});
