/**
 * speechOutput.js
 * Interfaces with the Web Speech APIs for:
 * 1. Text-to-Speech (TTS) via window.speechSynthesis
 * 2. Speech-to-Text (STT) via webkitSpeechRecognition
 */
'use strict';

window.SpeechInterface = (function () {
  let synth = window.speechSynthesis;
  let recognition = null;
  let selectedVoice = null;
  let speechRate = 1.0;
  let speechPitch = 1.0;
  let onSpeechResultCallback = null;
  let onSpeechStatusCallback = null;
  let isListening = false;

  function init(options) {
    if (options) {
      if (options.onResult) onSpeechResultCallback = options.onResult;
      if (options.onStatus) onSpeechStatusCallback = options.onStatus;
    }

    // Set up Speech Recognition (STT)
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        isListening = true;
        updateStatus('listening');
      };

      recognition.onerror = (event) => {
        isListening = false;
        updateStatus('error', event.error);
      };

      recognition.onend = () => {
        isListening = false;
        updateStatus('idle');
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (onSpeechResultCallback) {
          onSpeechResultCallback(transcript);
        }
      };
    }
  }

  // Get list of voices
  function getVoices() {
    if (!synth) return [];
    return synth.getVoices();
  }

  // Speak text
  function speak(text) {
    if (!synth) return;
    if (synth.speaking) {
      synth.cancel();
    }

    if (!text || text.trim() === '') return;

    const utterance = new SpeechSynthesisUtterance(text);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }
    utterance.rate = speechRate;
    utterance.pitch = speechPitch;
    synth.speak(utterance);
  }

  // Recognition Controls
  function startListening() {
    if (!recognition) {
      updateStatus('unsupported');
      return;
    }
    if (isListening) return;
    try {
      recognition.start();
    } catch (e) {
      console.error(e);
    }
  }

  function stopListening() {
    if (!recognition) return;
    if (!isListening) return;
    recognition.stop();
  }

  function toggleListening() {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }

  // Settings Setters
  function setVoice(voiceName) {
    const voices = getVoices();
    selectedVoice = voices.find(v => v.name === voiceName) || null;
  }

  function setRate(rate) {
    speechRate = parseFloat(rate);
  }

  function setPitch(pitch) {
    speechPitch = parseFloat(pitch);
  }

  function updateStatus(status, details = '') {
    if (onSpeechStatusCallback) {
      onSpeechStatusCallback(status, details);
    }
  }

  return {
    init,
    getVoices,
    speak,
    startListening,
    stopListening,
    toggleListening,
    setVoice,
    setRate,
    setPitch,
    isSupported: () => !!recognition,
    isListening: () => isListening
  };
})();
