let tracks = [];
let currentIndex = -1;
let isPlaying = false;

const trackList = document.getElementById('trackList');
const trackCount = document.getElementById('trackCount');
const playerBar = document.getElementById('playerBar');
const audio = document.getElementById('audioPlayer');
const playBtn = document.getElementById('playBtn');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const progressBar = document.getElementById('progressBar');
const currentTimeEl = document.getElementById('currentTime');
const durationEl = document.getElementById('duration');
const playerTitle = document.getElementById('playerTitle');
const playerArtist = document.getElementById('playerArtist');

function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatDate(dateStr) {
  const d = new Date(dateStr.endsWith('Z') ? dateStr : dateStr + 'Z');
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function loadTracks() {
  try {
    const res = await fetch('/api/tracks');
    tracks = await res.json();
    renderTracks();
    trackCount.textContent = tracks.length;
  } catch {
    trackList.innerHTML = '<div class="empty"><p>Không thể tải danh sách nhạc</p></div>';
  }
}

function renderTracks() {
  if (tracks.length === 0) {
    trackList.innerHTML = `
      <div class="empty">
        <div class="empty-icon">🎵</div>
        <h3>Chưa có bài hát nào</h3>
        <p>Quay lại sau nhé!</p>
      </div>`;
    return;
  }

  trackList.innerHTML = tracks.map((track, i) => `
    <div class="track-item ${i === currentIndex ? 'active' : ''}" data-index="${i}">
      <span class="track-num">${i === currentIndex && isPlaying ? '♫' : i + 1}</span>
      <div class="track-cover">♪</div>
      <div class="track-info">
        <div class="track-title">${escapeHtml(track.title)}</div>
        <div class="track-meta">
          ${track.artist ? escapeHtml(track.artist) + ' · ' : ''}${formatFileSize(track.file_size)}
        </div>
      </div>
      <span class="track-date">${formatDate(track.created_at)}</span>
    </div>
  `).join('');

  trackList.querySelectorAll('.track-item').forEach(el => {
    el.addEventListener('click', () => playTrack(parseInt(el.dataset.index)));
  });
}

function playTrack(index) {
  if (index < 0 || index >= tracks.length) return;

  currentIndex = index;
  const track = tracks[index];

  audio.src = `/uploads/${track.filename}`;
  playerTitle.textContent = track.title;
  playerArtist.textContent = track.artist || 'Không rõ nghệ sĩ';
  playerBar.classList.remove('hidden');

  audio.play();
  isPlaying = true;
  playBtn.textContent = '⏸';
  renderTracks();
}

function togglePlay() {
  if (currentIndex === -1) return;
  if (audio.paused) {
    audio.play();
    isPlaying = true;
    playBtn.textContent = '⏸';
  } else {
    audio.pause();
    isPlaying = false;
    playBtn.textContent = '▶';
  }
  renderTracks();
}

function playPrev() {
  if (tracks.length === 0) return;
  const next = currentIndex <= 0 ? tracks.length - 1 : currentIndex - 1;
  playTrack(next);
}

function playNext() {
  if (tracks.length === 0) return;
  const next = currentIndex >= tracks.length - 1 ? 0 : currentIndex + 1;
  playTrack(next);
}

audio.addEventListener('timeupdate', () => {
  if (audio.duration) {
    progressBar.value = (audio.currentTime / audio.duration) * 100;
    currentTimeEl.textContent = formatTime(audio.currentTime);
  }
});

audio.addEventListener('loadedmetadata', () => {
  durationEl.textContent = formatTime(audio.duration);
});

audio.addEventListener('ended', () => {
  playNext();
});

progressBar.addEventListener('input', () => {
  if (audio.duration) {
    audio.currentTime = (progressBar.value / 100) * audio.duration;
  }
});

playBtn.addEventListener('click', togglePlay);
prevBtn.addEventListener('click', playPrev);
nextBtn.addEventListener('click', playNext);

loadTracks();
