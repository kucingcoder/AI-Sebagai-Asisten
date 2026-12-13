const STORAGE_KEY = 'mcp_restaurant_menu_v2';

const DEFAULT_MENU = [
  { id: 'M1', category: 'makanan', name: 'Nasi Ayam Teriyaki Bowl', price: 42000, prepMinutes: 10, tags: ['rapat', 'cepat'], note: 'Tidak pedas, praktis dalam mangkuk, rapi saat rapat.' },
  { id: 'M2', category: 'makanan', name: 'Croissant & Sandwich Box', price: 32000, prepMinutes: 6, tags: ['rapat', 'cepat'], note: 'Ringan, tidak berantakan, cocok untuk diskusi.' },
  { id: 'M3', category: 'makanan', name: 'Platter Gorengan & Kentang', price: 55000, prepMinutes: 12, tags: ['nongkrong'], note: 'Porsi sharing (untuk 3-4 orang), suasana santai.' },
  { id: 'M4', category: 'makanan', name: 'Pizza Margherita Medium', price: 88000, prepMinutes: 18, tags: ['nongkrong'], note: 'Porsi sharing (untuk 3-4 orang), tidak pedas.' },
  { id: 'M5', category: 'makanan', name: 'Salmon Donburi Premium', price: 115000, prepMinutes: 15, tags: ['rapat'], note: 'Tidak pedas, pilihan formal untuk jamuan klien.' },
  { id: 'M6', category: 'makanan', name: 'Mie Ayam Jamur Kilat', price: 28000, prepMinutes: 8, tags: ['cepat', 'nongkrong'], note: 'Hemat, tidak pedas (sambal terpisah), cepat saji.' },
  { id: 'D1', category: 'minuman', name: 'Iced Lemon Tea', price: 15000, prepMinutes: 3, tags: ['rapat', 'nongkrong', 'cepat'], note: 'Segar dan cepat disajikan.' },
  { id: 'D2', category: 'minuman', name: 'Hot / Iced Americano', price: 22000, prepMinutes: 4, tags: ['rapat', 'cepat'], note: 'Cocok menemani rapat atau kerja.' },
  { id: 'D3', category: 'minuman', name: 'Iced Matcha Latte', price: 28000, prepMinutes: 5, tags: ['nongkrong', 'rapat'], note: 'Manis lembut, favorit untuk santai maupun diskusi.' },
  { id: 'D4', category: 'minuman', name: 'Air Mineral Botol', price: 8000, prepMinutes: 1, tags: ['rapat', 'nongkrong', 'cepat'], note: 'Wajib ada untuk rapat besar.' }
];

const budgetInput = document.getElementById('budgetInput');
const budgetLabel = document.getElementById('budgetLabel');
const agendaInput = document.getElementById('agendaInput');
const btnRun = document.getElementById('btnRun');
const mcpLog = document.getElementById('mcpLog');
const reasoningBox = document.getElementById('reasoningBox');
const menuResults = document.getElementById('menuResults');
const chosenBanner = document.getElementById('chosenBanner');

const menuForm = document.getElementById('menuForm');
const editId = document.getElementById('editId');
const mName = document.getElementById('mName');
const mCategory = document.getElementById('mCategory');
const mPrice = document.getElementById('mPrice');
const mPrep = document.getElementById('mPrep');
const mTag = document.getElementById('mTag');
const mNote = document.getElementById('mNote');
const btnSaveMenu = document.getElementById('btnSaveMenu');
const btnCancelEdit = document.getElementById('btnCancelEdit');
const btnResetMenu = document.getElementById('btnResetMenu');
const crudList = document.getElementById('crudList');

const rupiah = (n) => `Rp ${Number(n).toLocaleString('id-ID')}`;

budgetInput.addEventListener('input', () => {
  budgetLabel.textContent = rupiah(budgetInput.value);
});

function loadMenus() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_MENU));
      return [...DEFAULT_MENU];
    }
    return JSON.parse(raw);
  } catch {
    return [...DEFAULT_MENU];
  }
}

function saveMenus(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  renderCrudList();
}

function renderCrudList() {
  const menus = loadMenus();
  crudList.innerHTML = '';
  for (const item of menus) {
    const card = document.createElement('div');
    card.className = 'crud-card';
    card.innerHTML = `
      <div>
        <strong>${item.name}</strong> <span class="menu-meta">(${item.category})</span>
        <div class="menu-meta">${rupiah(item.price)} • ${item.prepMinutes} mnt • [${item.tags.join(', ')}]</div>
        <div class="menu-meta">${item.note}</div>
      </div>
      <div class="crud-actions">
        <button class="btn-sm edit">Edit</button>
        <button class="btn-sm del">Hapus</button>
      </div>
    `;
    card.querySelector('.edit').addEventListener('click', () => {
      editId.value = item.id;
      mName.value = item.name;
      mCategory.value = item.category || 'makanan';
      mPrice.value = item.price;
      mPrep.value = item.prepMinutes;
      mTag.value = item.tags.join(',');
      mNote.value = item.note;
      btnSaveMenu.textContent = 'Simpan Perubahan';
      btnCancelEdit.hidden = false;
    });
    card.querySelector('.del').addEventListener('click', () => {
      saveMenus(loadMenus().filter((m) => m.id !== item.id));
    });
    crudList.appendChild(card);
  }
}

menuForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const menus = loadMenus();
  const entry = {
    id: editId.value || `M${Date.now().toString().slice(-4)}`,
    category: mCategory.value,
    name: mName.value.trim(),
    price: Number(mPrice.value),
    prepMinutes: Number(mPrep.value),
    tags: mTag.value.split(','),
    note: mNote.value.trim()
  };

  if (editId.value) {
    const idx = menus.findIndex((m) => m.id === editId.value);
    if (idx !== -1) menus[idx] = entry;
  } else {
    menus.push(entry);
  }

  saveMenus(menus);
  resetCrudForm();
});

function resetCrudForm() {
  editId.value = '';
  menuForm.reset();
  btnSaveMenu.textContent = 'Tambah Menu';
  btnCancelEdit.hidden = true;
}

btnCancelEdit.addEventListener('click', resetCrudForm);
btnResetMenu.addEventListener('click', () => {
  saveMenus([...DEFAULT_MENU]);
  resetCrudForm();
});

// Simulasi MCP Server Tool: membaca menu aktual dari localStorage
function callMcpGetMenu(totalBudget) {
  const allMenus = loadMenus();
  const available = allMenus.filter((m) => m.price <= totalBudget);
  return {
    tool: 'get_restaurant_menu',
    source: 'localStorage',
    arguments: { max_budget: totalBudget },
    result: available
  };
}

// AI Asli Gratis tanpa API Key (Pollinations Text API)
async function callFreeAI(totalBudget, agenda, mcpResult) {
  const prompt = `Kamu adalah asisten restoran yang membuat PAKET BUNDLING.
Kebutuhan pengguna:
- Budget maksimal total: ${rupiah(totalBudget)}
- Cerita agenda & kebutuhan: "${agenda}"

Daftar menu aktual dari MCP Tool (JANGAN mengarang menu di luar daftar ini):
${JSON.stringify(mcpResult)}

Tugas:
1. Tangkap dari cerita pengguna: berapa jumlah orang (default 1 jika tidak disebut), dan apakah mereka butuh makanan saja, minuman saja, atau bundling makanan + minuman.
2. Susun 1 paket bundling yang PAS sesuai jumlah orang & kebutuhan tersebut dengan total biaya <= ${totalBudget}.
3. Jelaskan alasan singkat (2-3 kalimat, Bahasa Indonesia) mengapa bundling ini cocok.
4. Di baris paling akhir, WAJIB tulis JSON persis format:
BUNDLE_JSON: [{"id":"M1","qty":10},{"id":"D1","qty":10}]`;

  const res = await fetch('https://text.pollinations.ai/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [
        { role: 'system', content: 'Jawab ringkas dalam Bahasa Indonesia, hanya pakai ID menu dari MCP, dan akhiri dengan BUNDLE_JSON.' },
        { role: 'user', content: prompt }
      ],
      model: 'openai'
    })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

function parsePeopleFromText(text) {
  const m = text.match(/(\d+)\s*orang/i);
  return m ? Math.max(1, Number(m[1])) : 1;
}

function buildFallbackBundle(menus, totalBudget, agendaText) {
  const people = parsePeopleFromText(agendaText);
  const q = agendaText.toLowerCase();
  const wantDrinkOnly = q.includes('minuman saja') || (q.includes('minum') && !q.includes('makan'));
  const wantFoodOnly = q.includes('makanan saja') || (q.includes('makan') && !q.includes('minum'));

  const foods = menus.filter((m) => m.category === 'makanan').sort((a, b) => a.price - b.price);
  const drinks = menus.filter((m) => m.category === 'minuman').sort((a, b) => a.price - b.price);
  const bundle = [];
  let spent = 0;

  if (!wantDrinkOnly && foods.length > 0) {
    const f = foods.find((x) => x.price * people <= totalBudget * 0.75) || foods[0];
    const qty = Math.min(people, Math.floor((totalBudget - spent) / f.price));
    if (qty > 0) {
      bundle.push({ item: f, qty });
      spent += f.price * qty;
    }
  }
  if (!wantFoodOnly && drinks.length > 0) {
    const d = drinks.find((x) => x.price * people <= totalBudget - spent) || drinks[0];
    const qty = Math.min(people, Math.floor((totalBudget - spent) / d.price));
    if (qty > 0) {
      bundle.push({ item: d, qty });
    }
  }
  return bundle;
}

btnRun.addEventListener('click', async () => {
  const totalBudget = Number(budgetInput.value);
  const agenda = agendaInput.value.trim() || 'Pertemuan santai sesuai budget';
  const people = parsePeopleFromText(agenda);

  chosenBanner.hidden = true;
  btnRun.disabled = true;

  const mcpResponse = callMcpGetMenu(totalBudget);
  mcpLog.textContent = JSON.stringify(mcpResponse, null, 2);
  menuResults.innerHTML = '';

  if (mcpResponse.result.length === 0) {
    reasoningBox.textContent = `MCP mengembalikan 0 menu yang masuk budget ${rupiah(totalBudget)}.`;
    btnRun.disabled = false;
    return;
  }

  reasoningBox.textContent = 'Menyusun paket bundling sesuai deskripsi Anda (AI gratis)...';

  let bundle = buildFallbackBundle(mcpResponse.result, totalBudget, agenda);

  try {
    const aiText = await callFreeAI(totalBudget, agenda, mcpResponse.result);
    const jsonMatch = aiText.match(/BUNDLE_JSON:\s*(\[[\s\S]*?\])/i);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1]);
      const aiBundle = parsed
        .map((p) => ({ item: mcpResponse.result.find((m) => m.id === p.id), qty: Math.max(1, Number(p.qty) || 1) }))
        .filter((x) => x.item);
      if (aiBundle.length > 0) bundle = aiBundle;
    }
    reasoningBox.textContent = `AI Asli (Pollinations):\n${aiText.replace(/BUNDLE_JSON:[\s\S]*/i, '').trim()}`;
  } catch (err) {
    reasoningBox.textContent = `Koneksi AI gratis gagal (${err.message}). Menampilkan paket bundling lokal.`;
  }

  if (bundle.length === 0) {
    menuResults.innerHTML = '<div class="menu-item">Budget belum mencukupi untuk kebutuhan tersebut.</div>';
    btnRun.disabled = false;
    return;
  }

  let grandTotal = 0;
  for (const { item, qty } of bundle) {
    const sub = item.price * qty;
    grandTotal += sub;
    const el = document.createElement('div');
    el.className = 'menu-item';
    el.innerHTML = `
      <div>
        <h4>${qty}x ${item.name} <span class="menu-meta">(${item.category})</span></h4>
        <div class="menu-meta">${rupiah(item.price)} / porsi • Subtotal: <strong>${rupiah(sub)}</strong></div>
        <div class="menu-reason">${item.note}</div>
      </div>
    `;
    menuResults.appendChild(el);
  }

  const summary = document.createElement('div');
  summary.className = 'bundle-summary';
  summary.innerHTML = `
    <div>
      <strong>Total Bundling: ${rupiah(grandTotal)}</strong>
      <div class="menu-meta">Sisa budget: ${rupiah(Math.max(0, totalBudget - grandTotal))}</div>
    </div>
    <button class="btn-choose">Setujui Paket Bundling</button>
  `;
  summary.querySelector('.btn-choose').addEventListener('click', () => {
    chosenBanner.hidden = false;
    chosenBanner.textContent = `Keputusan Manusia Dikonfirmasi: Paket bundling (${rupiah(grandTotal)}) disetujui!`;
  });
  menuResults.appendChild(summary);

  btnRun.disabled = false;
});

budgetLabel.textContent = rupiah(budgetInput.value);
renderCrudList();
