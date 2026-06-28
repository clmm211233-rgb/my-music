const TOKEN_KEY = 'admin_token';

let tracks = [];
let token = sessionStorage.getItem(TOKEN_KEY);

const loginScreen = document.getElementById('loginScreen');
const adminPanel = document.getElementById('adminPanel');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatDate(dateStr) {
  const d = new Date(dateStr.endsWith('Z') ? dateStr : dateStr + 'Z');
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function authHeaders() {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? { Authorization: `Bearer ${token}` } : authHeaders()),
      ...options.headers,
    },
  });

  if (res.status === 401) {
    logout();
    throw new Error('Phiên đăng nhập đã hết hạn');
  }

  return res;
}

function showAdmin() {
  loginScreen.classList.add('hidden');
  adminPanel.classList.remove('hidden');
  loadDashboard();
  loadTracksTable();
}

function showLogin() {
  loginScreen.classList.remove('hidden');
  adminPanel.classList.add('hidden');
}

function logout() {
  if (token) {
    fetch('/api/admin/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
  }
  token = null;
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin();
}

async function checkAuth() {
  if (!token) {
    showLogin();
    return;
  }

  try {
    const res = await apiFetch('/api/admin/me');
    if (res.ok) showAdmin();
    else logout();
  } catch {
    showLogin();
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');

  const password = document.getElementById('password').value;

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại');

    token = data.token;
    sessionStorage.setItem(TOKEN_KEY, token);
    loginForm.reset();
    showAdmin();
  } catch (err) {
    loginError.textContent = err.message;
    loginError.classList.remove('hidden');
  }
});

logoutBtn.addEventListener('click', logout);

// Tabs
const tabTitles = {
  dashboard: 'Tổng quan',
  upload: 'Upload nhạc',
  tracks: 'Quản lý nhạc',
};

document.querySelectorAll('.nav-item[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.nav-item[data-tab]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.getElementById(`tab-${tab}`).classList.add('active');
    document.getElementById('pageTitle').textContent = tabTitles[tab];

    if (tab === 'dashboard') loadDashboard();
    if (tab === 'tracks') loadTracksTable();
  });
});

async function loadDashboard() {
  try {
    const [statsRes, tracksRes] = await Promise.all([
      apiFetch('/api/admin/stats'),
      fetch('/api/tracks'),
    ]);

    const stats = await statsRes.json();
    tracks = await tracksRes.json();

    document.getElementById('statTracks').textContent = stats.trackCount;
    document.getElementById('statSize').textContent = formatFileSize(stats.totalSize);

    const recentEl = document.getElementById('recentTracks');
    const recent = tracks.slice(0, 5);

    if (recent.length === 0) {
      recentEl.innerHTML = '<p class="empty" style="padding:16px">Chưa có bài hát nào</p>';
      return;
    }

    recentEl.innerHTML = recent.map(t => `
      <div class="recent-item">
        <div class="track-cover">♪</div>
        <div class="recent-item-info">
          <div class="recent-item-title">${escapeHtml(t.title)}</div>
          <div class="recent-item-meta">${escapeHtml(t.artist || 'Không rõ')} · ${formatDate(t.created_at)}</div>
        </div>
      </div>
    `).join('');
  } catch {
    /* handled by auth */
  }
}

async function loadTracksTable() {
  try {
    const res = await fetch('/api/tracks');
    tracks = await res.json();
    renderTracksTable(tracks);
  } catch {
    document.getElementById('tracksTable').innerHTML = '';
  }
}

function renderTracksTable(list) {
  const tbody = document.getElementById('tracksTable');
  const emptyEl = document.getElementById('emptyTracks');

  if (list.length === 0) {
    tbody.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  tbody.innerHTML = list.map((t, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><strong>${escapeHtml(t.title)}</strong></td>
      <td>${escapeHtml(t.artist || '—')}</td>
      <td>${formatFileSize(t.file_size)}</td>
      <td>${formatDate(t.created_at)}</td>
      <td>
        <div class="table-actions">
          <button class="btn btn-ghost btn-sm edit-btn" data-id="${t.id}">Sửa</button>
          <button class="btn btn-ghost btn-sm btn-danger delete-btn" data-id="${t.id}">Xóa</button>
        </div>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', () => openEdit(Number(btn.dataset.id)));
  });

  tbody.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteTrack(Number(btn.dataset.id)));
  });
}

document.getElementById('searchInput').addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase().trim();
  const filtered = tracks.filter(t =>
    t.title.toLowerCase().includes(q) ||
    (t.artist || '').toLowerCase().includes(q)
  );
  renderTracksTable(filtered);
});

async function deleteTrack(id) {
  const track = tracks.find(t => t.id === id);
  if (!track || !confirm(`Xóa bài "${track.title}"?`)) return;

  try {
    const res = await apiFetch(`/api/tracks/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Xóa thất bại');
    await loadTracksTable();
    loadDashboard();
  } catch (err) {
    alert(err.message);
  }
}

// Edit modal
const editModal = document.getElementById('editModal');
const editForm = document.getElementById('editForm');
const editError = document.getElementById('editError');

function openEdit(id) {
  const track = tracks.find(t => t.id === id);
  if (!track) return;

  document.getElementById('editId').value = id;
  document.getElementById('editTitle').value = track.title;
  document.getElementById('editArtist').value = track.artist || '';
  document.getElementById('editDescription').value = track.description || '';
  editError.classList.add('hidden');
  editModal.classList.remove('hidden');
}

function closeEdit() {
  editModal.classList.add('hidden');
}

document.getElementById('editClose').addEventListener('click', closeEdit);
document.getElementById('editCancel').addEventListener('click', closeEdit);
document.getElementById('editBackdrop').addEventListener('click', closeEdit);

editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  editError.classList.add('hidden');

  const id = document.getElementById('editId').value;
  const body = {
    title: document.getElementById('editTitle').value,
    artist: document.getElementById('editArtist').value,
    description: document.getElementById('editDescription').value,
  };

  try {
    const res = await apiFetch(`/api/tracks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Cập nhật thất bại');

    closeEdit();
    await loadTracksTable();
  } catch (err) {
    editError.textContent = err.message;
    editError.classList.remove('hidden');
  }
});

// Upload
const uploadForm = document.getElementById('uploadForm');
const uploadError = document.getElementById('uploadError');
const uploadSuccess = document.getElementById('uploadSuccess');
const submitBtn = document.getElementById('submitBtn');
const fileDrop = document.getElementById('fileDrop');
const fileInput = document.getElementById('audio');
const fileDropInner = document.getElementById('fileDropInner');

function resetFileDrop() {
  fileDrop.classList.remove('has-file');
  fileDropInner.innerHTML = `
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M9 18V5l12-2v13"/>
      <circle cx="6" cy="18" r="3"/>
      <circle cx="18" cy="16" r="3"/>
    </svg>
    <p>Kéo thả file vào đây hoặc <span class="link">chọn file</span></p>
    <small>MP3, WAV, OGG, FLAC — không giới hạn dung lượng</small>`;
}

fileDrop.addEventListener('click', () => fileInput.click());
fileDrop.addEventListener('dragover', (e) => { e.preventDefault(); fileDrop.classList.add('dragover'); });
fileDrop.addEventListener('dragleave', () => fileDrop.classList.remove('dragover'));
fileDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  fileDrop.classList.remove('dragover');
  if (e.dataTransfer.files.length) {
    fileInput.files = e.dataTransfer.files;
    showSelectedFile(e.dataTransfer.files[0]);
  }
});
fileInput.addEventListener('change', () => {
  if (fileInput.files.length) showSelectedFile(fileInput.files[0]);
});

function showSelectedFile(file) {
  fileDrop.classList.add('has-file');
  fileDropInner.innerHTML = `
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M9 18V5l12-2v13"/>
      <circle cx="6" cy="18" r="3"/>
      <circle cx="18" cy="16" r="3"/>
    </svg>
    <p><strong>${escapeHtml(file.name)}</strong></p>
    <small>${formatFileSize(file.size)} — Nhấn để đổi file</small>`;
}

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  uploadError.classList.add('hidden');
  uploadSuccess.classList.add('hidden');

  const btnText = submitBtn.querySelector('.btn-text');
  const btnLoading = submitBtn.querySelector('.btn-loading');
  btnText.classList.add('hidden');
  btnLoading.classList.remove('hidden');
  submitBtn.disabled = true;

  try {
    const res = await apiFetch('/api/tracks', {
      method: 'POST',
      body: new FormData(uploadForm),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload thất bại');

    uploadForm.reset();
    resetFileDrop();
    uploadSuccess.textContent = `Đã upload "${data.title}" thành công!`;
    uploadSuccess.classList.remove('hidden');
    loadDashboard();
  } catch (err) {
    uploadError.textContent = err.message;
    uploadError.classList.remove('hidden');
  } finally {
    btnText.classList.remove('hidden');
    btnLoading.classList.add('hidden');
    submitBtn.disabled = false;
  }
});

checkAuth();
