/**
 * gestureClassifier.js
 * ASL hand-sign recognition from MediaPipe 21-point landmarks.
 * Uses geometric heuristics + temporal smoothing (LSTM-like sliding window).
 */
'use strict';

window.GestureClassifier = (function () {

  // ── Landmark indices (MediaPipe Hands) ──────────────────────────
  const LM = {
    WRIST: 0,
    THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
    INDEX_MCP: 5, INDEX_PIP: 6, INDEX_DIP: 7, INDEX_TIP: 8,
    MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_DIP: 11, MIDDLE_TIP: 12,
    RING_MCP: 13, RING_PIP: 14, RING_DIP: 15, RING_TIP: 16,
    PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP: 19, PINKY_TIP: 20
  };

  // ── Temporal smoothing buffer ────────────────────────────────────
  const BUFFER_SIZE = 14;
  const frameBuffer = [];

  // ── Geometric helpers ────────────────────────────────────────────
  function dist(a, b) {
    return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + ((a.z || 0) - (b.z || 0)) ** 2);
  }

  function dist2(a, b) {
    return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
  }

  /** Angle at vertex B, formed by points A-B-C (in degrees) */
  function angleDeg(A, B, C) {
    const v1 = { x: A.x - B.x, y: A.y - B.y };
    const v2 = { x: C.x - B.x, y: C.y - B.y };
    const dot = v1.x * v2.x + v1.y * v2.y;
    const mag = Math.sqrt(v1.x ** 2 + v1.y ** 2) * Math.sqrt(v2.x ** 2 + v2.y ** 2);
    if (mag === 0) return 0;
    return Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI;
  }

  // ── Finger state helpers ─────────────────────────────────────────

  /**
   * Returns true if the finger is extended (tip above PIP in image y-axis).
   * threshold: tolerance for borderline cases.
   */
  function isFingerExtended(lm, tipIdx, pipIdx, threshold = 0.02) {
    return lm[tipIdx].y < (lm[pipIdx].y - threshold);
  }

  /** Thumb extension uses lateral x-axis comparison, adjusted for handedness */
  function isThumbExtended(lm, isRight) {
    const tipX = lm[LM.THUMB_TIP].x;
    const ipX  = lm[LM.THUMB_IP].x;
    const mcpX = lm[LM.THUMB_MCP].x;
    // For right hand: thumb tip goes LEFT of MCP when extended (mirrored video)
    // In raw MediaPipe coords (not mirrored), right hand thumb extends to the right
    return isRight
      ? tipX > mcpX + 0.04
      : tipX < mcpX - 0.04;
  }

  /** Normalized palm size (wrist → middle MCP) for scale-invariant comparisons */
  function palmSize(lm) {
    return dist(lm[LM.WRIST], lm[LM.MIDDLE_MCP]) || 0.01;
  }

  /** How curled is a finger? 0 = straight, 1 = fully curled */
  function fingerCurl(lm, mcpIdx, pipIdx, dipIdx, tipIdx) {
    const straightLen = dist(lm[mcpIdx], lm[tipIdx]);
    const bentLen = dist(lm[mcpIdx], lm[pipIdx]) + dist(lm[pipIdx], lm[dipIdx]) + dist(lm[dipIdx], lm[tipIdx]);
    if (bentLen === 0) return 0;
    return 1 - (straightLen / bentLen);
  }

  /** Return [T, I, M, R, P] booleans for each finger extended */
  function getFingerStates(lm, isRight) {
    return [
      isThumbExtended(lm, isRight),
      isFingerExtended(lm, LM.INDEX_TIP, LM.INDEX_PIP),
      isFingerExtended(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP),
      isFingerExtended(lm, LM.RING_TIP, LM.RING_PIP),
      isFingerExtended(lm, LM.PINKY_TIP, LM.PINKY_PIP)
    ];
  }

  // ── Letter classifiers ───────────────────────────────────────────

  function classifyFist(lm, isRight, ps) {
    // All four fingers folded — differentiate A, E, S, M, N, T, O
    const thumbTip  = lm[LM.THUMB_TIP];
    const indexMcp  = lm[LM.INDEX_MCP];
    const middleMcp = lm[LM.MIDDLE_MCP];
    const thumbIp   = lm[LM.THUMB_IP];

    // How far is thumb tip from index MCP (normalized)
    const thumbToIndex   = dist2(thumbTip, indexMcp) / ps;
    const thumbToMiddle  = dist2(thumbTip, middleMcp) / ps;
    const indexTipToWrist= dist2(lm[LM.INDEX_TIP], lm[LM.WRIST]) / ps;

    // Thumb between index and middle (T)
    const betweenX = (isRight)
      ? thumbTip.x > Math.min(indexMcp.x, middleMcp.x) && thumbTip.x < Math.max(indexMcp.x, middleMcp.x)
      : thumbTip.x < Math.max(indexMcp.x, middleMcp.x) && thumbTip.x > Math.min(indexMcp.x, middleMcp.x);

    if (betweenX && thumbToMiddle < 0.5) return { letter: 'T', confidence: 0.74 };

    // Thumb crosses over fingers (S)
    const thumbOverFingers = isRight
      ? thumbTip.x > indexMcp.x - 0.05
      : thumbTip.x < indexMcp.x + 0.05;

    if (thumbOverFingers && thumbToIndex < 0.35) return { letter: 'S', confidence: 0.76 };

    // Fingers very bent (E — all bent knuckle position)
    const indexCurl = fingerCurl(lm, LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP);
    if (indexCurl > 0.5 && thumbToIndex < 0.4) return { letter: 'E', confidence: 0.68 };

    // Default: fist with thumb to side (A)
    return { letter: 'A', confidence: 0.72 };
  }

  function classifyUVR(lm, ps) {
    // Index + Middle both extended, ring + pinky down
    const indexTip  = lm[LM.INDEX_TIP];
    const middleTip = lm[LM.MIDDLE_TIP];
    const spread = dist2(indexTip, middleTip) / ps;

    if (spread > 0.42) return { letter: 'V', confidence: 0.87 };  // Spread apart = V (peace sign)
    if (spread < 0.18) return { letter: 'R', confidence: 0.75 };  // Very close = R (crossed)
    return { letter: 'U', confidence: 0.82 };                     // Together = U
  }

  function classifyKH(lm, isRight, fingers, ps) {
    // Index and middle up — distinguish K (thumb out) vs H (sideways)
    const indexTip  = lm[LM.INDEX_TIP];
    const indexMcp  = lm[LM.INDEX_MCP];
    // Is index pointing mostly sideways (H) or mostly upward (K)?
    const dxIdx = Math.abs(indexTip.x - indexMcp.x);
    const dyIdx = Math.abs(indexTip.y - indexMcp.y);
    if (dxIdx > dyIdx * 1.2) return { letter: 'H', confidence: 0.76 };
    return { letter: 'K', confidence: 0.74 };
  }

  function classifyOpenPalm(lm, ps) {
    // All fingers up — HELLO or B (thumb in/out)
    const thumbTip = lm[LM.THUMB_TIP];
    const indexTip = lm[LM.INDEX_TIP];
    const thumbIndexDist = dist2(thumbTip, indexTip) / ps;
    if (thumbIndexDist < 0.3) return { letter: 'HELLO', confidence: 0.82 };
    return { letter: 'HELLO', confidence: 0.78 };
  }

  function classifyG(lm, isRight) {
    // Index pointing sideways, thumb points toward index
    const indexTip = lm[LM.INDEX_TIP];
    const indexMcp = lm[LM.INDEX_MCP];
    const dx = Math.abs(indexTip.x - indexMcp.x);
    const dy = Math.abs(indexTip.y - indexMcp.y);
    if (dx > dy * 0.8) return { letter: 'G', confidence: 0.73 };
    return { letter: 'D', confidence: 0.78 };
  }

  function classifyF(lm, ps) {
    // Index-thumb pinch (thumb tip close to index tip)
    const pinchDist = dist2(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / ps;
    if (pinchDist < 0.22) return { letter: 'F', confidence: 0.80 };
    return { letter: 'F', confidence: 0.65 };
  }

  function classifyCO(lm, ps) {
    // C or O shape — check curvature / finger tip distances
    const indexTip = lm[LM.INDEX_TIP];
    const thumbTip = lm[LM.THUMB_TIP];
    const tipDist  = dist2(indexTip, thumbTip) / ps;
    if (tipDist < 0.22) return { letter: 'O', confidence: 0.78 };
    return { letter: 'C', confidence: 0.75 };
  }

  // ── Main classify function ───────────────────────────────────────

  /**
   * @param {Array} landmarks - Array of 21 {x,y,z} objects from MediaPipe
   * @param {string} handedness - 'Left' or 'Right'
   * @returns {{ letter: string, confidence: number, fingers: boolean[], raw: string }}
   */
  function classify(landmarks, handedness) {
    if (!landmarks || landmarks.length < 21) return null;

    const lm       = landmarks;
    const isRight  = handedness === 'Right';
    const ps       = palmSize(lm);
    const fingers  = getFingerStates(lm, isRight);
    const [T, I, M, R, P] = fingers;
    const extCount = fingers.filter(Boolean).length;

    let result;

    // ── Special gestures (all up or key patterns) ──
    if (T && I && M && R && P) {
      result = classifyOpenPalm(lm, ps);            // Open palm → HELLO / SPACE
    }
    // ── Zero fingers extended (fist family) ──
    else if (!T && !I && !M && !R && !P) {
      result = classifyFist(lm, isRight, ps);       // A, E, S, T
    }
    // ── Single finger ──
    else if (!T && I && !M && !R && !P) {
      result = classifyG(lm, isRight);              // D or G
    }
    else if (!T && !I && !M && !R && P) {
      result = { letter: 'I', confidence: 0.91 };  // I (pinky only)
    }
    else if (T && !I && !M && !R && !P) {
      result = { letter: 'A', confidence: 0.78 };  // A (thumb up)
    }
    // ── Two fingers ──
    else if (T && I && !M && !R && !P) {
      result = { letter: 'L', confidence: 0.90 };  // L (index + thumb)
    }
    else if (T && !I && !M && !R && P) {
      result = { letter: 'Y', confidence: 0.92 };  // Y (thumb + pinky)
    }
    else if (!T && I && M && !R && !P) {
      result = classifyUVR(lm, ps);                // U, V, or R
    }
    else if (!T && !I && !M && !R && P) {
      result = { letter: 'I', confidence: 0.88 };
    }
    // ── Three fingers ──
    else if (!T && I && M && R && !P) {
      result = { letter: 'W', confidence: 0.87 };  // W
    }
    else if (T && I && M && !R && !P) {
      result = classifyKH(lm, isRight, fingers, ps); // K or H
    }
    else if (!T && I && !M && !R && P) {
      result = { letter: 'I', confidence: 0.72 };  // ILY / I
    }
    // ── Four fingers (B family) ──
    else if (!T && I && M && R && P) {
      result = { letter: 'B', confidence: 0.88 };  // B
    }
    else if (T && I && M && R && !P) {
      result = { letter: 'W', confidence: 0.70 };
    }
    // ── Curved / pinch patterns ──
    else if (T && !I && M && R && P) {
      result = classifyCO(lm, ps);                 // C or O-ish
    }
    else if (!T && !I && M && R && P) {
      result = classifyF(lm, ps);                  // F (index pinched, others up)
    }
    else if (T && I && !M && R && P) {
      result = { letter: 'X', confidence: 0.68 };  // X (hooked index)
    }
    else {
      // Catch-all: use finger count heuristic
      const letterByCount = ['O', 'A', 'D', 'V', 'W', 'HELLO'];
      result = { letter: letterByCount[Math.min(extCount, 5)], confidence: 0.45 };
    }

    // ── Additional overrides based on geometry ──
    // C shape: all fingers partially curled, spread
    const indexCurl  = fingerCurl(lm, LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP);
    const middleCurl = fingerCurl(lm, LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_DIP, LM.MIDDLE_TIP);
    if (indexCurl > 0.3 && indexCurl < 0.65 && middleCurl > 0.3 && middleCurl < 0.65 && extCount <= 2) {
      const thumbDist = dist2(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / ps;
      if (thumbDist > 0.25 && thumbDist < 0.7 && !result.letter.match(/^[ABDEIKLMNSTUVY]/)) {
        result = { letter: 'C', confidence: 0.72 };
      }
    }

    // ── Temporal smoothing ──
    return smooth(result, fingers);
  }

  function smooth(result, fingers) {
    frameBuffer.push(result.letter);
    if (frameBuffer.length > BUFFER_SIZE) frameBuffer.shift();

    // Count occurrences in buffer
    const counts = {};
    for (const l of frameBuffer) counts[l] = (counts[l] || 0) + 1;

    let best = result.letter, bestCount = 0;
    for (const [ltr, cnt] of Object.entries(counts)) {
      if (cnt > bestCount) { bestCount = cnt; best = ltr; }
    }

    const stability = bestCount / BUFFER_SIZE;
    const smoothedConf = Math.min(result.confidence * (0.5 + stability * 0.8), 0.99);

    return {
      letter:     best,
      confidence: parseFloat(smoothedConf.toFixed(2)),
      stability:  parseFloat(stability.toFixed(2)),
      fingers:    fingers,
      raw:        result.letter
    };
  }

  /** Reset the smoothing buffer (call when hand disappears) */
  function reset() {
    frameBuffer.length = 0;
  }

  // ── Public API ──────────────────────────────────────────────────
  return {
    classify,
    getFingerStates,
    reset,
    LANDMARK_INDICES: LM
  };

})();
