/**
 * handTracker.js
 * Manages webcam access and MediaPipe Hands tracking/rendering.
 */
'use strict';

window.HandTracker = (function () {
  let hands = null;
  let camera = null;
  let videoElement = null;
  let canvasElement = null;
  let canvasCtx = null;
  let onResultsCallback = null;
  let active = false;
  let showSkeleton = true;
  let isFlipped = true;

  // Initialize MediaPipe Hands
  function init(videoEl, canvasEl, onResults) {
    videoElement = videoEl;
    canvasElement = canvasEl;
    canvasCtx = canvasEl.getContext('2d');
    onResultsCallback = onResults;

    hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    hands.onResults(handleResults);
  }

  // Start tracking
  async function start() {
    if (active) return;
    active = true;

    try {
      camera = new Camera(videoElement, {
        onFrame: async () => {
          if (active) {
            await hands.send({ image: videoElement });
          }
        },
        width: 640,
        height: 480
      });
      await camera.start();
    } catch (err) {
      active = false;
      throw err;
    }
  }

  // Stop tracking
  async function stop() {
    active = false;
    if (camera) {
      await camera.stop();
      camera = null;
    }
  }

  // Set skeleton overlay visibility
  function setSkeletonVisible(visible) {
    showSkeleton = visible;
  }

  // Set camera horizontal flip
  function setFlipped(flipped) {
    isFlipped = flipped;
    if (videoElement) {
      if (flipped) {
        videoElement.style.transform = 'scaleX(-1)';
      } else {
        videoElement.style.transform = 'scaleX(1)';
      }
    }
  }

  // Process MediaPipe results
  function handleResults(results) {
    // Clear canvas
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    // Apply mirroring if active
    if (isFlipped) {
      canvasCtx.translate(canvasElement.width, 0);
      canvasCtx.scale(-1, 1);
    }

    let detectedHand = null;

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0];
      const handedness = results.multiHandedness[0].label; // Left or Right
      detectedHand = { landmarks, handedness };

      // Render hand landmarks skeleton
      if (showSkeleton) {
        // Connections
        drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, {
          color: '#38bdf8',
          lineWidth: 3
        });
        // Joints
        drawLandmarks(canvasCtx, landmarks, {
          color: '#f43f5e',
          lineWidth: 1,
          radius: (data) => {
            // Highlight finger tips
            return [4, 8, 12, 16, 20].includes(data.index) ? 5 : 3;
          }
        });
      }
    }

    canvasCtx.restore();

    // Trigger callback
    if (onResultsCallback) {
      onResultsCallback(detectedHand);
    }
  }

  return {
    init,
    start,
    stop,
    setSkeletonVisible,
    setFlipped,
    isActive: () => active
  };
})();
