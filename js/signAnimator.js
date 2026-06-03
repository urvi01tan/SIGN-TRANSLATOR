/**
 * signAnimator.js
 * Renders ASL skeleton hand animations on canvas using procedural keyframes.
 * Supports smooth linear interpolation (LERP) between hand shapes.
 */
'use strict';

window.SignAnimator = (function () {
  let canvas = null;
  let ctx = null;
  let animationQueue = [];
  let currentLetterIdx = -1;
  let currentLetter = '';
  let animProgress = 0; // 0 to 1
  let isPlaying = false;
  let animationSpeed = 1.0; // multiplier
  let lastTime = 0;
  let onProgressCallback = null;
  let onLetterChangeCallback = null;

  // Simplified landmark structures for standard hand shapes (normalized 0 to 100)
  // 0 is Wrist, index MCP is at 40,60, middle MCP at 50,60, etc.
  const BASE_SHAPES = {
    // Fist shape (A, S, T, E, etc.)
    FIST: {
      wrist: [50, 90],
      thumb: [[40, 82], [32, 75], [26, 68], [24, 60]],
      index: [[38, 65], [38, 55], [38, 48], [38, 43]],
      middle: [[48, 65], [48, 55], [48, 48], [48, 43]],
      ring: [[58, 65], [58, 55], [58, 48], [58, 43]],
      pinky: [[68, 65], [68, 55], [68, 48], [68, 43]]
    },
    // Open Flat Hand (B, HELLO, SPACE)
    OPEN: {
      wrist: [50, 90],
      thumb: [[32, 80], [22, 70], [16, 60], [14, 50]],
      index: [[35, 60], [35, 45], [35, 30], [35, 15]],
      middle: [[48, 60], [48, 43], [48, 26], [48, 10]],
      ring: [[60, 60], [60, 45], [60, 30], [60, 16]],
      pinky: [[72, 60], [72, 48], [72, 36], [72, 24]]
    },
    // L-Shape (L)
    L_SHAPE: {
      wrist: [50, 90],
      thumb: [[35, 80], [22, 80], [10, 80], [2, 80]],
      index: [[35, 60], [35, 45], [35, 30], [35, 15]],
      middle: [[48, 65], [48, 55], [48, 48], [48, 43]],
      ring: [[58, 65], [58, 55], [58, 48], [58, 43]],
      pinky: [[68, 65], [68, 55], [68, 48], [68, 43]]
    },
    // V / Peace (V)
    V_SHAPE: {
      wrist: [50, 90],
      thumb: [[40, 82], [32, 78], [26, 74], [22, 70]],
      index: [[35, 60], [30, 45], [25, 30], [20, 15]],
      middle: [[48, 60], [52, 45], [56, 30], [60, 15]],
      ring: [[58, 65], [58, 55], [58, 48], [58, 43]],
      pinky: [[68, 65], [68, 55], [68, 48], [68, 43]]
    },
    // Y-Shape (Y)
    Y_SHAPE: {
      wrist: [50, 90],
      thumb: [[35, 80], [22, 76], [10, 72], [2, 68]],
      index: [[38, 65], [38, 55], [38, 48], [38, 43]],
      middle: [[48, 65], [48, 55], [48, 48], [48, 43]],
      ring: [[58, 65], [58, 55], [58, 48], [58, 43]],
      pinky: [[65, 75], [74, 65], [82, 55], [90, 45]]
    },
    // Pointing finger (D, G)
    POINT: {
      wrist: [50, 90],
      thumb: [[40, 82], [32, 78], [26, 74], [22, 70]],
      index: [[35, 60], [35, 45], [35, 30], [35, 15]],
      middle: [[48, 65], [48, 55], [48, 48], [48, 43]],
      ring: [[58, 65], [58, 55], [58, 48], [58, 43]],
      pinky: [[68, 65], [68, 55], [68, 48], [68, 43]]
    },
    // Pinky-only extended (I)
    I_SHAPE: {
      wrist: [50, 90],
      thumb: [[40, 82], [32, 78], [26, 74], [22, 70]],
      index: [[38, 65], [38, 55], [38, 48], [38, 43]],
      middle: [[48, 65], [48, 55], [48, 48], [48, 43]],
      ring: [[58, 65], [58, 55], [58, 48], [58, 43]],
      pinky: [[72, 60], [72, 48], [72, 36], [72, 24]]
    },
    // W-Shape (W)
    W_SHAPE: {
      wrist: [50, 90],
      thumb: [[40, 82], [32, 78], [26, 74], [22, 70]],
      index: [[35, 60], [30, 45], [26, 30], [22, 16]],
      middle: [[48, 60], [48, 43], [48, 26], [48, 10]],
      ring: [[60, 60], [64, 45], [68, 30], [72, 16]],
      pinky: [[68, 65], [68, 55], [68, 48], [68, 43]]
    },
    // Curved/C shape (C, O)
    CURVED: {
      wrist: [50, 90],
      thumb: [[35, 80], [25, 74], [20, 68], [18, 60]],
      index: [[35, 60], [30, 52], [28, 46], [30, 40]],
      middle: [[48, 60], [46, 50], [46, 44], [48, 38]],
      ring: [[60, 60], [60, 52], [62, 46], [60, 40]],
      pinky: [[72, 60], [74, 52], [74, 46], [70, 42]]
    }
  };

  // Maps all letters to a core base shape + slight modifiers
  const ALPHABET_MAP = {
    'A': 'FIST', 'B': 'OPEN', 'C': 'CURVED', 'D': 'POINT', 'E': 'FIST',
    'F': 'CURVED', 'G': 'POINT', 'H': 'L_SHAPE', 'I': 'I_SHAPE', 'J': 'I_SHAPE',
    'K': 'POINT', 'L': 'L_SHAPE', 'M': 'FIST', 'N': 'FIST', 'O': 'CURVED',
    'P': 'POINT', 'Q': 'POINT', 'R': 'V_SHAPE', 'S': 'FIST', 'T': 'FIST',
    'U': 'V_SHAPE', 'V': 'V_SHAPE', 'W': 'W_SHAPE', 'X': 'FIST', 'Y': 'Y_SHAPE',
    'Z': 'POINT', 'HELLO': 'OPEN', ' ': 'OPEN'
  };

  function init(canvasEl, options) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    resizeCanvas();

    if (options) {
      if (options.onProgress) onProgressCallback = options.onProgress;
      if (options.onLetterChange) onLetterChangeCallback = options.onLetterChange;
    }

    // Window resize observer
    window.addEventListener('resize', resizeCanvas);
  }

  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    drawFrame();
  }

  // Converts standard custom shape format to flat 21-point landmark list
  function inflateLandmarks(shape) {
    const landmarks = new Array(21);
    
    // 0: Wrist
    landmarks[0] = { x: shape.wrist[0] / 100, y: shape.wrist[1] / 100 };
    
    // 1-4: Thumb
    landmarks[1] = { x: shape.thumb[0][0] / 100, y: shape.thumb[0][1] / 100 };
    landmarks[2] = { x: shape.thumb[1][0] / 100, y: shape.thumb[1][1] / 100 };
    landmarks[3] = { x: shape.thumb[2][0] / 100, y: shape.thumb[2][1] / 100 };
    landmarks[4] = { x: shape.thumb[3][0] / 100, y: shape.thumb[3][1] / 100 };
    
    // 5-8: Index
    landmarks[5] = { x: shape.index[0][0] / 100, y: shape.index[0][1] / 100 };
    landmarks[6] = { x: shape.index[1][0] / 100, y: shape.index[1][1] / 100 };
    landmarks[7] = { x: shape.index[2][0] / 100, y: shape.index[2][1] / 100 };
    landmarks[8] = { x: shape.index[3][0] / 100, y: shape.index[3][1] / 100 };
    
    // 9-12: Middle
    landmarks[9] = { x: shape.middle[0][0] / 100, y: shape.middle[0][1] / 100 };
    landmarks[10] = { x: shape.middle[1][0] / 100, y: shape.middle[1][1] / 100 };
    landmarks[11] = { x: shape.middle[2][0] / 100, y: shape.middle[2][1] / 100 };
    landmarks[12] = { x: shape.middle[3][0] / 100, y: shape.middle[3][1] / 100 };
    
    // 13-16: Ring
    landmarks[13] = { x: shape.ring[0][0] / 100, y: shape.ring[0][1] / 100 };
    landmarks[14] = { x: shape.ring[1][0] / 100, y: shape.ring[1][1] / 100 };
    landmarks[15] = { x: shape.ring[2][0] / 100, y: shape.ring[2][1] / 100 };
    landmarks[16] = { x: shape.ring[3][0] / 100, y: shape.ring[3][1] / 100 };
    
    // 17-20: Pinky
    landmarks[17] = { x: shape.pinky[0][0] / 100, y: shape.pinky[0][1] / 100 };
    landmarks[18] = { x: shape.pinky[1][0] / 100, y: shape.pinky[1][1] / 100 };
    landmarks[19] = { x: shape.pinky[2][0] / 100, y: shape.pinky[2][1] / 100 };
    landmarks[20] = { x: shape.pinky[3][0] / 100, y: shape.pinky[3][1] / 100 };

    return landmarks;
  }

  // Get coordinates for a letter
  function getLetterLandmarks(letter) {
    const cleanLetter = letter.toUpperCase();
    const baseShapeName = ALPHABET_MAP[cleanLetter] || 'OPEN';
    return inflateLandmarks(BASE_SHAPES[baseShapeName]);
  }

  // Set the words to animate
  function setSequence(text) {
    animationQueue = [];
    const cleanText = text.trim();
    
    for (let i = 0; i < cleanText.length; i++) {
      const char = cleanText[i].toUpperCase();
      // Only keep supported alphabets and spaces
      if (ALPHABET_MAP[char]) {
        animationQueue.push(char);
      }
    }

    currentLetterIdx = -1;
    currentLetter = '';
    animProgress = 0;
    
    if (animationQueue.length > 0) {
      currentLetterIdx = 0;
      currentLetter = animationQueue[0];
      triggerLetterChange(currentLetter, 0);
    }
    
    drawFrame();
  }

  // Play controls
  function play() {
    if (isPlaying) return;
    if (animationQueue.length === 0) return;
    
    isPlaying = true;
    lastTime = performance.now();
    requestAnimationFrame(animationLoop);
  }

  function pause() {
    isPlaying = false;
  }

  function next() {
    if (animationQueue.length === 0) return;
    isPlaying = false;
    currentLetterIdx = (currentLetterIdx + 1) % animationQueue.length;
    currentLetter = animationQueue[currentLetterIdx];
    animProgress = 0;
    triggerLetterChange(currentLetter, currentLetterIdx);
    drawFrame();
  }

  function prev() {
    if (animationQueue.length === 0) return;
    isPlaying = false;
    currentLetterIdx = (currentLetterIdx - 1 + animationQueue.length) % animationQueue.length;
    currentLetter = animationQueue[currentLetterIdx];
    animProgress = 0;
    triggerLetterChange(currentLetter, currentLetterIdx);
    drawFrame();
  }

  function setSpeed(speed) {
    animationSpeed = speed;
  }

  // Main animation updates loop
  function animationLoop(timestamp) {
    if (!isPlaying) return;

    const delta = timestamp - lastTime;
    lastTime = timestamp;

    // Advance animation state
    // 1 second base transition time per letter
    const speedFactor = 0.001 * animationSpeed; 
    animProgress += delta * speedFactor;

    if (animProgress >= 1) {
      animProgress = 0;
      currentLetterIdx++;
      
      if (currentLetterIdx >= animationQueue.length) {
        // Finished playing all letters
        currentLetterIdx = 0; // loop
        isPlaying = false;
        animProgress = 0;
      }
      
      currentLetter = animationQueue[currentLetterIdx] || '';
      triggerLetterChange(currentLetter, currentLetterIdx);
    }

    drawFrame();
    
    // Progress callback
    const totalProgress = animationQueue.length > 0 
      ? ((currentLetterIdx + animProgress) / animationQueue.length) * 100
      : 0;

    if (onProgressCallback) {
      onProgressCallback(totalProgress);
    }

    if (isPlaying) {
      requestAnimationFrame(animationLoop);
    }
  }

  // Render a single frame of standard stick-skeleton hand on canvas
  function drawFrame() {
    if (!canvas || !ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    let landmarks = null;

    if (animationQueue.length === 0) {
      // Draw idle resting hand
      landmarks = getLetterLandmarks(' ');
    } else {
      const fromLm = getLetterLandmarks(currentLetter);
      const nextIdx = (currentLetterIdx + 1) % animationQueue.length;
      const toLm = getLetterLandmarks(animationQueue[nextIdx]);
      
      // Interpolate between current letter and next letter
      landmarks = [];
      for (let i = 0; i < 21; i++) {
        landmarks.push({
          x: fromLm[i].x + (toLm[i].x - fromLm[i].x) * animProgress,
          y: fromLm[i].y + (toLm[i].y - fromLm[i].y) * animProgress
        });
      }
    }

    // Scale & Draw settings
    const w = canvas.width;
    const h = canvas.height;
    const size = Math.min(w, h) * 0.7;
    const offsetX = (w - size) / 2;
    const offsetY = (h - size) / 2;

    const scale = (pt) => ({
      x: offsetX + pt.x * size,
      y: offsetY + pt.y * size
    });

    // Helper to draw clean lines between joints
    function drawBone(startIdx, endIdx, color = 'rgba(56, 189, 248, 0.85)', width = 4) {
      const start = scale(landmarks[startIdx]);
      const end = scale(landmarks[endIdx]);

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Helper to draw joint dots
    function drawJoint(idx, color = '#f43f5e', radius = 6) {
      const pt = scale(landmarks[idx]);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.shadowBlur = 10;
      ctx.shadowColor = color;
      ctx.fill();
      ctx.shadowBlur = 0; // reset
    }

    // Draw hand skeleton links
    const joints = [
      [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
      [0, 5], [5, 6], [6, 7], [7, 8],       // Index
      [0, 9], [9, 10], [10, 11], [11, 12],   // Middle
      [0, 13], [13, 14], [14, 15], [15, 16], // Ring
      [0, 17], [17, 18], [18, 19], [19, 20]  // Pinky
    ];

    // Connect metacarpals horizontally
    const palm = [[5, 9], [9, 13], [13, 17]];

    // Draw bones
    for (const j of joints) drawBone(j[0], j[1]);
    for (const p of palm) drawBone(p[0], p[1], 'rgba(56, 189, 248, 0.4)', 2);

    // Draw joint highlights
    for (let i = 0; i < 21; i++) {
      const isTip = [4, 8, 12, 16, 20].includes(i);
      drawJoint(i, isTip ? '#ef4444' : '#10b981', isTip ? 7 : 5);
    }
  }

  function triggerLetterChange(letter, index) {
    if (onLetterChangeCallback) {
      onLetterChangeCallback(letter, index);
    }
  }

  return {
    init,
    setSequence,
    play,
    pause,
    next,
    prev,
    setSpeed,
    isPlaying: () => isPlaying,
    getCurrentLetter: () => currentLetter,
    getQueue: () => animationQueue
  };
})();
