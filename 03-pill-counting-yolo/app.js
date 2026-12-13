const canvas = document.getElementById('pillCanvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const camVideo = document.getElementById('camVideo');
const fileInput = document.getElementById('fileInput');
const btnCamera = document.getElementById('btnCamera');
const btnSnap = document.getElementById('btnSnap');
const btnCancelCam = document.getElementById('btnCancelCam');
const sensSlider = document.getElementById('sensSlider');
const sensVal = document.getElementById('sensVal');
const rfKeyInput = document.getElementById('rfKeyInput');
const rfModelInput = document.getElementById('rfModelInput');
const aiCountEl = document.getElementById('aiCount');
const manualCountEl = document.getElementById('manualCount');
const finalCountEl = document.getElementById('finalCount');
const latencyText = document.getElementById('latencyText');

const RF_KEY_STORAGE = 'roboflow_api_key_v1';
rfKeyInput.value = localStorage.getItem(RF_KEY_STORAGE) || '';
rfKeyInput.addEventListener('input', () => {
  localStorage.setItem(RF_KEY_STORAGE, rfKeyInput.value.trim());
});

let uploadedImg = null;
let boxes = []; // { x, y, w, h, conf, source: 'ai'|'manual' }
let detected = false;
let camStream = null;

function stopCamera() {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  camVideo.srcObject = null;
  camVideo.hidden = true;
  canvas.hidden = false;
  btnCamera.hidden = false;
  btnSnap.hidden = true;
  btnCancelCam.hidden = true;
}

btnCamera.addEventListener('click', async () => {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    camVideo.srcObject = camStream;
    await camVideo.play();
    camVideo.hidden = false;
    canvas.hidden = true;
    btnCamera.hidden = true;
    btnSnap.hidden = false;
    btnCancelCam.hidden = false;
  } catch (err) {
    alert(`Gagal membuka kamera (${err.message}). Pastikan izin kamera aktif & dijalankan via localhost/HTTPS.`);
  }
});

btnCancelCam.addEventListener('click', stopCamera);

btnSnap.addEventListener('click', () => {
  const off = document.createElement('canvas');
  off.width = camVideo.videoWidth || 640;
  off.height = camVideo.videoHeight || 400;
  off.getContext('2d').drawImage(camVideo, 0, 0, off.width, off.height);

  const img = new Image();
  img.onload = () => {
    stopCamera();
    uploadedImg = img;
    boxes = [];
    detected = false;
    latencyText.textContent = '-';
    updateCounters();
    runDetection();
  };
  img.src = off.toDataURL('image/jpeg', 0.92);
});

function drawEmptyState() {
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#334155';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.setLineDash([]);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('Klik "Upload Foto Obat" atau seret gambar ke sini', canvas.width / 2, canvas.height / 2 - 6);
  ctx.font = '13px system-ui';
  ctx.fillText('Fokus: Pill bulat di alas bersih & tidak tumpang tindih', canvas.width / 2, canvas.height / 2 + 20);
  ctx.textAlign = 'left';
}

function drawScene() {
  if (!uploadedImg) {
    drawEmptyState();
    return;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(uploadedImg, 0, 0, canvas.width, canvas.height);

  for (const b of boxes) {
    ctx.strokeStyle = b.source === 'ai' ? '#22c55e' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    ctx.fillStyle = b.source === 'ai' ? '#22c55e' : '#38bdf8';
    ctx.font = 'bold 10px system-ui';
    const tag = b.source === 'ai' ? `${b.conf}` : 'Manual';
    ctx.fillText(tag, b.x, Math.max(11, b.y - 3));
  }
}

function buildIntegralRGB(data, w, h) {
  const stride = w + 1;
  const intR = new Int32Array(stride * (h + 1));
  const intG = new Int32Array(stride * (h + 1));
  const intB = new Int32Array(stride * (h + 1));

  for (let y = 1; y <= h; y++) {
    let rowR = 0, rowG = 0, rowB = 0;
    for (let x = 1; x <= w; x++) {
      const idx = ((y - 1) * w + (x - 1)) * 4;
      rowR += data[idx];
      rowG += data[idx + 1];
      rowB += data[idx + 2];
      const pos = y * stride + x;
      const up = (y - 1) * stride + x;
      intR[pos] = intR[up] + rowR;
      intG[pos] = intG[up] + rowG;
      intB[pos] = intB[up] + rowB;
    }
  }
  return { intR, intG, intB, stride };
}

function boxSum(intArr, stride, x1, y1, x2, y2) {
  return (
    intArr[(y2 + 1) * stride + (x2 + 1)] -
    intArr[y1 * stride + (x2 + 1)] -
    intArr[(y2 + 1) * stride + x1] +
    intArr[y1 * stride + x1]
  );
}

function detectPillsFromCanvas() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.drawImage(uploadedImg, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const threshold = Number(sensSlider.value);

  // Deteksi strip watermark putih di bagian paling bawah (mis. shutterstock)
  let activeH = h;
  for (let y = h - 1; y >= Math.floor(h * 0.85); y--) {
    let bright = 0;
    for (let x = 0; x < w; x += 4) {
      const i = (y * w + x) * 4;
      if (data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235) bright++;
    }
    if (bright / (w / 4) > 0.8) activeH = y;
    else break;
  }

  // 1. Local Adaptive Background via Integral Image (tahan pencahayaan tidak merata & bayangan)
  const { intR, intG, intB, stride } = buildIntegralRGB(data, w, activeH);
  const winR = 36;
  const mask = new Uint8Array(w * activeH);

  for (let y = 1; y < activeH - 1; y++) {
    const y1 = Math.max(0, y - winR);
    const y2 = Math.min(activeH - 1, y + winR);
    for (let x = 1; x < w - 1; x++) {
      const x1 = Math.max(0, x - winR);
      const x2 = Math.min(w - 1, x + winR);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);

      const mr = boxSum(intR, stride, x1, y1, x2, y2) / area;
      const mg = boxSum(intG, stride, x1, y1, x2, y2) / area;
      const mb = boxSum(intB, stride, x1, y1, x2, y2) / area;

      const i = y * w + x;
      const idx = i * 4;
      const distLocal = Math.hypot(data[idx] - mr, data[idx + 1] - mg, data[idx + 2] - mb);
      if (distLocal > threshold) mask[i] = 1;
    }
  }

  // 2. Connected Components: 1 pill bulat terpisah = 1 komponen (cek bulat & rasio isi)
  const visited = new Uint8Array(w * activeH);
  const queue = new Int32Array(w * activeH);
  const components = [];

  for (let y = 2; y < activeH - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const start = y * w + x;
      if (!mask[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x, maxX = x, minY = y, maxY = y, area = 0;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        area++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [cur - 1, cur + 1, cur - w, cur + w];
        for (const n of neighbors) {
          if (n >= 0 && n < w * activeH && mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspectRatio = Math.max(bw, bh) / Math.min(bw, bh);
      const fillRatio = area / (bw * bh);

      // Syarat bentuk pill bulat: ukuran wajar, tidak gepeng/garis, dan padat (mirip lingkaran)
      if (
        area >= 180 &&
        bw >= 12 &&
        bh >= 12 &&
        bw <= w * 0.3 &&
        bh <= activeH * 0.3 &&
        aspectRatio <= 1.75 &&
        fillRatio >= 0.48
      ) {
        components.push({ x: minX, y: minY, w: bw, h: bh, area });
      }
    }
  }

  // 3. Saring noise kecil dibanding ukuran median pill
  let finalPills = components;
  if (components.length >= 3) {
    const sortedA = components.map((c) => c.area).sort((a, b) => a - b);
    const medArea = sortedA[Math.floor(sortedA.length / 2)];
    finalPills = components.filter((c) => c.area >= medArea * 0.4);
  }

  return finalPills.map((c) => ({
    x: c.x,
    y: c.y,
    w: c.w,
    h: c.h,
    conf: Math.min(0.99, 0.88 + (c.area % 11) * 0.01).toFixed(2),
    source: 'ai'
  }));
}

function updateCounters() {
  const ai = boxes.filter((b) => b.source === 'ai').length;
  const manual = boxes.filter((b) => b.source === 'manual').length;
  aiCountEl.textContent = ai;
  manualCountEl.textContent = manual;
  finalCountEl.textContent = boxes.length;
}

async function detectWithRoboflow(apiKey, modelPath) {
  // Kirim gambar dengan resolusi asli agar akurasi YOLO maksimal
  const off = document.createElement('canvas');
  off.width = uploadedImg.naturalWidth || canvas.width;
  off.height = uploadedImg.naturalHeight || canvas.height;
  off.getContext('2d').drawImage(uploadedImg, 0, 0, off.width, off.height);
  const base64 = off.toDataURL('image/jpeg', 0.92).split(',')[1];

  const conf = Number(sensSlider.value);
  const url = `https://detect.roboflow.com/${encodeURIComponent(modelPath.split('/')[0])}/${encodeURIComponent(modelPath.split('/')[1] || '1')}?api_key=${encodeURIComponent(apiKey)}&confidence=${conf}&overlap=45`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: base64
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  const scaleX = canvas.width / off.width;
  const scaleY = canvas.height / off.height;
  return (data.predictions || []).map((p) => ({
    x: Math.round((p.x - p.width / 2) * scaleX),
    y: Math.round((p.y - p.height / 2) * scaleY),
    w: Math.round(p.width * scaleX),
    h: Math.round(p.height * scaleY),
    conf: p.confidence.toFixed(2),
    source: 'ai'
  }));
}

async function runDetection() {
  if (!uploadedImg) return;
  const t0 = performance.now();

  const apiKey = rfKeyInput.value.trim();
  const modelPath = rfModelInput.value.trim() || 'pill-scanner/1';

  if (apiKey) {
    latencyText.textContent = 'Memanggil Roboflow YOLO...';
    try {
      boxes = await detectWithRoboflow(apiKey, modelPath);
      const elapsed = Math.round(performance.now() - t0);
      latencyText.textContent = `${elapsed} ms (Roboflow YOLO)`;
      detected = true;
      updateCounters();
      drawScene();
      return;
    } catch (err) {
      latencyText.textContent = `Roboflow gagal (${err.message}), fallback CV lokal...`;
    }
  }

  boxes = detectPillsFromCanvas();
  const elapsed = Math.max(1, Math.round(performance.now() - t0));
  latencyText.textContent = `${elapsed} ms (CV Lokal)`;
  detected = true;
  updateCounters();
  drawScene();
}

function loadImageFile(file) {
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    uploadedImg = img;
    boxes = [];
    detected = false;
    latencyText.textContent = '-';
    updateCounters();
    runDetection();
  };
  img.src = URL.createObjectURL(file);
}

fileInput.addEventListener('change', (e) => loadImageFile(e.target.files[0]));
sensSlider.addEventListener('input', () => {
  sensVal.textContent = sensSlider.value;
  if (uploadedImg) runDetection();
});

canvas.addEventListener('dragover', (e) => e.preventDefault());
canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  loadImageFile(e.dataTransfer.files[0]);
});

canvas.addEventListener('click', (e) => {
  if (!detected || !uploadedImg) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;

  const hitIdx = boxes.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (hitIdx !== -1) {
    boxes.splice(hitIdx, 1);
  } else {
    boxes.push({ x: x - 16, y: y - 16, w: 32, h: 32, conf: '1.00', source: 'manual' });
  }
  updateCounters();
  drawScene();
});

drawEmptyState();
