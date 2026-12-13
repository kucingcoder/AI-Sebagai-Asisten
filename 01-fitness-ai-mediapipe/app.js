const canvas = document.getElementById('poseCanvas');
const ctx = canvas.getContext('2d');
const video = document.getElementById('webcam');
const btnReset = document.getElementById('btnReset');
const statusBadge = document.getElementById('statusBadge');
const angleValue = document.getElementById('angleValue');
const repValue = document.getElementById('repValue');
const feedbackBox = document.getElementById('feedbackBox');
const soundToggle = document.getElementById('soundToggle');

const VIS_THRESHOLD = 0.7;

let reps = 0;
let stage = null; // null -> 'up' -> 'down' -> 'up' (1 rep)
let smoothedAngle = null;
let lastRepTime = 0;
let poseLandmarker = null;
let audioCtx = null;

function speakRep(count) {
  if (!soundToggle.checked) return;

  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
  } catch (_) {}

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(count));
    utter.lang = 'id-ID';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }
}

function calcAngle(a, b, c) {
  const rad = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let deg = Math.abs((rad * 180) / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return Math.round(deg);
}

function evaluatePosture(angle) {
  if (angle < 65) return { state: 'danger', text: 'Terlalu Rendah! Jaga bahu agar tidak cedera.' };
  if (angle <= 100) return { state: 'ok', text: 'Push Up Ideal — Sudut siku pas & tubuh tetap lurus.' };
  return { state: 'warn', text: 'Turunkan Dada Lagi — Tekuk siku mendekati 90°.' };
}

function updateUI(rawAngle) {
  smoothedAngle = smoothedAngle === null ? rawAngle : smoothedAngle * 0.6 + rawAngle * 0.4;
  const angle = Math.round(smoothedAngle);
  angleValue.textContent = `${angle}°`;

  const now = performance.now();
  const canCount = now - lastRepTime > 700;

  if (angle >= 145) {
    if (stage === 'down' && canCount) {
      reps += 1;
      lastRepTime = now;
      speakRep(reps);
    }
    stage = 'up';
  } else if (angle <= 95 && stage === 'up') {
    stage = 'down';
  }
  repValue.textContent = reps;

  const res = evaluatePosture(angle);
  feedbackBox.className = `feedback ${res.state}`;
  feedbackBox.textContent = res.text;
}

function isLandmarkVisible(p) {
  return (
    p &&
    (p.visibility ?? 0) >= VIS_THRESHOLD &&
    (p.presence ?? 1) >= VIS_THRESHOLD &&
    p.x >= 0.03 &&
    p.x <= 0.97 &&
    p.y >= 0.03 &&
    p.y <= 0.97
  );
}

function validateWebcamPose(lm) {
  const leftIdx = [11, 13, 15, 23, 25, 27];
  const rightIdx = [12, 14, 16, 24, 26, 28];
  const sumVis = (ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0);
  const side = sumVis(rightIdx) >= sumVis(leftIdx) ? rightIdx : leftIdx;
  const [shI, elI, wrI, hipI, knI, anI] = side;

  if (![0, shI, elI, wrI, hipI, knI, anI].every((i) => isLandmarkVisible(lm[i]))) {
    return {
      valid: false,
      reason: 'Bagian tubuh tidak terlihat lengkap atau tertutup — pastikan seluruh badan masuk kamera.'
    };
  }

  const pt = (idx) => ({ x: lm[idx].x * canvas.width, y: lm[idx].y * canvas.height });
  const shoulder = pt(shI);
  const elbow = pt(elI);
  const wrist = pt(wrI);
  const hip = pt(hipI);
  const ankle = pt(anI);

  const hipAngle = calcAngle(shoulder, hip, ankle);
  const bodyTiltDeg = (Math.atan2(Math.abs(shoulder.y - ankle.y), Math.abs(shoulder.x - ankle.x)) * 180) / Math.PI;
  const horizontalSpan = Math.abs(lm[shI].x - lm[anI].x);
  if (hipAngle < 145 || bodyTiltDeg > 40 || wrist.y <= shoulder.y || horizontalSpan < 0.25) {
    return {
      valid: false,
      reason: 'Posisi bukan push-up valid — terlihat seluruh badan dari samping (plank horizontal) dengan tangan di bawah bahu.'
    };
  }
  return { valid: true, angle: calcAngle(shoulder, elbow, wrist) };
}

function detectLoop() {
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  if (poseLandmarker && video.readyState >= 2) {
    const result = poseLandmarker.detectForVideo(video, performance.now());
    if (result.landmarks && result.landmarks[0]) {
      const lm = result.landmarks[0];
      const check = validateWebcamPose(lm);

      ctx.fillStyle = check.valid ? '#22c55e' : '#ef4444';
      for (const p of lm) {
        if ((p.visibility ?? 1) < 0.5) continue;
        ctx.beginPath();
        ctx.arc(p.x * canvas.width, p.y * canvas.height, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      if (check.valid) {
        statusBadge.textContent = 'Webcam Aktif • Postur Valid';
        updateUI(check.angle);
      } else {
        statusBadge.textContent = 'Webcam Aktif • Pose Tidak Valid';
        angleValue.textContent = '--°';
        feedbackBox.className = 'feedback danger';
        feedbackBox.textContent = check.reason;
      }
    } else {
      statusBadge.textContent = 'Webcam Aktif • Tubuh Tidak Terdeteksi';
      angleValue.textContent = '--°';
      feedbackBox.className = 'feedback warn';
      feedbackBox.textContent = 'Tidak ada tubuh terdeteksi di kamera.';
    }
  }
  requestAnimationFrame(detectLoop);
}

async function startWebcam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = stream;
    await video.play();

    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
    const fileset = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    );
    poseLandmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        delegate: 'GPU'
      },
      runningMode: 'VIDEO',
      numPoses: 1
    });

    statusBadge.textContent = 'Webcam Aktif • Siap Deteksi';
    detectLoop();
  } catch (err) {
    statusBadge.textContent = 'Webcam / MediaPipe Gagal';
    feedbackBox.className = 'feedback danger';
    feedbackBox.textContent = `Gagal mengakses webcam atau memuat MediaPipe (${err.message}). Pastikan izin kamera aktif & dijalankan via localhost/HTTPS.`;
  }
}

function resetCounter() {
  reps = 0;
  stage = null;
  smoothedAngle = null;
  lastRepTime = 0;
  repValue.textContent = '0';
  angleValue.textContent = '--°';
}

btnReset.addEventListener('click', resetCounter);

startWebcam();
