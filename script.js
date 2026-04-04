/* ============================================================
   StillMusic — script.js
   Полная логика музыкального плеера
   ============================================================ */

'use strict';

/* ============================================================
   1. ABSTRACT BACKGROUND (Canvas)
   ============================================================ */
(function initBackground() {
  const canvas = document.getElementById('bgCanvas');
  const ctx = canvas.getContext('2d');

  let W, H, particles = [], animEnabled = true;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  class Particle {
    constructor() { this.reset(true); }
    reset(init = false) {
      this.x = Math.random() * W;
      this.y = init ? Math.random() * H : H + 20;
      this.r = 1 + Math.random() * 2.5;
      this.vx = (Math.random() - 0.5) * 0.3;
      this.vy = -(0.1 + Math.random() * 0.25);
      this.alpha = 0.05 + Math.random() * 0.18;
      this.hue = 260 + Math.random() * 60; // purple range
    }
    update() {
      this.x += this.vx;
      this.y += this.vy;
      if (this.y < -10) this.reset();
    }
    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${this.hue},80%,70%,${this.alpha})`;
      ctx.fill();
    }
  }

  // Flowing lines
  class FlowLine {
    constructor() { this.reset(); }
    reset() {
      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.len = 60 + Math.random() * 120;
      this.angle = Math.random() * Math.PI * 2;
      this.speed = 0.003 + Math.random() * 0.006;
      this.alpha = 0.02 + Math.random() * 0.06;
      this.hue = 260 + Math.random() * 60;
      this.width = 0.5 + Math.random() * 1.5;
    }
    update() {
      this.angle += this.speed;
      this.x += Math.cos(this.angle) * 0.4;
      this.y += Math.sin(this.angle) * 0.4;
      if (this.x < -200 || this.x > W + 200 || this.y < -200 || this.y > H + 200) this.reset();
    }
    draw() {
      const ex = this.x + Math.cos(this.angle) * this.len;
      const ey = this.y + Math.sin(this.angle) * this.len;
      const grad = ctx.createLinearGradient(this.x, this.y, ex, ey);
      grad.addColorStop(0, `hsla(${this.hue},70%,65%,0)`);
      grad.addColorStop(0.5, `hsla(${this.hue},70%,65%,${this.alpha})`);
      grad.addColorStop(1, `hsla(${this.hue},70%,65%,0)`);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = grad;
      ctx.lineWidth = this.width;
      ctx.stroke();
    }
  }

  // Orbs
  class Orb {
    constructor() { this.reset(); }
    reset() {
      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.r = 80 + Math.random() * 160;
      this.vx = (Math.random() - 0.5) * 0.15;
      this.vy = (Math.random() - 0.5) * 0.15;
      this.hue = 260 + Math.random() * 60;
      this.alpha = 0.02 + Math.random() * 0.04;
    }
    update() {
      this.x += this.vx;
      this.y += this.vy;
      if (this.x < -this.r) this.x = W + this.r;
      if (this.x > W + this.r) this.x = -this.r;
      if (this.y < -this.r) this.y = H + this.r;
      if (this.y > H + this.r) this.y = -this.r;
    }
    draw() {
      const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r);
      grad.addColorStop(0, `hsla(${this.hue},80%,60%,${this.alpha})`);
      grad.addColorStop(1, `hsla(${this.hue},80%,60%,0)`);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  function initParticles() {
    particles = [];
    for (let i = 0; i < 80; i++) particles.push(new Particle());
    for (let i = 0; i < 30; i++) particles.push(new FlowLine());
    for (let i = 0; i < 6; i++) particles.push(new Orb());
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!animEnabled) { ctx.clearRect(0, 0, W, H); return; }
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => { p.update(); p.draw(); });
  }

  resize();
  initParticles();
  animate();
  window.addEventListener('resize', () => { resize(); initParticles(); });

  // Export toggle
  window.setBgAnim = (val) => { animEnabled = val; };
})();


/* ============================================================
   2. DATA — Built-in tracks
   ============================================================ */
const BUILT_IN_TRACKS = [];

let PLAYLISTS = [
  { id: 0, name: 'Избранное', tracks: [] },
  { id: 1, name: 'Чилл вечер', tracks: [] },
  { id: 2, name: 'Энергия', tracks: [] },
  { id: 3, name: 'Моя подборка', tracks: [] },
];

/* ============================================================
   2.5. INDEXEDDB — Сохранение треков между сессиями
   ============================================================ */
const DB_NAME = 'StillMusicDB';
const DB_VERSION = 1;
let db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('tracks')) {
        database.createObjectStore('tracks', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('meta')) {
        database.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = (e) => { db = e.target.result; resolve(db); };
    req.onerror = (e) => reject(e.target.error);
  });
}

function dbSaveTrack(track, file) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve();
    const tx = db.transaction('tracks', 'readwrite');
    const store = tx.objectStore('tracks');
    // Сохраняем метаданные трека + файл
    const record = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
      genre: track.genre,
      year: track.year,
      file: file, // сам File объект
      coverUrl: track.coverUrl || null,
      lyrics: track.lyrics || null,
    };
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = (e) => reject(e.target.error);
  });
}

function dbDeleteTrack(id) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve();
    const tx = db.transaction('tracks', 'readwrite');
    const store = tx.objectStore('tracks');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = (e) => reject(e.target.error);
  });
}

function dbLoadAllTracks() {
  return new Promise((resolve, reject) => {
    if (!db) return resolve([]);
    const tx = db.transaction('tracks', 'readonly');
    const store = tx.objectStore('tracks');
    const req = store.getAll();
    req.onsuccess = (e) => resolve(e.target.result || []);
    req.onerror = (e) => reject(e.target.error);
  });
}

function dbSaveMeta(key, value) {
  if (!db) return;
  try {
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key, value });
  } catch(e) {}
}

function dbLoadMeta(key) {
  return new Promise((resolve) => {
    if (!db) return resolve(null);
    try {
      const tx = db.transaction('meta', 'readonly');
      const req = tx.objectStore('meta').get(key);
      req.onsuccess = (e) => resolve(e.target.result ? e.target.result.value : null);
      req.onerror = () => resolve(null);
    } catch(e) { resolve(null); }
  });
}

async function initApp() {
  await openDB();
  // Загружаем сохранённые треки
  const savedTracks = await dbLoadAllTracks();
  for (const record of savedTracks) {
    const url = URL.createObjectURL(record.file);
    const track = {
      id: record.id,
      title: record.title,
      artist: record.artist,
      album: record.album,
      duration: record.duration,
      src: url,
      coverUrl: record.coverUrl || null,
      genre: record.genre || 'Unknown',
      year: record.year || new Date().getFullYear(),
      lyrics: record.lyrics || null,
      _file: record.file,
    };
    state.myTracks.push(track);
  }
  // Загружаем плейлисты
  const savedPlaylists = await dbLoadMeta('playlists');
  if (savedPlaylists && Array.isArray(savedPlaylists)) {
    PLAYLISTS = savedPlaylists;
  }
  // Загружаем лайки
  const savedLikes = await dbLoadMeta('likedIds');
  if (savedLikes && Array.isArray(savedLikes)) {
    state.likedIds = new Set(savedLikes);
  }
  // Загружаем недавно прослушанные
  const savedRecent = await dbLoadMeta('recentTracks');
  if (savedRecent && Array.isArray(savedRecent)) {
    state.recentTracks = savedRecent;
  }
  // Загружаем настройки
  const savedSettings = await dbLoadMeta('settings');
  if (savedSettings && typeof savedSettings === 'object') {
    state.settings = { ...state.settings, ...savedSettings };
    // Применяем сохранённые настройки
    applySettings();
  }
  // Обновляем очередь
  state.queue = [...BUILT_IN_TRACKS, ...state.myTracks];
  // Рендерим
  renderHome();
  renderMyMusic();
  renderSidebarPlaylists();
}

function applySettings() {
  // Применяем тему
  document.documentElement.setAttribute('data-theme', state.settings.theme === 'purple' ? '' : state.settings.theme);
  document.querySelectorAll('.color-preset').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.color === state.settings.theme);
  });
  
  // Применяем размер шрифта
  document.documentElement.style.setProperty('--font-size', state.settings.fontSize + 'px');
  const fontRange = document.getElementById('fontSizeRange');
  if (fontRange) fontRange.value = state.settings.fontSize;
  const fontVal = document.getElementById('fontSizeVal');
  if (fontVal) fontVal.textContent = state.settings.fontSize + 'px';
  
  // Применяем компактный режим
  document.body.classList.toggle('compact-mode', state.settings.compact);
  const compactMode = document.getElementById('compactMode');
  if (compactMode) compactMode.checked = state.settings.compact;
  
  // Применяем анимированный фон
  window.setBgAnim(state.settings.animBg);
  const animBg = document.getElementById('animBg');
  if (animBg) animBg.checked = state.settings.animBg;
  
  // Применяем качество звука
  const audioQuality = document.getElementById('audioQuality');
  if (audioQuality) audioQuality.value = state.settings.audioQuality;
  
  // Применяем нормализацию громкости
  const normVolume = document.getElementById('normVolume');
  if (normVolume) normVolume.checked = state.settings.normVolume;
  
  // Применяем плавный переход
  const crossfade = document.getElementById('crossfade');
  if (crossfade) crossfade.checked = state.settings.crossfade;
}

function saveSettings() {
  dbSaveMeta('settings', state.settings);
}

function savePlaylists() {
  dbSaveMeta('playlists', PLAYLISTS);
}

function saveLikes() {
  dbSaveMeta('likedIds', [...state.likedIds]);
}

// Map for custom covers (not used now, kept for compatibility)
const coversMap = {};

// Gradient colors for covers
const COVER_GRADIENTS = [
  ['#7c3aed','#1a0a3a'], ['#a855f7','#4c1d95'], ['#6d28d9','#0d0d20'],
  ['#8b5cf6','#1e1b4b'], ['#9333ea','#2e1065'], ['#7e22ce','#0f172a'],
  ['#c084fc','#4a044e'], ['#a78bfa','#1e1b4b'], ['#d946ef','#4a044e'],
  ['#e879f9','#701a75'], ['#f0abfc','#4a044e'], ['#818cf8','#1e1b4b'],
];

/* ============================================================
   3. STATE
   ============================================================ */
const state = {
  currentTrack: null,
  currentIndex: -1,
  queue: [...BUILT_IN_TRACKS],
  isPlaying: false,
  isShuffle: false,
  shuffleHistory: [], // История воспроизведённых треков при shuffle
  repeatMode: 0, // 0=off, 1=all, 2=one
  volume: 0.8,
  isMuted: false,
  likedIds: new Set(),
  myTracks: [],
  recentTracks: [], // Недавно прослушанные
  sleepTimer: null,
  sleepEndTime: null,
  sleepInterval: null,
  currentSection: 'home',
  history: ['home'],
  historyIndex: 0,
  isDraggingProgress: false,
  isDraggingFsProgress: false,
  settings: {
    theme: 'purple',
    fontSize: 15,
    compact: false,
    animBg: true,
    audioQuality: 'normal',
    normVolume: true,
    crossfade: false,
  },
  eq: {
    enabled: false,
    values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // 10 bands
    presets: {
      flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      pop: [2, 4, 3, 0, -2, -2, 0, 2, 4, 3],
      rock: [5, 4, 3, 0, -1, -1, 1, 3, 4, 5],
      jazz: [4, 3, 1, 2, -2, -2, 0, 1, 3, 4],
      electronic: [5, 4, 0, 0, 2, 0, 2, 3, 5, 6]
    }
  }
};

/* ============================================================
   4. AUDIO ENGINE & EQUALIZER
   ============================================================ */
const audio = document.getElementById('audioPlayer');
let audioCtx, source, equalizerFilters = [];

function initAudioContext() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  source = audioCtx.createMediaElementSource(audio);

  const frequencies = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  equalizerFilters = frequencies.map(freq => {
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = freq;
    filter.Q.value = 1;
    filter.gain.value = 0;
    return filter;
  });

  source.connect(equalizerFilters[0]);
  for (let i = 0; i < equalizerFilters.length - 1; i++) {
    equalizerFilters[i].connect(equalizerFilters[i + 1]);
  }
  equalizerFilters[equalizerFilters.length - 1].connect(audioCtx.destination);
}

audio.addEventListener('play', () => {
  initAudioContext();
  if (audioCtx.state === 'suspended') audioCtx.resume();
});

audio.addEventListener('timeupdate', onTimeUpdate);
audio.addEventListener('ended', onTrackEnded);
audio.addEventListener('loadedmetadata', onMetadataLoaded);
audio.addEventListener('error', onAudioError);

function onTimeUpdate() {
  if (!audio.duration || isNaN(audio.duration)) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  updateProgressUI(pct, audio.currentTime, audio.duration);
}

function onMetadataLoaded() {
  const dur = audio.duration;
  document.getElementById('totalTime').textContent = formatTime(dur);
  document.getElementById('fsTotalTime').textContent = formatTime(dur);
}

function onTrackEnded() {
  if (state.repeatMode === 2) {
    audio.currentTime = 0;
    audio.play();
    return;
  }
  playNext();
}

function onAudioError() {
  // Track has no real src — show demo mode
  showToast('Демо-трек (нет аудиофайла). Загрузите свою музыку!');
  updateProgressUI(0, 0, state.currentTrack ? state.currentTrack.duration : 0);
  // Simulate playback for demo
  simulateDemoPlayback();
}

// Demo playback simulation for built-in tracks (no real audio)
let demoInterval = null;
let demoTime = 0;

function simulateDemoPlayback() {
  clearInterval(demoInterval);
  if (!state.currentTrack) return;
  const dur = state.currentTrack.duration;
  demoTime = 0;
  state.isPlaying = true;
  updatePlayButtons(true);

  demoInterval = setInterval(() => {
    if (!state.isPlaying) { clearInterval(demoInterval); return; }
    demoTime += 0.5;
    if (demoTime >= dur) {
      clearInterval(demoInterval);
      demoTime = 0;
      onTrackEnded();
      return;
    }
    const pct = (demoTime / dur) * 100;
    updateProgressUI(pct, demoTime, dur);
  }, 500);
}

function stopDemoPlayback() {
  clearInterval(demoInterval);
  demoInterval = null;
}

function updateProgressUI(pct, current, total) {
  // Player bar
  const fill = document.getElementById('progressFill');
  const thumb = document.getElementById('progressThumb');
  const ct = document.getElementById('currentTime');
  const tt = document.getElementById('totalTime');
  if (fill) fill.style.width = pct + '%';
  if (thumb) thumb.style.left = pct + '%';
  if (ct) ct.textContent = formatTime(current);
  if (tt) tt.textContent = formatTime(total);

  // Fullscreen
  const fsFill = document.getElementById('fsProgressFill');
  const fsThumb = document.getElementById('fsProgressThumb');
  const fsCt = document.getElementById('fsCurrentTime');
  const fsTt = document.getElementById('fsTotalTime');
  if (fsFill) fsFill.style.width = pct + '%';
  if (fsThumb) fsThumb.style.left = pct + '%';
  if (fsCt) fsCt.textContent = formatTime(current);
  if (fsTt) fsTt.textContent = formatTime(total);

  // Fullscreen Lyrics progress bar (only update if lyrics panel is open)
  const fsPlayer = document.getElementById('fullscreenPlayer');
  if (fsPlayer && fsPlayer.classList.contains('lyrics-open')) {
    const lFill = document.getElementById('fsLyricsProgressFill');
    const lThumb = document.getElementById('fsLyricsProgressThumb');
    const lCt = document.getElementById('fsLyricsCurrentTime');
    const lTt = document.getElementById('fsLyricsTotalTime');
    if (lFill) lFill.style.width = pct + '%';
    if (lThumb) lThumb.style.left = pct + '%';
    if (lCt) lCt.textContent = formatTime(current);
    if (lTt) lTt.textContent = formatTime(total);
  }
}

function formatTime(sec) {
  if (!sec || isNaN(sec)) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return `${m}:${ss}`;
}

/* ============================================================
   5. PLAYBACK CONTROL
   ============================================================ */
function playTrack(track, queueList) {
  if (queueList) state.queue = [...queueList];
  state.currentTrack = track;
  state.currentIndex = state.queue.findIndex(t => t.id === track.id);

  stopDemoPlayback();
  audio.pause();
  audio.currentTime = 0;

  updateProgressUI(0, 0, track.duration);

  if (track.src) {
    audio.src = track.src;
    audio.volume = state.isMuted ? 0 : state.volume;
    audio.play().then(() => {
      state.isPlaying = true;
      updatePlayButtons(true);
      updateMediaSession(track);
    }).catch(() => simulateDemoPlayback());
  } else {
    audio.src = '';
    simulateDemoPlayback();
    updateMediaSession(track);
  }

  // Добавляем в недавно прослушанные
  addToRecent(track);

  updatePlayerUI(track);
  updateQueueUI();
  updateTrackHighlight();
}

function addToRecent(track) {
  // Убираем если уже есть
  state.recentTracks = state.recentTracks.filter(t => t.id !== track.id);
  // Добавляем в начало (только если есть src)
  if (track.src) {
    state.recentTracks.unshift({
      id: track.id,
      title: track.title,
      artist: track.artist,
      coverUrl: track.coverUrl,
      duration: track.duration,
      src: track.src,
      lyrics: track.lyrics
    });
    // Ограничиваем до 10
    if (state.recentTracks.length > 10) state.recentTracks.pop();
    // Сохраняем
    dbSaveMeta('recentTracks', state.recentTracks);
    // Рендерим если мы на главной
    if (state.currentSection === 'home') renderRecentCards();
  }
}

function updateMediaSession(track) {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album || 'StillMusic',
      artwork: [
        { src: track.coverUrl || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"%3E%3Crect width="512" height="512" fill="%23a855f7"/%3E%3C/svg%3E', sizes: '512x512', type: 'image/png' }
      ]
    });

    navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
    navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
  }
}

function togglePlayPause() {
  if (!state.currentTrack) {
    if (state.queue.length > 0) playTrack(state.queue[0]);
    return;
  }
  if (state.currentTrack.src) {
    if (state.isPlaying) {
      audio.pause();
      state.isPlaying = false;
      stopDemoPlayback();
    } else {
      audio.play().catch(() => {});
      state.isPlaying = true;
    }
  } else {
    if (state.isPlaying) {
      state.isPlaying = false;
      stopDemoPlayback();
    } else {
      simulateDemoPlayback();
    }
  }
  updatePlayButtons(state.isPlaying);
}

function playNext() {
  if (!state.queue.length) return;
  let next;
  if (state.isShuffle) {
    // Shuffle: выбираем случайный трек из оставшихся
    if (!state.shuffleHistory) state.shuffleHistory = [];
    // Получаем доступные треки (не в истории)
    const available = state.queue.filter((_, i) => !state.shuffleHistory.includes(i));
    if (available.length === 0) {
      // Если все треки прослушаны, сбрасываем историю
      state.shuffleHistory = [];
      next = Math.floor(Math.random() * state.queue.length);
    } else {
      // Выбираем случайный из доступных
      const randomAvailable = available[Math.floor(Math.random() * available.length)];
      next = state.queue.indexOf(randomAvailable);
    }
    // Добавляем в историю
    if (!state.shuffleHistory.includes(next)) {
      state.shuffleHistory.push(next);
    }
  } else {
    next = (state.currentIndex + 1) % state.queue.length;
    // Сбрасываем историю shuffle при отключении
    state.shuffleHistory = [];
  }
  playTrack(state.queue[next], null);
}

function playPrev() {
  if (!state.queue.length) return;
  // If more than 3 seconds played, restart current
  const curTime = state.currentTrack?.src ? audio.currentTime : demoTime;
  if (curTime > 3) {
    if (state.currentTrack?.src) { audio.currentTime = 0; }
    else { demoTime = 0; }
    updateProgressUI(0, 0, state.currentTrack?.duration || 0);
    return;
  }
  let prev = (state.currentIndex - 1 + state.queue.length) % state.queue.length;
  playTrack(state.queue[prev], null);
}

function updatePlayButtons(playing) {
  const pi = document.getElementById('playIcon');
  const pai = document.getElementById('pauseIcon');
  const fpi = document.getElementById('fsPlayIcon');
  const fpai = document.getElementById('fsPauseIcon');
  if (pi) pi.style.display = playing ? 'none' : 'block';
  if (pai) pai.style.display = playing ? 'block' : 'none';
  if (fpi) fpi.style.display = playing ? 'none' : 'block';
  if (fpai) fpai.style.display = playing ? 'block' : 'none';
}

function updatePlayerUI(track) {
  document.getElementById('playerTitle').textContent = track.title;
  document.getElementById('playerArtist').textContent = track.artist;
  document.getElementById('fsTitle').textContent = track.title;
  document.getElementById('fsArtist').textContent = track.artist;
  document.getElementById('totalTime').textContent = formatTime(track.duration);
  document.getElementById('fsTotalTime').textContent = formatTime(track.duration);

  // Cover
  const coverEl = document.getElementById('playerCover');
  const fsCoverEl = document.getElementById('fsCover');
  const builtInIdx = BUILT_IN_TRACKS.findIndex(t => t.id === track.id);
  const gradIdx = builtInIdx >= 0 ? builtInIdx : (parseInt(track.id.replace(/\D/g,'')) || 0);
  const [c1, c2] = COVER_GRADIENTS[Math.abs(gradIdx) % COVER_GRADIENTS.length];

  const firstLetter = track.title ? track.title.charAt(0).toUpperCase() : '?';
  if (track.coverUrl) {
    coverEl.innerHTML = `<img src="${track.coverUrl}" alt="cover" />`;
    fsCoverEl.innerHTML = `<img src="${track.coverUrl}" alt="cover" />`;
  } else {
    const svgCover = `<svg viewBox="0 0 52 52" fill="none"><defs><linearGradient id="cg${track.id}" x1="0" y1="0" x2="52" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="52" height="52" fill="url(#cg${track.id})"/><text x="26" y="32" text-anchor="middle" fill="white" font-size="24" font-weight="900" style="font-family: 'Gogh', sans-serif;">${firstLetter}</text></svg>`;
    const fsSvgCover = `<svg viewBox="0 0 380 380" fill="none"><defs><linearGradient id="fcg${track.id}" x1="0" y1="0" x2="380" y2="380" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="380" height="380" fill="url(#fcg${track.id})"/><text x="190" y="230" text-anchor="middle" fill="white" font-size="160" font-weight="900" style="font-family: 'Gogh', sans-serif;">${firstLetter}</text></svg>`;
    coverEl.innerHTML = svgCover;
    fsCoverEl.innerHTML = fsSvgCover;
  }

  // Like button state
  const liked = state.likedIds.has(track.id);
  document.getElementById('playerLikeBtn').classList.toggle('liked', liked);
  document.getElementById('fsLikeBtn').classList.toggle('liked', liked);

  // Update lyrics if panel is open
  if (document.getElementById('lyricsPanel').classList.contains('open')) {
    updateLyricsUI();
  }
  // Update fullscreen lyrics if open
  const fsPlayer = document.getElementById('fullscreenPlayer');
  if (fsPlayer.classList.contains('lyrics-open')) {
    updateFsLyricsPanel();
  }
}

/* ============================================================
   6. PROGRESS BAR DRAG
   ============================================================ */
function setupProgressDrag(wrapId, fillId, thumbId, isFs) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;

  function seek(e) {
    const rect = wrap.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const pct = x / rect.width;
    const dur = state.currentTrack ? state.currentTrack.duration : 0;
    const newTime = pct * dur;

    if (state.currentTrack?.src && audio.duration) {
      audio.currentTime = newTime;
    } else {
      demoTime = newTime;
    }
    updateProgressUI(pct * 100, newTime, dur);
  }

  wrap.addEventListener('mousedown', (e) => {
    if (isFs) state.isDraggingFsProgress = true;
    else state.isDraggingProgress = true;
    seek(e);
  });
  document.addEventListener('mousemove', (e) => {
    if ((isFs && state.isDraggingFsProgress) || (!isFs && state.isDraggingProgress)) seek(e);
  });
  document.addEventListener('mouseup', () => {
    state.isDraggingProgress = false;
    state.isDraggingFsProgress = false;
  });

  // Touch
  wrap.addEventListener('touchstart', (e) => {
    seek(e.touches[0]);
  }, { passive: true });
  wrap.addEventListener('touchmove', (e) => {
    seek(e.touches[0]);
  }, { passive: true });
}

setupProgressDrag('progressWrap', 'progressFill', 'progressThumb', false);
// Removed duplicate progress drag
setupProgressDrag('fsLyricsProgressWrap', 'fsLyricsProgressFill', 'fsLyricsProgressThumb', true);

/* ============================================================
   7. VOLUME
   ============================================================ */
function setVolume(val) {
  state.volume = val / 100;
  if (!state.isMuted) {
    audio.volume = state.volume;
  }
  // Sync sliders
  document.getElementById('volumeSlider').value = val;
  document.getElementById('fsVolumeSlider').value = val;
  updateVolumeIcon(val);
}

function updateVolumeIcon(val) {
  const icon = document.getElementById('volIcon');
  if (!icon) return;
  if (val == 0 || state.isMuted) {
    icon.innerHTML = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>`;
  } else if (val < 40) {
    icon.innerHTML = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/>`;
  } else {
    icon.innerHTML = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/>`;
  }
}

document.getElementById('volumeSlider').addEventListener('input', (e) => setVolume(+e.target.value));
document.getElementById('fsVolumeSlider').addEventListener('input', (e) => setVolume(+e.target.value));

document.getElementById('muteBtn').addEventListener('click', toggleMute);
document.getElementById('fsMuteBtn').addEventListener('click', toggleMute);

function toggleMute() {
  state.isMuted = !state.isMuted;
  audio.volume = state.isMuted ? 0 : state.volume;
  updateVolumeIcon(state.isMuted ? 0 : state.volume * 100);
}

/* ============================================================
   8. PLAYER CONTROLS
   ============================================================ */
document.getElementById('playPauseBtn').addEventListener('click', togglePlayPause);
document.getElementById('fsPlayPauseBtn').addEventListener('click', togglePlayPause);
document.getElementById('nextBtn').addEventListener('click', playNext);
document.getElementById('fsNextBtn').addEventListener('click', playNext);
document.getElementById('prevBtn').addEventListener('click', playPrev);
document.getElementById('fsPrevBtn').addEventListener('click', playPrev);

document.getElementById('shuffleBtn').addEventListener('click', () => {
  state.isShuffle = !state.isShuffle;
  if (!state.isShuffle) {
    state.shuffleHistory = [];
  }
  document.getElementById('shuffleBtn').classList.toggle('active', state.isShuffle);
  showToast(state.isShuffle ? 'Перемешивание включено' : 'Перемешивание выключено');
});

document.getElementById('repeatBtn').addEventListener('click', () => {
  state.repeatMode = (state.repeatMode + 1) % 3;
  const btn = document.getElementById('repeatBtn');
  btn.classList.toggle('active', state.repeatMode > 0);
  const msgs = ['Повтор выключен', 'Повтор всех треков', 'Повтор одного трека'];
  showToast(msgs[state.repeatMode]);
});

// Like buttons
document.getElementById('playerLikeBtn').addEventListener('click', () => toggleLike(state.currentTrack));
document.getElementById('fsLikeBtn').addEventListener('click', () => toggleLike(state.currentTrack));

function toggleLike(track) {
  if (!track) return;
  if (state.likedIds.has(track.id)) {
    state.likedIds.delete(track.id);
    showToast('Удалено из "Мне нравится"');
  } else {
    state.likedIds.add(track.id);
    showToast('Добавлено в "Мне нравится"');
  }
  saveLikes();
  document.getElementById('playerLikeBtn').classList.toggle('liked', state.likedIds.has(track.id));
  document.getElementById('fsLikeBtn').classList.toggle('liked', state.likedIds.has(track.id));
  renderLikedSection();
  updateTrackHighlight();
}

/* ============================================================
   9. FULLSCREEN PLAYER
   ============================================================ */
document.getElementById('expandBtn').addEventListener('click', openFullscreen);
document.getElementById('playerCover').addEventListener('click', openFullscreen);
document.getElementById('fsCloseBtn').addEventListener('click', closeFullscreen);

function openFullscreen() {
  document.getElementById('fullscreenPlayer').classList.add('open');
  updateQueueUI();
}
function closeFullscreen() {
  document.getElementById('fullscreenPlayer').classList.remove('open');
}

/* ============================================================
   10. QUEUE PANEL
   ============================================================ */
document.getElementById('queueBtn').addEventListener('click', () => {
  document.getElementById('queuePanel').classList.toggle('open');
  updateQueueUI();
});
document.getElementById('queueClose').addEventListener('click', () => {
  document.getElementById('queuePanel').classList.remove('open');
});

function updateQueueUI() {
  const nowEl = document.getElementById('queueNowPlaying');
  const nextEl = document.getElementById('queueNextTracks');
  const fsQueueEl = document.getElementById('fsQueueList');

  if (state.currentTrack) {
    nowEl.innerHTML = renderQueueTrackItem(state.currentTrack, true);
  } else {
    nowEl.innerHTML = '<p class="placeholder-text" style="padding:16px 20px">Ничего не играет</p>';
  }

  const nextTracks = state.queue.slice(state.currentIndex + 1, state.currentIndex + 8);
  if (nextTracks.length) {
    nextEl.innerHTML = nextTracks.map(t => renderQueueTrackItem(t, false)).join('');
    if (fsQueueEl) fsQueueEl.innerHTML = nextTracks.map(t => renderQueueTrackItemFs(t)).join('');
  } else {
    nextEl.innerHTML = '<p class="placeholder-text" style="padding:16px 20px">Очередь пуста</p>';
    if (fsQueueEl) fsQueueEl.innerHTML = '<p class="placeholder-text">Очередь пуста</p>';
  }

  // Bind clicks
  [nowEl, nextEl, fsQueueEl].forEach(el => {
    if (!el) return;
    el.querySelectorAll('[data-track-id]').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.dataset.trackId;
        const track = findTrackById(id);
        if (track) playTrack(track);
      });
    });
  });
}

function renderQueueTrackItem(track, isCurrent) {
  const gradIdx = (parseInt(track.id.replace(/\D/g,'')) || 0) % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[gradIdx];
  const coverUrl = coversMap[track.id] || track.coverUrl || null;
  return `
    <div class="queue-track-item ${isCurrent ? 'playing' : ''}" data-track-id="${track.id}" style="padding:8px 20px">
      <div class="queue-track-cover">
        ${coverUrl
          ? `<img src="${coverUrl}" alt="cover" />`
          : `<svg viewBox="0 0 24 24" fill="none"><defs><linearGradient id="qg${track.id}" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="24" height="24" fill="url(#qg${track.id})"/><circle cx="12" cy="12" r="4" fill="rgba(255,255,255,0.3)"/></svg>`
        }
      </div>
      <div class="queue-track-info">
        <div class="queue-track-title" style="${isCurrent ? 'color:var(--accent-light)' : ''}">${track.title}</div>
        <div class="queue-track-artist">${track.artist}</div>
      </div>
      <div class="queue-track-dur">${formatTime(track.duration)}</div>
    </div>`;
}

function renderQueueTrackItemFs(track) {
  const gradIdx = (parseInt(track.id.replace(/\D/g,'')) || 0) % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[gradIdx];
  const coverUrl = coversMap[track.id] || track.coverUrl || null;
  return `
    <div class="queue-track-item" data-track-id="${track.id}">
      <div class="queue-track-cover">
        ${coverUrl
          ? `<img src="${coverUrl}" alt="cover" />`
          : `<svg viewBox="0 0 24 24" fill="none"><defs><linearGradient id="fqg${track.id}" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="24" height="24" fill="url(#fqg${track.id})"/><circle cx="12" cy="12" r="4" fill="rgba(255,255,255,0.3)"/></svg>`
        }
      </div>
      <div class="queue-track-info">
        <div class="queue-track-title">${track.title}</div>
        <div class="queue-track-artist">${track.artist}</div>
      </div>
      <div class="queue-track-dur">${formatTime(track.duration)}</div>
    </div>`;
}

/* ============================================================
   11. NAVIGATION
   ============================================================ */
function navigateTo(section) {
  if (state.currentSection === section) return;
  // Update history
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(section);
  state.historyIndex = state.history.length - 1;

  showSection(section);
}

function showSection(section) {
  state.currentSection = section;
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('section-' + section);
  if (el) el.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.section === section);
  });

  // Render section content
  if (section === 'home') renderHome();
  if (section === 'library') renderLibrary();
  if (section === 'liked') renderLikedSection();
  if (section === 'mymusic') renderMyMusic();
  if (section === 'settings') {} // static
}

// Nav items
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo(item.dataset.section);
  });
});

// Sidebar toggle
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (window.innerWidth <= 900) {
    const isOpen = sidebar.classList.toggle('mobile-open');
    if (overlay) overlay.classList.toggle('open', isOpen);
  } else {
    sidebar.classList.toggle('collapsed');
    if (sidebar.classList.contains('collapsed')) {
      document.body.style.gridTemplateColumns = '0 1fr';
    } else {
      document.body.style.gridTemplateColumns = 'var(--sidebar-w) 1fr';
    }
  }
}

document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);
if (document.getElementById('sidebarOverlay')) {
  document.getElementById('sidebarOverlay').addEventListener('click', toggleSidebar);
}

// Close sidebar on nav click (mobile)
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    if (window.innerWidth <= 900) {
      const sidebar = document.getElementById('sidebar');
      const overlay = document.getElementById('sidebarOverlay');
      sidebar.classList.remove('mobile-open');
      if (overlay) overlay.classList.remove('open');
    }
  });
});

// Back/Forward
document.getElementById('navBack').addEventListener('click', () => {
  if (state.historyIndex > 0) {
    state.historyIndex--;
    showSection(state.history[state.historyIndex]);
  }
});
document.getElementById('navForward').addEventListener('click', () => {
  if (state.historyIndex < state.history.length - 1) {
    state.historyIndex++;
    showSection(state.history[state.historyIndex]);
  }
});

// Playlist sidebar items
document.querySelectorAll('.playlist-item[data-playlist]').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const idx = +item.dataset.playlist;
    renderPlaylistView(idx);
  });
});

/* ============================================================
   12. RENDER FUNCTIONS
   ============================================================ */
function renderHome() {
  renderFeaturedCards();
  renderRecentCards();
  renderPopularTracks();
}

function renderFeaturedCards() {
  const el = document.getElementById('featuredCards');
  const featured = BUILT_IN_TRACKS.slice(0, 6);
  el.innerHTML = featured.map((t, i) => renderCard(t, i)).join('');
  el.querySelectorAll('.card').forEach((card, i) => {
    card.addEventListener('click', () => playTrack(featured[i], BUILT_IN_TRACKS));
  });
}

function renderRecentCards() {
  const el = document.getElementById('recentCards');
  if (!el) return;
  if (state.recentTracks.length > 0) {
    el.innerHTML = state.recentTracks.map((t, i) => renderCard(t, i)).join('');
    el.querySelectorAll('.card').forEach((card, i) => {
      card.addEventListener('click', () => playTrack(state.recentTracks[i], state.recentTracks));
    });
  } else {
    el.innerHTML = '<p class="placeholder-text" style="grid-column: 1/-1">Здесь появятся ваши последние треки</p>';
  }
}

function renderPopularTracks() {
  const el = document.getElementById('popularTracks');
  const tracks = BUILT_IN_TRACKS.slice(0, 8);
  el.innerHTML = tracks.map((t, i) => renderTrackItem(t, i, BUILT_IN_TRACKS)).join('');
  bindTrackListEvents(el, BUILT_IN_TRACKS);
}

function renderCard(track, idx) {
  const gradIdx = idx % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[gradIdx];
  const isLiked = state.likedIds.has(track.id);
  const isPlaying = state.currentTrack?.id === track.id;
  const coverUrl = coversMap[track.id] || track.coverUrl;
  const firstLetter = track.title ? track.title.charAt(0).toUpperCase() : '?';
  return `
    <div class="card" data-track-id="${track.id}">
      <div class="card-cover">
        ${coverUrl
          ? `<img src="${coverUrl}" alt="cover" />`
          : `<svg viewBox="0 0 100 100" fill="none"><defs><linearGradient id="crd${track.id}" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="100" height="100" fill="url(#crd${track.id})"/><text x="50" y="60" text-anchor="middle" fill="white" font-size="40" font-weight="900" style="font-family: 'Gogh', sans-serif;">${firstLetter}</text></svg>`
        }
        <div class="card-play-overlay">
          <svg viewBox="0 0 24 24"><polygon points="10 8 16 12 10 16 10 8" fill="white"/></svg>
        </div>
      </div>
      <div class="card-title">${track.title}</div>
      <div class="card-sub">${track.artist}</div>
    </div>`;
}

function renderTrackItem(track, idx, queueList) {
  const isPlaying = state.currentTrack?.id === track.id && state.isPlaying;
  const isLiked = state.likedIds.has(track.id);
  const gradIdx = idx % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[gradIdx];
  const coverUrl = coversMap[track.id] || track.coverUrl || null;
  const firstLetter = track.title ? track.title.charAt(0).toUpperCase() : '?';
  return `
    <div class="track-item ${state.currentTrack?.id === track.id ? 'playing' : ''}" data-track-id="${track.id}">
      <div class="track-num">
        ${isPlaying
          ? `<div class="eq-bars"><div class="eq-bar"></div><div class="eq-bar"></div><div class="eq-bar"></div></div>`
          : (idx + 1)
        }
      </div>
      <div class="track-cover-sm">
        ${coverUrl
          ? `<img src="${coverUrl}" alt="cover" />`
          : `<svg viewBox="0 0 40 40" fill="none"><defs><linearGradient id="trc${track.id}" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="40" height="40" fill="url(#trc${track.id})"/><text x="20" y="25" text-anchor="middle" fill="white" font-size="18" font-weight="900" style="font-family: 'Gogh', sans-serif;">${firstLetter}</text></svg>`
        }
      </div>
      <div class="track-info">
        <div class="track-title">${track.title}</div>
        <div class="track-artist">${track.artist}</div>
      </div>
      <button class="track-like-btn ${isLiked ? 'liked' : ''}" data-like-id="${track.id}">
        <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
      </button>
      <div class="track-duration">${formatTime(track.duration)}</div>
    </div>`;
}

function bindTrackListEvents(container, queueList) {
  container.querySelectorAll('.track-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (e.target.closest('.track-like-btn')) return;
      const id = item.dataset.trackId;
      const track = findTrackById(id);
      if (track) playTrack(track, queueList);
    });
  });
  container.querySelectorAll('.track-like-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.likeId;
      const track = findTrackById(id);
      if (track) toggleLike(track);
      // Re-render
      const parent = btn.closest('.track-list') || btn.closest('.section');
      if (parent) {
        const section = state.currentSection;
        if (section === 'home') renderHome();
        else if (section === 'liked') renderLikedSection();
        else if (section === 'mymusic') renderMyMusic();
      }
    });
  });
}

function renderLikedSection() {
  const el = document.getElementById('likedTracks');
  const countEl = document.getElementById('likedCount');
  const allTracks = [...BUILT_IN_TRACKS, ...state.myTracks];
  const liked = allTracks.filter(t => state.likedIds.has(t.id));
  countEl.textContent = `${liked.length} ${pluralTracks(liked.length)}`;
  if (!liked.length) {
    el.innerHTML = '<p class="placeholder-text">Здесь появятся треки, которые вам понравятся</p>';
    return;
  }
  el.innerHTML = liked.map((t, i) => renderTrackItem(t, i, liked)).join('');
  bindTrackListEvents(el, liked);
}

function renderLibrary() {
  // Playlists
  const plEl = document.getElementById('libraryPlaylists');
  plEl.innerHTML = PLAYLISTS.map((pl, i) => `
    <div class="card playlist-card" data-playlist-idx="${i}">
      <div class="card-cover">
        <svg viewBox="0 0 100 100" fill="none">
          <defs><linearGradient id="plg${i}" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${COVER_GRADIENTS[i % COVER_GRADIENTS.length][0]}"/>
            <stop offset="100%" stop-color="${COVER_GRADIENTS[i % COVER_GRADIENTS.length][1]}"/>
          </linearGradient></defs>
          <rect width="100" height="100" fill="url(#plg${i})"/>
          <path d="M35 40h30M35 50h30M35 60h20" stroke="rgba(255,255,255,0.6)" stroke-width="3" stroke-linecap="round"/>
        </svg>
        <div class="card-play-overlay">
          <svg viewBox="0 0 24 24"><polygon points="10 8 16 12 10 16 10 8" fill="white"/></svg>
        </div>
        <button class="playlist-delete-btn" data-playlist-idx="${i}" title="Удалить плейлист">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="card-title">${pl.name}</div>
      <div class="card-sub">${pl.tracks.length} треков</div>
    </div>`).join('');
  plEl.querySelectorAll('.playlist-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.playlist-delete-btn')) return;
      const idx = +card.dataset.playlistIdx;
      renderPlaylistView(idx);
    });
  });
  plEl.querySelectorAll('.playlist-delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = +btn.dataset.playlistIdx;
      showPlaylistDeleteConfirm(idx);
    });
  });

  // Albums (use built-in tracks grouped by album)
  const albums = {};
  BUILT_IN_TRACKS.forEach(t => {
    if (!albums[t.album]) albums[t.album] = { name: t.album, artist: t.artist, tracks: [] };
    albums[t.album].tracks.push(t);
  });
  const albEl = document.getElementById('libraryAlbums');
  albEl.innerHTML = Object.values(albums).map((al, i) => `
    <div class="card">
      <div class="card-cover">
        <svg viewBox="0 0 100 100" fill="none">
          <defs><linearGradient id="alg${i}" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${COVER_GRADIENTS[(i+3) % COVER_GRADIENTS.length][0]}"/>
            <stop offset="100%" stop-color="${COVER_GRADIENTS[(i+3) % COVER_GRADIENTS.length][1]}"/>
          </linearGradient></defs>
          <rect width="100" height="100" fill="url(#alg${i})"/>
          <circle cx="50" cy="50" r="25" fill="rgba(255,255,255,0.1)"/>
          <circle cx="50" cy="50" r="10" fill="rgba(255,255,255,0.2)"/>
        </svg>
        <div class="card-play-overlay">
          <svg viewBox="0 0 24 24"><polygon points="10 8 16 12 10 16 10 8" fill="white"/></svg>
        </div>
      </div>
      <div class="card-title">${al.name}</div>
      <div class="card-sub">${al.artist}</div>
    </div>`).join('');

  // Artists
  const artists = {};
  BUILT_IN_TRACKS.forEach(t => {
    if (!artists[t.artist]) artists[t.artist] = { name: t.artist, tracks: [] };
    artists[t.artist].tracks.push(t);
  });
  const artEl = document.getElementById('libraryArtists');
  artEl.innerHTML = Object.values(artists).map((ar, i) => `
    <div class="card">
      <div class="card-cover" style="border-radius:50%">
        <svg viewBox="0 0 100 100" fill="none" style="border-radius:50%">
          <defs><linearGradient id="arg${i}" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${COVER_GRADIENTS[(i+6) % COVER_GRADIENTS.length][0]}"/>
            <stop offset="100%" stop-color="${COVER_GRADIENTS[(i+6) % COVER_GRADIENTS.length][1]}"/>
          </linearGradient></defs>
          <circle cx="50" cy="50" r="50" fill="url(#arg${i})"/>
          <circle cx="50" cy="35" r="14" fill="rgba(255,255,255,0.2)"/>
          <path d="M20 80 Q50 60 80 80" fill="rgba(255,255,255,0.15)"/>
        </svg>
        <div class="card-play-overlay">
          <svg viewBox="0 0 24 24"><polygon points="10 8 16 12 10 16 10 8" fill="white"/></svg>
        </div>
      </div>
      <div class="card-title">${ar.name}</div>
      <div class="card-sub">${ar.tracks.length} треков</div>
    </div>`).join('');

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab)?.classList.add('active');
    });
  });
}

function renderPlaylistView(idx) {
  const pl = PLAYLISTS[idx];
  if (!pl) return;
  const allTracks = [...BUILT_IN_TRACKS, ...state.myTracks];
  const tracks = pl.tracks.map(id => allTracks.find(t => t.id === id)).filter(Boolean);
  navigateTo('library');
  setTimeout(() => {
    const section = document.getElementById('section-library');
    section.innerHTML = `
      <div style="display:flex;align-items:flex-end;gap:24px;padding:24px 0 32px;margin-bottom:24px;background:linear-gradient(to bottom,rgba(168,85,247,0.15),transparent);border-radius:12px">
        <div style="width:160px;height:160px;border-radius:12px;background:linear-gradient(135deg,var(--accent),var(--accent-dark));display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 16px 48px var(--accent-glow)">
          <svg viewBox="0 0 60 60" fill="none" width="60" height="60"><path d="M15 20h30M15 30h30M15 40h20" stroke="rgba(255,255,255,0.8)" stroke-width="3" stroke-linecap="round"/></svg>
        </div>
        <div>
          <span style="font-size:0.75rem;font-weight:700;letter-spacing:1.5px;color:var(--text-secondary);text-transform:uppercase">Плейлист</span>
          <h1 style="font-size:2.2rem;font-weight:900;margin:8px 0 4px">${pl.name}</h1>
          <p style="color:var(--text-secondary)">${tracks.length} ${pluralTracks(tracks.length)}</p>
          <button class="btn-add-tracks-to-playlist" data-playlist-idx="${idx}" style="margin-top:12px;padding:8px 20px;border-radius:24px;background:var(--accent);border:none;color:white;font-family:inherit;font-size:0.88rem;cursor:pointer;">+ Добавить треки</button>
        </div>
      </div>
      <div class="track-list" id="playlistTracks">
        ${tracks.length ? tracks.map((t, i) => renderTrackItemInPlaylist(t, i, tracks, idx)).join('') : '<p class="placeholder-text">Плейлист пуст. Нажмите «Добавить треки» чтобы наполнить плейлист</p>'}
      </div>`;
    if (tracks.length) {
      const ptEl = document.getElementById('playlistTracks');
      bindTrackListEvents(ptEl, tracks);
      ptEl.querySelectorAll('.playlist-remove-track-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const tid = btn.dataset.trackId;
          const pidx = +btn.dataset.playlistIdx;
          removeTrackFromPlaylist(pidx, tid);
        });
      });
    }
    const addBtn = section.querySelector('.btn-add-tracks-to-playlist');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        showAddTracksModal(idx);
      });
    }
  }, 100);
}

function renderTrackItemInPlaylist(track, idx, queueList, playlistIdx) {
  const isPlaying = state.currentTrack?.id === track.id && state.isPlaying;
  const isLiked = state.likedIds.has(track.id);
  const gradIdx = idx % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[gradIdx];
  const coverUrl = coversMap[track.id] || track.coverUrl || null;
  const firstLetter = track.title ? track.title.charAt(0).toUpperCase() : '?';
  return `
    <div class="track-item ${state.currentTrack?.id === track.id ? 'playing' : ''}" data-track-id="${track.id}">
      <div class="track-num">
        ${isPlaying
          ? `<div class="eq-bars"><div class="eq-bar"></div><div class="eq-bar"></div><div class="eq-bar"></div></div>`
          : (idx + 1)
        }
      </div>
      <div class="track-cover-sm">
        ${coverUrl
          ? `<img src="${coverUrl}" alt="cover" />`
          : `<svg viewBox="0 0 40 40" fill="none"><defs><linearGradient id="trc${track.id}" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="40" height="40" fill="url(#trc${track.id})"/><text x="20" y="25" text-anchor="middle" fill="white" font-size="18" font-weight="900" style="font-family: 'Gogh', sans-serif;">${firstLetter}</text></svg>`
        }
      </div>
      <div class="track-info">
        <div class="track-title">${track.title}</div>
        <div class="track-artist">${track.artist}</div>
      </div>
      <button class="track-like-btn ${isLiked ? 'liked' : ''}" data-like-id="${track.id}">
        <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
      </button>
      <button class="playlist-remove-track-btn" data-track-id="${track.id}" data-playlist-idx="${playlistIdx}" title="Убрать из плейлиста">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <div class="track-duration">${formatTime(track.duration)}</div>
    </div>`;
}

function removeTrackFromPlaylist(playlistIdx, trackId) {
  const pl = PLAYLISTS[playlistIdx];
  if (!pl) return;
  pl.tracks = pl.tracks.filter(id => id !== trackId);
  savePlaylists();
  renderSidebarPlaylists();
  renderPlaylistView(playlistIdx);
  showToast('Трек удалён из плейлиста');
}

function showAddTracksModal(playlistIdx) {
  const modal = document.getElementById('addTracksModal');
  if (!modal) return;
  modal.dataset.playlistIdx = playlistIdx;
  const pl = PLAYLISTS[playlistIdx];
  const allTracks = [...BUILT_IN_TRACKS, ...state.myTracks];
  const listEl = document.getElementById('addTracksList');
  if (!allTracks.length) {
    listEl.innerHTML = '<p class="placeholder-text">Нет доступных треков</p>';
  } else {
    listEl.innerHTML = allTracks.map((t, i) => {
      const inPlaylist = pl.tracks.includes(t.id);
      return `<div class="add-track-item ${inPlaylist ? 'in-playlist' : ''}" data-track-id="${t.id}">
        <div class="add-track-info">
          <div class="add-track-title">${t.title}</div>
          <div class="add-track-artist">${t.artist}</div>
        </div>
        <button class="add-track-toggle-btn" data-track-id="${t.id}">
          ${inPlaylist
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`
          }
        </button>
      </div>`;
    }).join('');
    listEl.querySelectorAll('.add-track-toggle-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.trackId;
        const pidx = +modal.dataset.playlistIdx;
        const pl2 = PLAYLISTS[pidx];
        if (!pl2) return;
        if (pl2.tracks.includes(tid)) {
          pl2.tracks = pl2.tracks.filter(id => id !== tid);
          showToast('Убрано из плейлиста');
        } else {
          pl2.tracks.push(tid);
          showToast('Добавлено в плейлист');
        }
        savePlaylists();
        renderSidebarPlaylists();
        // Обновляем вид кнопки
        const inPl = pl2.tracks.includes(tid);
        btn.innerHTML = inPl
          ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`
          : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        btn.closest('.add-track-item').classList.toggle('in-playlist', inPl);
      });
    });
  }
  modal.classList.add('open');
}

function showPlaylistDeleteConfirm(idx) {
  const modal = document.getElementById('playlistDeleteModal');
  if (!modal) return;
  const pl = PLAYLISTS[idx];
  if (!pl) return;
  const nameEl = document.getElementById('deletePlaylistName');
  if (nameEl) nameEl.textContent = `«${pl.name}»`;
  modal.dataset.playlistIdx = idx;
  modal.classList.add('open');
}

function confirmDeletePlaylist() {
  const modal = document.getElementById('playlistDeleteModal');
  const idx = +modal.dataset.playlistIdx;
  modal.classList.remove('open');
  if (isNaN(idx)) return;
  PLAYLISTS.splice(idx, 1);
  savePlaylists();
  renderSidebarPlaylists();
  renderLibrary();
  showToast('Плейлист удалён');
}

function showCreatePlaylistModal() {
  const modal = document.getElementById('createPlaylistModal');
  if (!modal) return;
  const input = document.getElementById('newPlaylistName');
  if (input) input.value = '';
  modal.classList.add('open');
  setTimeout(() => input && input.focus(), 100);
}

function confirmCreatePlaylist() {
  const modal = document.getElementById('createPlaylistModal');
  const input = document.getElementById('newPlaylistName');
  const name = input ? input.value.trim() : '';
  if (!name) { showToast('Введите название плейлиста'); return; }
  modal.classList.remove('open');
  const newId = Date.now();
  PLAYLISTS.push({ id: newId, name, tracks: [] });
  savePlaylists();
  renderSidebarPlaylists();
  renderLibrary();
  showToast(`Плейлист «${name}» создан`);
}

function renderSidebarPlaylists() {
  const container = document.getElementById('sidebarPlaylists');
  if (!container) return;
  container.innerHTML = PLAYLISTS.map((pl, i) => `
    <a href="#" class="playlist-item" data-playlist="${i}">${pl.name}</a>
  `).join('');
  container.querySelectorAll('.playlist-item[data-playlist]').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const idx = +item.dataset.playlist;
      renderPlaylistView(idx);
    });
  });
}

function renderMyMusic() {
  const el = document.getElementById('myMusicTracks');
  if (!state.myTracks.length) {
    el.innerHTML = '<p class="placeholder-text">Загрузите свои треки выше</p>';
    return;
  }
  el.innerHTML = state.myTracks.map((t, i) => renderTrackItemWithDelete(t, i, state.myTracks)).join('');
  bindTrackListEvents(el, state.myTracks);
  bindDeleteTrackEvents(el);
  // Update "Моя подборка" playlist
  const myPlaylist = PLAYLISTS.find(p => p.id === 3);
  if (myPlaylist) myPlaylist.tracks = state.myTracks.map(t => t.id);
  savePlaylists();
}

function renderTrackItemWithDelete(track, idx, queueList) {
  const isPlaying = state.currentTrack?.id === track.id && state.isPlaying;
  const isLiked = state.likedIds.has(track.id);
  const gradIdx = idx % COVER_GRADIENTS.length;
  const [c1, c2] = COVER_GRADIENTS[gradIdx];
  const coverUrl = coversMap[track.id] || track.coverUrl || null;
  const firstLetter = track.title ? track.title.charAt(0).toUpperCase() : '?';
  return `
    <div class="track-item ${state.currentTrack?.id === track.id ? 'playing' : ''}" data-track-id="${track.id}">
      <div class="track-num">
        ${isPlaying
          ? `<div class="eq-bars"><div class="eq-bar"></div><div class="eq-bar"></div><div class="eq-bar"></div></div>`
          : (idx + 1)
        }
      </div>
      <div class="track-cover-sm">
        ${coverUrl
          ? `<img src="${coverUrl}" alt="cover" />`
          : `<svg viewBox="0 0 40 40" fill="none"><defs><linearGradient id="trc${track.id}" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="40" height="40" fill="url(#trc${track.id})"/><text x="20" y="25" text-anchor="middle" fill="white" font-size="18" font-weight="900" style="font-family: 'Gogh', sans-serif;">${firstLetter}</text></svg>`
        }
      </div>
      <div class="track-info">
        <div class="track-title">${track.title}</div>
        <div class="track-artist">${track.artist}</div>
      </div>
      <button class="track-like-btn ${isLiked ? 'liked' : ''}" data-like-id="${track.id}">
        <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
      </button>
      <button class="track-edit-btn" data-edit-id="${track.id}" title="Редактировать" style="background:none; border:none; cursor:pointer; color:var(--text-muted); padding:4px; display:flex; align-items:center; justify-content:center;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px;"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      </button>
      <button class="track-delete-btn" data-delete-id="${track.id}" title="Удалить трек">
        <svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
      </button>
      <div class="track-duration">${formatTime(track.duration)}</div>
    </div>`;
}

function bindDeleteTrackEvents(container) {
  container.querySelectorAll('.track-delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.deleteId;
      const track = findTrackById(id);
      if (!track) return;
      showDeleteConfirm(track);
    });
  });
  // Bind edit buttons
  container.querySelectorAll('.track-edit-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.editId;
      const track = findTrackById(id);
      if (!track) return;
      showEditTrack(track);
    });
  });
}

function showDeleteConfirm(track) {
  const modal = document.getElementById('deleteConfirmModal');
  const nameEl = document.getElementById('deleteTrackName');
  if (nameEl) nameEl.textContent = `"${track.title}" — ${track.artist}`;
  modal.classList.add('open');
  modal.dataset.trackId = track.id;
}

function showEditTrack(track) {
  const modal = document.getElementById('editTrackModal');
  document.getElementById('editTrackTitle').value = track.title || '';
  document.getElementById('editTrackArtist').value = track.artist || '';
  document.getElementById('editTrackLyrics').value = track.lyrics || '';
  modal.classList.add('open');
  modal.dataset.trackId = track.id;
}

document.getElementById('saveTrackEditBtn').addEventListener('click', () => {
  const modal = document.getElementById('editTrackModal');
  const id = modal.dataset.trackId;
  if (!id) return;
  const track = findTrackById(id);
  if (!track) return;
  track.title = document.getElementById('editTrackTitle').value || track.title;
  track.artist = document.getElementById('editTrackArtist').value || track.artist;
  track.lyrics = document.getElementById('editTrackLyrics').value || null;
  // Save to IndexedDB
  if (track._file) {
    dbSaveTrack(track, track._file).catch(() => {});
  }
  modal.classList.remove('open');
  renderMyMusic();
  updatePlayerUI(track);
  showToast('Трек обновлён');
});

function confirmDeleteTrack() {
  const modal = document.getElementById('deleteConfirmModal');
  const id = modal.dataset.trackId;
  modal.classList.remove('open');
  if (!id) return;
  // Удаляем из списка
  const idx = state.myTracks.findIndex(t => t.id === id);
  if (idx !== -1) {
    const track = state.myTracks[idx];
    // Если играет сейчас — останавливаем
    if (state.currentTrack?.id === id) {
      audio.pause();
      state.isPlaying = false;
      stopDemoPlayback();
      updatePlayButtons(false);
      state.currentTrack = null;
      state.currentIndex = -1;
    }
    // Удаляем из плейлистов
    PLAYLISTS.forEach(pl => {
      pl.tracks = pl.tracks.filter(tid => tid !== id);
    });
    // Удаляем из лайков
    state.likedIds.delete(id);
    state.myTracks.splice(idx, 1);
    state.queue = [...BUILT_IN_TRACKS, ...state.myTracks];
    // Удаляем из IndexedDB
    dbDeleteTrack(id).catch(() => {});
    saveLikes();
    savePlaylists();
    renderMyMusic();
    renderSidebarPlaylists();
    showToast('Трек удалён');
  }
}

function updateTrackHighlight() {
  document.querySelectorAll('.track-item').forEach(item => {
    const id = item.dataset.trackId;
    item.classList.toggle('playing', id === state.currentTrack?.id);
    const likeBtn = item.querySelector('.track-like-btn');
    if (likeBtn) likeBtn.classList.toggle('liked', state.likedIds.has(id));
  });
}

function findTrackById(id) {
  return [...BUILT_IN_TRACKS, ...state.myTracks].find(t => t.id === id);
}

function pluralTracks(n) {
  if (n % 10 === 1 && n % 100 !== 11) return 'трек';
  if ([2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100)) return 'трека';
  return 'треков';
}

/* ============================================================
   13. SEARCH
   ============================================================ */
function handleSearch(e) {
  const q = e.target.value.trim().toLowerCase();
  const searchInput = document.getElementById('searchInput');
  const mobileSearchInput = document.getElementById('mobileSearchInput');

  if (e.target === searchInput && mobileSearchInput) mobileSearchInput.value = e.target.value;
  if (e.target === mobileSearchInput && searchInput) searchInput.value = e.target.value;

  if (!q) {
    document.getElementById('searchResults').innerHTML = '<p class="placeholder-text">Начните вводить название трека или исполнителя...</p>';
    return;
  }
  navigateTo('search');
  const all = [...BUILT_IN_TRACKS, ...state.myTracks];
  const results = all.filter(t =>
    t.title.toLowerCase().includes(q) ||
    t.artist.toLowerCase().includes(q) ||
    t.album.toLowerCase().includes(q)
  );
  const el = document.getElementById('searchResults');
  if (!results.length) {
    el.innerHTML = '<p class="placeholder-text">Ничего не найдено</p>';
    return;
  }
  el.innerHTML = `<div class="track-list">${results.map((t, i) => renderTrackItem(t, i, results)).join('')}</div>`;
  bindTrackListEvents(el.querySelector('.track-list'), results);
}

document.getElementById('searchInput').addEventListener('input', handleSearch);
const mobileSearchInput = document.getElementById('mobileSearchInput');
if (mobileSearchInput) mobileSearchInput.addEventListener('input', handleSearch);

/* ============================================================
   13.5 EQUALIZER UI
   ============================================================ */
const eqBtn = document.getElementById('eqBtn');
const eqPanel = document.getElementById('eqPanel');
const eqClose = document.getElementById('eqClose');
const eqSlidersContainer = document.getElementById('eqSliders');
let eqBtnMobile = null; // Will be set after DOM is ready

eqBtn.addEventListener('click', () => {
  eqPanel.classList.toggle('open');
  if (eqPanel.classList.contains('open')) {
    document.getElementById('queuePanel').classList.remove('open');
    renderEqSliders();
  }
});

eqClose.addEventListener('click', () => eqPanel.classList.remove('open'));

// Mobile eq button support
setTimeout(() => {
  eqBtnMobile = document.getElementById('eqBtnMobile');
  if (eqBtnMobile) {
    eqBtnMobile.addEventListener('click', () => {
      eqPanel.classList.toggle('open');
      if (eqPanel.classList.contains('open')) {
        document.getElementById('queuePanel').classList.remove('open');
        renderEqSliders();
      }
    });
  }
  updateEqButtonVisibility();
}, 100);

function updateEqButtonVisibility() {
  const isMobile = window.innerWidth <= 900;
  if (eqBtn) eqBtn.style.display = isMobile ? 'none' : 'flex';
  if (eqBtnMobile) eqBtnMobile.style.display = isMobile ? 'flex' : 'none';
}

window.addEventListener('resize', updateEqButtonVisibility);

// Close when clicking outside
document.addEventListener('mousedown', (e) => {
  if (eqPanel.classList.contains('open') && !eqPanel.contains(e.target) && !eqBtn.contains(e.target) && (!eqBtnMobile || !eqBtnMobile.contains(e.target))) {
    eqPanel.classList.remove('open');
  }
});

function renderEqSliders() {
  const frequencies = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
  eqSlidersContainer.innerHTML = state.eq.values.map((val, i) => `
    <div class="eq-slider-item">
      <div class="eq-slider-labels">
        <span>${frequencies[i]}Hz</span>
        <span>${val > 0 ? '+' : ''}${val}dB</span>
      </div>
      <input type="range" class="eq-slider-input" min="-12" max="12" step="1" value="${val}" data-index="${i}" />
    </div>
  `).join('');

  eqSlidersContainer.querySelectorAll('.eq-slider-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.index);
      const val = parseInt(e.target.value);
      state.eq.values[idx] = val;
      if (equalizerFilters[idx]) {
        equalizerFilters[idx].gain.value = val;
      }
      e.target.parentElement.querySelector('.eq-slider-labels span:last-child').textContent = (val > 0 ? '+' : '') + val + 'dB';
      // Reset preset highlight
      document.querySelectorAll('.eq-preset-btn').forEach(b => b.classList.remove('active'));
    });
  });
}

document.querySelectorAll('.eq-preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const presetName = btn.dataset.preset;
    const presetValues = state.eq.presets[presetName];
    state.eq.values = [...presetValues];
    
    document.querySelectorAll('.eq-preset-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    state.eq.values.forEach((val, i) => {
      if (equalizerFilters[i]) equalizerFilters[i].gain.value = val;
    });
    renderEqSliders();
  });
});

/* ============================================================
   13.6 LYRICS UI
   ============================================================ */
const playerLyricsBtn = document.getElementById('playerLyricsBtn');
const fsLyricsBtn = document.getElementById('fsLyricsBtn');
const lyricsPanel = document.getElementById('lyricsPanel');
const lyricsClose = document.getElementById('lyricsClose');
const lyricsContent = document.getElementById('lyricsContent');

function toggleLyrics() {
  const fsPlayer = document.getElementById('fullscreenPlayer');
  const isFullscreen = fsPlayer.classList.contains('open');

  if (isFullscreen) {
    // Фуллскрин режим: обложка уходит влево, справа появляется текст
    const isOpen = fsPlayer.classList.toggle('lyrics-open');
    if (fsLyricsBtn) fsLyricsBtn.classList.toggle('active', isOpen);
    if (isOpen) updateFsLyricsPanel();
  } else {
    // Обычный режим: боковая панель
    lyricsPanel.classList.toggle('open');
    if (lyricsPanel.classList.contains('open')) {
      document.getElementById('queuePanel').classList.remove('open');
      document.getElementById('eqPanel').classList.remove('open');
      updateLyricsUI();
    }
  }
}

playerLyricsBtn.addEventListener('click', toggleLyrics);
if (fsLyricsBtn) fsLyricsBtn.addEventListener('click', toggleLyrics);
lyricsClose.addEventListener('click', () => lyricsPanel.classList.remove('open'));

// Close when clicking outside
document.addEventListener('mousedown', (e) => {
  if (lyricsPanel.classList.contains('open') && 
      !lyricsPanel.contains(e.target) && 
      !playerLyricsBtn.contains(e.target) && 
      (fsLyricsBtn ? !fsLyricsBtn.contains(e.target) : true)) {
    lyricsPanel.classList.remove('open');
  }
});

function updateLyricsUI() {
  if (!state.currentTrack) return;
  const track = state.currentTrack;
  if (track.lyrics) {
    lyricsContent.innerHTML = track.lyrics;
    lyricsContent.classList.remove('placeholder-text');
  } else {
    lyricsContent.innerHTML = '<p class="placeholder-text">Текст для этого трека отсутствует</p>';
  }
}

function updateFsLyricsPanel() {
  const track = state.currentTrack;
  const titleEl = document.getElementById('fsLyricsPanelTitle');
  const artistEl = document.getElementById('fsLyricsPanelArtist');
  const textEl = document.getElementById('fsLyricsPanelText');
  if (!track) {
    if (titleEl) titleEl.textContent = 'Выберите трек';
    if (artistEl) artistEl.textContent = '';
    if (textEl) textEl.innerHTML = '<p class="fs-lyrics-placeholder">Текст песни отсутствует</p>';
    return;
  }
  if (titleEl) titleEl.textContent = track.title;
  if (artistEl) artistEl.textContent = track.artist;
  if (textEl) {
    if (track.lyrics) {
      textEl.innerHTML = `<div class="fs-lyrics-text">${track.lyrics}</div>`;
    } else {
      textEl.innerHTML = '<p class="fs-lyrics-placeholder">Текст песни отсутствует</p>';
    }
  }
  // Синхронизируем прогресс бар
  syncFsLyricsProgress();
}

function syncFsLyricsProgress() {
  const fillEl = document.getElementById('fsLyricsProgressFill');
  const thumbEl = document.getElementById('fsLyricsProgressThumb');
  const curEl = document.getElementById('fsLyricsCurrentTime');
  const totEl = document.getElementById('fsLyricsTotalTime');
  if (!fillEl) return;

  let cur = 0, dur = 0;
  if (state.currentTrack?.src && audio.duration) {
    cur = audio.currentTime;
    dur = audio.duration;
  } else {
    cur = demoTime;
    dur = state.currentTrack?.duration || 0;
  }
  const pct = dur > 0 ? (cur / dur) * 100 : 0;
  if (fillEl) fillEl.style.width = pct + '%';
  if (thumbEl) thumbEl.style.left = pct + '%';
  if (curEl) curEl.textContent = formatTime(cur);
  if (totEl) totEl.textContent = formatTime(dur);
}

// Прогресс-бар в lyrics panel фуллскрина - инициализируется после setupProgressDrag

/* ============================================================
   14. FILE UPLOAD (My Music)
   ============================================================ */
const fileInput = document.getElementById('fileInput');
const uploadZone = document.getElementById('uploadZone');

fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

uploadZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadZone.classList.add('drag-over');
});
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadZone.classList.remove('drag-over');
  handleFiles(e.dataTransfer.files);
});

function handleFiles(files) {
  const AUDIO_EXTS = /\.(mp3|ogg|wav|flac|aac|m4a|opus|wma|webm)$/i;
  let added = 0;
  Array.from(files).forEach(file => {
    // Accept by MIME type or by file extension (some browsers report empty MIME for certain formats)
    const isAudio = file.type.startsWith('audio/') || AUDIO_EXTS.test(file.name);
    if (!isAudio) return;
    const url = URL.createObjectURL(file);
    const id = 'my_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    const track = {
      id, title: file.name.replace(/\.[^.]+$/, ''), artist: 'Неизвестный исполнитель',
      album: 'Моя музыка', duration: 0, src: url, cover: null, coverUrl: null, genre: 'Unknown', year: new Date().getFullYear(),
      _file: file,
    };
    // Get duration asynchronously
    const tmpAudio = new Audio();
    tmpAudio.preload = 'metadata';
    tmpAudio.addEventListener('loadedmetadata', () => {
      track.duration = tmpAudio.duration || 0;
      // Сохраняем в IndexedDB после получения длительности
      dbSaveTrack(track, file).catch(() => {});
      renderMyMusic();
    });
    tmpAudio.src = url;
    state.myTracks.push(track);
    state.queue = [...BUILT_IN_TRACKS, ...state.myTracks];
    added++;
  });
  if (added > 0) {
    renderMyMusic();
    showToast(`Добавлено ${added} ${pluralTracks(added)}`);
  } else {
    showToast('Не найдено аудиофайлов');
  }
}

// Add cover image upload to edit modal
const editTrackCoverInput = document.createElement('input');
editTrackCoverInput.type = 'file';
editTrackCoverInput.id = 'editTrackCoverInput';
editTrackCoverInput.accept = 'image/*';
editTrackCoverInput.hidden = true;

const editTrackCoverBtn = document.createElement('button');
editTrackCoverBtn.textContent = 'Загрузить обложку';
editTrackCoverBtn.style.cssText = 'padding:6px 12px;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--text-secondary);font-family:inherit;font-size:0.85rem;cursor:pointer;transition:all var(--transition);margin-top:8px;';
editTrackCoverBtn.addEventListener('click', () => editTrackCoverInput.click());

const editTrackModal = document.getElementById('editTrackModal');
if (editTrackModal) {
  const formGroup = document.createElement('div');
  formGroup.className = 'form-group';
  formGroup.style.cssText = 'margin-top:12px;';
  formGroup.innerHTML = '<label>Обложка трека</label>';
  formGroup.appendChild(editTrackCoverBtn);
  const modalBody = editTrackModal.querySelector('.modal-body');
  if (modalBody) {
    modalBody.insertBefore(formGroup, modalBody.querySelector('.modal-footer'));
  }
}

editTrackCoverInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file || !file.type.startsWith('image/')) return;
  const modal = document.getElementById('editTrackModal');
  const id = modal.dataset.trackId;
  if (!id) return;
  const track = findTrackById(id);
  if (!track) return;
  const url = URL.createObjectURL(file);
  track.coverUrl = url;
  // Save to IndexedDB
  if (track._file) {
    dbSaveTrack(track, track._file).catch(() => {});
  }
  showToast('Обложка обновлена');
  editTrackCoverInput.value = '';
});

/* ============================================================
   15. SLEEP TIMER
   ============================================================ */
document.getElementById('sleepTimerBtn').addEventListener('click', () => {
  document.getElementById('sleepModal').classList.add('open');
  updateSleepModalUI();
});
document.getElementById('sleepModalClose').addEventListener('click', () => {
  document.getElementById('sleepModal').classList.remove('open');
});
document.getElementById('sleepModal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('sleepModal')) {
    document.getElementById('sleepModal').classList.remove('open');
  }
});

document.querySelectorAll('.sleep-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    setSleepTimer(+btn.dataset.min);
    document.querySelectorAll('.sleep-preset').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

document.getElementById('sleepCustomBtn').addEventListener('click', () => {
  const val = +document.getElementById('sleepCustomInput').value;
  if (val > 0 && val <= 240) setSleepTimer(val);
});

document.getElementById('sleepCancelBtn').addEventListener('click', cancelSleepTimer);

function setSleepTimer(minutes) {
  cancelSleepTimer();
  state.sleepEndTime = Date.now() + minutes * 60 * 1000;
  state.sleepInterval = setInterval(updateSleepCountdown, 1000);
  updateSleepCountdown();
  updateSleepModalUI();
  showToast(`Таймер сна: ${minutes} мин`);
  // Update topbar icon
  document.getElementById('sleepTimerBtn').style.color = 'var(--accent-light)';
}

function cancelSleepTimer() {
  clearInterval(state.sleepInterval);
  state.sleepTimer = null;
  state.sleepEndTime = null;
  state.sleepInterval = null;
  document.getElementById('sleepTimerBtn').style.color = '';
  document.querySelectorAll('.sleep-preset').forEach(b => b.classList.remove('active'));
  updateSleepModalUI();
}

function updateSleepCountdown() {
  if (!state.sleepEndTime) return;
  const remaining = state.sleepEndTime - Date.now();
  if (remaining <= 0) {
    // Stop music
    audio.pause();
    state.isPlaying = false;
    stopDemoPlayback();
    updatePlayButtons(false);
    cancelSleepTimer();
    showToast('Таймер сна: музыка остановлена');
    return;
  }
  const m = Math.floor(remaining / 60000);
  const s = Math.floor((remaining % 60000) / 1000);
  const str = `${m}:${String(s).padStart(2, '0')}`;
  document.getElementById('sleepCountdown').textContent = str;
}

function updateSleepModalUI() {
  const activeEl = document.getElementById('sleepActive');
  if (state.sleepEndTime) {
    activeEl.style.display = 'block';
    updateSleepCountdown();
  } else {
    activeEl.style.display = 'none';
  }
}

/* ============================================================
   16. SETTINGS
   ============================================================ */
// Color theme
document.querySelectorAll('.color-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    const color = btn.dataset.color;
    document.documentElement.setAttribute('data-theme', color === 'purple' ? '' : color);
    document.querySelectorAll('.color-preset').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.settings.theme = color;
    saveSettings();
    showToast(`Тема изменена`);
  });
});

// Font size
const fontRange = document.getElementById('fontSizeRange');
const fontVal = document.getElementById('fontSizeVal');
fontRange.addEventListener('input', () => {
  const v = fontRange.value;
  document.documentElement.style.setProperty('--font-size', v + 'px');
  fontVal.textContent = v + 'px';
  state.settings.fontSize = +v;
  saveSettings();
});

// Compact mode
document.getElementById('compactMode').addEventListener('change', (e) => {
  document.body.classList.toggle('compact-mode', e.target.checked);
  state.settings.compact = e.target.checked;
  saveSettings();
  showToast(e.target.checked ? 'Компактный режим включён' : 'Компактный режим выключен');
});

// Animated background
document.getElementById('animBg').addEventListener('change', (e) => {
  window.setBgAnim(e.target.checked);
  state.settings.animBg = e.target.checked;
  saveSettings();
});

// Audio quality (cosmetic)
document.getElementById('audioQuality').addEventListener('change', (e) => {
  showToast(`Качество: ${e.target.options[e.target.selectedIndex].text}`);
});

// Crossfade (cosmetic)
document.getElementById('crossfade').addEventListener('change', (e) => {
  showToast(e.target.checked ? 'Плавный переход включён' : 'Плавный переход выключен');
  state.settings.crossfade = e.target.checked;
});

// Normalize volume
document.getElementById('normVolume').addEventListener('change', (e) => {
  state.settings.normVolume = e.target.checked;
});

// Audio quality
document.getElementById('audioQuality').addEventListener('change', (e) => {
  state.settings.audioQuality = e.target.value;
});

// Custom background image
const bgImageInput = document.getElementById('bgImageInput');
const resetBgBtn = document.getElementById('resetBgBtn');
const customBgImage = document.getElementById('customBgImage');

if (customBgImage) {
  bgImageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    customBgImage.src = url;
    customBgImage.classList.add('active');
    state.settings.bgImage = url;
    saveSettings();
    showToast('Фон изменён');
    // Reset input so same file can be selected again
    bgImageInput.value = '';
  });
}

if (resetBgBtn) {
  resetBgBtn.addEventListener('click', () => {
    customBgImage.classList.remove('active');
    customBgImage.src = '';
    if (bgImageInput) bgImageInput.value = '';
    state.settings.bgImage = null;
    saveSettings();
    showToast('Фон сброшен');
  });
}
/* ============================================================
   17. TOAST NOTIFICATION
   ============================================================ */
let toastTimeout;
function showToast(msg) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2500);
}

/* ============================================================
   18. KEYBOARD SHORTCUTS
   ============================================================ */
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  switch (e.code) {
    case 'Space':
      e.preventDefault();
      togglePlayPause();
      break;
    case 'ArrowRight':
      if (e.shiftKey) playNext();
      else {
        if (state.currentTrack?.src && audio.duration) audio.currentTime = Math.min(audio.currentTime + 5, audio.duration);
        else demoTime = Math.min(demoTime + 5, state.currentTrack?.duration || 0);
      }
      break;
    case 'ArrowLeft':
      if (e.shiftKey) playPrev();
      else {
        if (state.currentTrack?.src && audio.duration) audio.currentTime = Math.max(audio.currentTime - 5, 0);
        else demoTime = Math.max(demoTime - 5, 0);
      }
      break;
    case 'ArrowUp':
      e.preventDefault();
      setVolume(Math.min(100, state.volume * 100 + 5));
      break;
    case 'ArrowDown':
      e.preventDefault();
      setVolume(Math.max(0, state.volume * 100 - 5));
      break;
    case 'KeyM':
      toggleMute();
      break;
    case 'KeyF':
      if (document.getElementById('fullscreenPlayer').classList.contains('open')) closeFullscreen();
      else openFullscreen();
      break;
    case 'Escape':
      closeFullscreen();
      document.getElementById('queuePanel').classList.remove('open');
      document.getElementById('sleepModal').classList.remove('open');
      document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
      break;
  }
});

/* ============================================================
   21. iOS TOUCH & MOBILE OPTIMIZATION (FIXED)
   ============================================================ */

// Safe touch handling for iOS - doesn't interfere with inputs
document.addEventListener('touchstart', (e) => {
  const btn = e.target.closest('button, .icon-btn, .nav-item, .track-item, .card, label');
  if (btn && !btn.closest('input') && !btn.closest('textarea')) {
    btn.style.opacity = '0.7';
  }
}, { passive: true });

document.addEventListener('touchend', (e) => {
  const btn = e.target.closest('button, .icon-btn, .nav-item, .track-item, .card, label');
  if (btn && !btn.closest('input') && !btn.closest('textarea')) {
    btn.style.opacity = '1';
  }
}, { passive: true });

// Handle iOS notch and safe areas
function handleSafeArea() {
  const vh = window.innerHeight * 0.01;
  document.documentElement.style.setProperty('--vh', vh + 'px');
}

handleSafeArea();
window.addEventListener('resize', handleSafeArea);
window.addEventListener('orientationchange', () => {
  setTimeout(handleSafeArea, 100);
});

// Prevent pinch zoom
document.addEventListener('gesturestart', (e) => {
  e.preventDefault();
}, { passive: false });

// Disable context menu on long press (iOS)
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea')) {
    e.preventDefault();
  }
}, { passive: false });

/* ============================================================
   22. APP INIT
   ============================================================ */

// Закрытие модальных окон по клику на overlay
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
});

initApp();