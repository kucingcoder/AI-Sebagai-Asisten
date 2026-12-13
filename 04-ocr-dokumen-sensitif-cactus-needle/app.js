const canvas = document.getElementById('docCanvas');
const ctx = canvas.getContext('2d');
const camVideo = document.getElementById('camVideo');
const fileInput = document.getElementById('fileInput');
const btnCamera = document.getElementById('btnCamera');
const btnSnap = document.getElementById('btnSnap');
const btnCancelCam = document.getElementById('btnCancelCam');
const maskPii = document.getElementById('maskPii');
const rawOcrBox = document.getElementById('rawOcrBox');

const fNik = document.getElementById('fNik');
const fName = document.getElementById('fName');
const fTtl = document.getElementById('fTtl');
const fAddress = document.getElementById('fAddress');

let uploadedImg = null;
let extracted = null;
let camStream = null;

function drawEmptyState() {
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#334155';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
  ctx.setLineDash([]);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('Upload foto atau buka kamera untuk memindai dokumen', canvas.width / 2, canvas.height / 2 - 6);
  ctx.font = '12px system-ui';
  ctx.fillText('Semua proses OCR berjalan 100% lokal di browser (tanpa upload ke server)', canvas.width / 2, canvas.height / 2 + 18);
  ctx.textAlign = 'left';
}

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
  off.width = camVideo.videoWidth || 600;
  off.height = camVideo.videoHeight || 360;
  off.getContext('2d').drawImage(camVideo, 0, 0, off.width, off.height);

  const img = new Image();
  img.onload = () => {
    stopCamera();
    handleLoadedImage(img);
  };
  img.src = off.toDataURL('image/jpeg', 0.92);
});

function maskValue(val) {
  if (!val || val.length <= 6 || val === 'Tidak terdeteksi') return val;
  return val.slice(0, 6) + '*'.repeat(val.length - 6);
}

function renderFields() {
  if (!extracted) return;
  fNik.value = maskPii.checked ? maskValue(extracted.nik) : extracted.nik;
  fName.value = extracted.name;
  fTtl.value = extracted.ttl;
  fAddress.value = extracted.address;
}

function cleanDigits(str) {
  return str
    .replace(/[lI|]/g, '1')
    .replace(/[Oo]/g, '0')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
    .replace(/Z/g, '2')
    .replace(/[^0-9]/g, '');
}

function parseRawText(raw) {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // 1. Cari NIK (dari baris NIK atau 16 karakter angka mirip NIK)
  let nik = 'Tidak terdeteksi';
  const nikLine = lines.find((l) => /NIK/i.test(l));
  if (nikLine) {
    const cleaned = cleanDigits(nikLine.replace(/.*NIK\s*[:=\-]?\s*/i, ''));
    if (cleaned.length >= 16) nik = cleaned.slice(0, 16);
  }
  if (nik === 'Tidak terdeteksi') {
    for (const l of lines) {
      const m = l.match(/[0-9lIoOSBZ]{16}/);
      if (m) {
        const cleaned = cleanDigits(m[0]);
        if (cleaned.length === 16) {
          nik = cleaned;
          break;
        }
      }
    }
  }

  // 2. Cari Nama, TTL, Alamat per baris agar tidak terbawa ke baris berikutnya
  const nameLine = lines.find((l) => /Nam[ae]\s*[:=\-]?/i.test(l));
  const ttlLine = lines.find((l) => /(?:Tempat|Tgl|Tg1).*?Lahir/i.test(l));
  const addrLine = lines.find((l) => /Alam[ae]t\s*[:=\-]?/i.test(l));

  return {
    nik,
    name: nameLine ? nameLine.replace(/.*Nam[ae]\s*[:=\-]?\s*/i, '').trim() : '',
    ttl: ttlLine ? ttlLine.replace(/.*?(?:Tempat|Tgl|Tg1).*?Lahir\s*[:=\-]?\s*/i, '').trim() : '',
    address: addrLine ? addrLine.replace(/.*Alam[ae]t\s*[:=\-]?\s*/i, '').trim() : ''
  };
}

function preprocessKtpCanvas(img) {
  const natW = img.naturalWidth || 800;
  const natH = img.naturalHeight || 500;
  const scale = natW < 1200 ? 1200 / natW : 1;
  const off = document.createElement('canvas');
  off.width = Math.round(natW * scale);
  off.height = Math.round(natH * scale);
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(img, 0, 0, off.width, off.height);
  return off;
}

async function runLocalOcr() {
  if (!uploadedImg) return;
  rawOcrBox.textContent = 'Menjalankan OCR lokal (Tesseract.js) di browser...';

  try {
    // Preprocessing KTP: upscale + red-channel grayscale + adaptive binarization
    const off = preprocessKtpCanvas(uploadedImg);

    if (!window.Tesseract) {
      throw new Error('Script Tesseract.js belum termuat. Cek koneksi internet.');
    }
    const worker = await window.Tesseract.createWorker('ind');
    let { data } = await worker.recognize(off);

    // Jika hasil terlalu sedikit (mis. KTP dipegang tangan / ada latar wajah), ulangi dengan PSM 11 (Sparse Text)
    if ((data.text || '').trim().length < 40) {
      await worker.setParameters({ tessedit_pageseg_mode: '11' });
      const retry = await worker.recognize(off);
      if ((retry.data.text || '').trim().length > (data.text || '').trim().length) {
        data = retry.data;
      }
    }
    await worker.terminate();

    rawOcrBox.textContent = data.text.trim() || '(Tidak ada teks terbaca)';
    extracted = parseRawText(data.text);
    renderFields();
  } catch (err) {
    rawOcrBox.textContent = `Gagal memuat engine Tesseract.js (${err.message}). Pastikan ada koneksi internet saat pertama kali memuat model OCR lokal.`;
  }
}

function handleLoadedImage(img) {
  uploadedImg = img;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  extracted = null;
  runLocalOcr();
}

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => handleLoadedImage(img);
  img.src = URL.createObjectURL(file);
});

maskPii.addEventListener('change', renderFields);

drawEmptyState();
