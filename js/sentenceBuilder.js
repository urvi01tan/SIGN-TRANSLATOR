/**
 * sentenceBuilder.js
 * Manages ASL detection confirmation, letter buffer, and word accumulation.
 */
'use strict';

window.SentenceBuilder = (function () {
  let sentence = '';
  let letterBuffer = '';
  let lastLetter = '';
  let holdStartTime = null;
  let minHoldTime = 1000; // milliseconds required to confirm a sign
  let onUpdateCallback = null;

  function init(options) {
    if (options) {
      if (options.minHoldTime) minHoldTime = options.minHoldTime;
      if (options.onUpdate) onUpdateCallback = options.onUpdate;
    }
    reset();
  }

  function setMinHoldTime(ms) {
    minHoldTime = ms;
  }

  // Processes raw real-time detection, returns hold progress fraction (0 to 1)
  function processDetection(detectedLetter, confidence, minConfidence) {
    if (!detectedLetter || confidence < minConfidence) {
      // Clear hold state if detection is weak or gone
      lastLetter = '';
      holdStartTime = null;
      return 0;
    }

    const now = Date.now();

    if (detectedLetter !== lastLetter) {
      // Started holding a new letter
      lastLetter = detectedLetter;
      holdStartTime = now;
      return 0;
    }

    // Still holding the same letter
    const elapsed = now - holdStartTime;
    const progress = Math.min(elapsed / minHoldTime, 1);

    if (elapsed >= minHoldTime) {
      // Letter hold completed! Commit it.
      commitSign(detectedLetter);
      // Reset hold time so we don't spam the same letter continuously
      holdStartTime = now;
    }

    return progress;
  }

  function commitSign(sign) {
    if (sign === 'HELLO') {
      // Greeting word
      addWord('Hello');
    } else if (sign === 'SPACE') {
      // Custom gesture for space
      addSpace();
    } else if (sign.length === 1) {
      // Normal alphabet letter
      addLetter(sign);
    }
  }

  function addLetter(char) {
    letterBuffer += char;
    triggerUpdate();
  }

  function addWord(word) {
    if (letterBuffer.length > 0) {
      commitBuffer();
    }
    if (sentence.length > 0 && !sentence.endsWith(' ')) {
      sentence += ' ';
    }
    sentence += word;
    triggerUpdate();
  }

  function commitBuffer() {
    if (letterBuffer.length === 0) return;
    if (sentence.length > 0 && !sentence.endsWith(' ')) {
      sentence += ' ';
    }
    sentence += letterBuffer;
    letterBuffer = '';
    triggerUpdate();
  }

  function addSpace() {
    commitBuffer();
    if (sentence.length > 0 && !sentence.endsWith(' ')) {
      sentence += ' ';
      triggerUpdate();
    }
  }

  function backspace() {
    if (letterBuffer.length > 0) {
      letterBuffer = letterBuffer.slice(0, -1);
    } else if (sentence.length > 0) {
      sentence = sentence.slice(0, -1);
    }
    triggerUpdate();
  }

  function clear() {
    sentence = '';
    letterBuffer = '';
    lastLetter = '';
    holdStartTime = null;
    triggerUpdate();
  }

  function reset() {
    clear();
  }

  function triggerUpdate() {
    if (onUpdateCallback) {
      onUpdateCallback({
        sentence: sentence,
        letterBuffer: letterBuffer,
        fullText: sentence + letterBuffer
      });
    }
  }

  return {
    init,
    setMinHoldTime,
    processDetection,
    commitBuffer,
    addSpace,
    backspace,
    clear,
    getSentence: () => sentence,
    getLetterBuffer: () => letterBuffer,
    getFullText: () => sentence + letterBuffer
  };
})();
