# AI Sebagai Asisten — 4 Mini Projek Demo Mengajar

Kumpulan 4 mini projek website statis (HTML/CSS/JS) sebagai contoh implementasi materi **AI Sebagai Asisten.pptx**.

## Daftar Mini Projek

### 1. [Fitness AI Asisten (MediaPipe)](./01-fitness-ai-mediapipe/index.html)
- **Konsep:** *Augmentasi Manusia*, *Right-Sized AI* (Edge CV), & *Human-in-the-Loop*.
- **Fitur:**
  - Deteksi pose **Push Up** real-time melalui webcam menggunakan MediaPipe Pose (`@mediapipe/tasks-vision`).
  - Validasi postur tubuh lengkap (seluruh badan terlihat, posisi plank horizontal, tangan di bawah bahu).
  - Hitungan repetisi valid (`1x turun + 1x naik`) lengkap dengan **Suara Hitungan** (Web Speech API + Audio bip).

### 2. [Rekomendasi Bundling Menu (MCP + AI Gratis)](./02-menu-recommendation-mcp-gemini/index.html)
- **Konsep:** *Peka Konteks & Realitas* (MCP mengambil fakta menu, bukan mengarang) & *Human-in-the-Loop*.
- **Fitur:**
  - Input **Budget Maksimal Total** dan **cerita agenda bebas** (jumlah orang, pantangan, suasana, kebutuhan makanan/minuman).
  - Simulasi MCP Tool (`get_restaurant_menu`) membaca data menu dari `localStorage` (lengkap dengan fitur **CRUD Daftar Menu** & 10 menu default otomatis).
  - Penalaran & penyusunan **Paket Bundling** otomatis menggunakan **Pollinations AI** (gratis tanpa API key), dengan fallback penyaringan lokal saat offline.

### 3. [Pill Medicine Counting (YOLO / CV)](./03-pill-counting-yolo/index.html)
- **Konsep:** *Augmentasi Manusia* (mencegah *human error* di apotek) & *Human-in-the-Loop*.
- **Fitur:**
  - **Upload Foto Obat** atau **Buka Kamera** langsung untuk menghitung pill bulat.
  - Mendukung inferensi YOLO asli via **Roboflow Hosted API** (`pill-scanner/1`, dengan API key gratis yang disimpan di `localStorage`) serta fallback CV lokal (*Local Adaptive Background* + *Connected Components*).
  - Koreksi manual langsung di gambar (klik kotak untuk hapus, klik obat untuk tambah).

### 4. [OCR KTP Sensitif (OCR + Cactus Needle)](./04-ocr-dokumen-sensitif-cactus-needle/index.html)
- **Konsep:** *Privacy by Design* (pemrosesan data pribadi lokal di perangkat) & *Human-in-the-Loop*.
- **Fitur:**
  - **Upload Foto Dokumen** atau **Buka Kamera** untuk memindai **KTP**.
  - Ekstraksi teks berjalan **100% lokal di browser** menggunakan `Tesseract.js` (`ind`) tanpa mengirim foto/data ke server.
  - Parsing otomatis field KTP (**NIK**, **Nama**, **Tempat / Tgl Lahir**, **Alamat**) yang dapat diedit pengguna, lengkap dengan toggle **Sensor PII**.

---

## Cara Menjalankan Saat Mengajar

Karena projek **No. 1, 3, dan 4** menggunakan akses **kamera/webcam** serta *worker* browser, jalankan melalui server lokal (bukan `file://`):

```bash
python3 -m http.server 8000
```

Lalu buka di browser:
- `http://localhost:8000/01-fitness-ai-mediapipe/`
- `http://localhost:8000/02-menu-recommendation-mcp-gemini/`
- `http://localhost:8000/03-pill-counting-yolo/`
- `http://localhost:8000/04-ocr-dokumen-sensitif-cactus-needle/`
