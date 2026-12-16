(() => {
  'use strict';

  const STORAGE_KEY = 'cyberprime.save.v1';
  const STARTING_CREDITS = 25;
  const DAILY_REWARD = 20;
  const $ = (selector, root = document) => root.querySelector(selector);
  const state = loadState();
  let promos = [];
  let promosLoaded = false;
  let toastTimer;
  let installPrompt = null;
  const MUSIC_KEY = 'cyberprime.music.enabled.v1';
  let musicEnabled = localStorage.getItem(MUSIC_KEY) !== '0';
  let musicContext = null, musicMaster = null, musicTimer = null, musicNextBeat = 0, musicBeat = 0;
  const musicNote = midi => 440 * Math.pow(2, (midi - 69) / 12);
  function scheduleMusicBeat() {
    if (!musicContext || !musicMaster) return;
    const ctx = musicContext, t = musicNextBeat, beatLength = 60 / 82;
    const step = musicBeat % 16, bar = Math.floor(musicBeat / 16) % 4;
    const roots = [38, 34, 41, 36], root = roots[bar];
    const chordTones = [[0,7,10,14],[0,4,7,11],[0,4,7,14],[0,7,14,17]][bar];
    if (step === 0) chordTones.forEach((interval,index) => {
      const osc=ctx.createOscillator(), gain=ctx.createGain(), filter=ctx.createBiquadFilter();
      osc.type=index===0?'triangle':'sine'; osc.frequency.setValueAtTime(musicNote(root+12+interval),t);
      filter.type='lowpass'; filter.frequency.setValueAtTime(1250,t);
      gain.gain.setValueAtTime(0.0001,t); gain.gain.linearRampToValueAtTime(index===0?0.045:0.026,t+0.65);
      gain.gain.setValueAtTime(index===0?0.045:0.026,t+beatLength*2.8); gain.gain.exponentialRampToValueAtTime(0.0001,t+beatLength*3.9);
      osc.connect(filter); filter.connect(gain); gain.connect(musicMaster); osc.start(t); osc.stop(t+beatLength*4);
    });
    if (step % 4 === 0) {
      const bass=ctx.createOscillator(), gain=ctx.createGain(); bass.type='sine'; bass.frequency.setValueAtTime(musicNote(root),t);
      gain.gain.setValueAtTime(0.0001,t); gain.gain.linearRampToValueAtTime(0.12,t+0.035); gain.gain.exponentialRampToValueAtTime(0.0001,t+0.48);
      bass.connect(gain); gain.connect(musicMaster); bass.start(t); bass.stop(t+0.5);
    }
    if (step % 2 === 0) {
      const arp=[root+24,root+31,root+36,root+28][(musicBeat/2)%4|0];
      const osc=ctx.createOscillator(), gain=ctx.createGain(), filter=ctx.createBiquadFilter();
      osc.type='sine'; osc.frequency.setValueAtTime(musicNote(arp),t); filter.type='lowpass'; filter.frequency.setValueAtTime(2100,t);
      gain.gain.setValueAtTime(0.0001,t); gain.gain.linearRampToValueAtTime(0.055,t+0.025); gain.gain.exponentialRampToValueAtTime(0.0001,t+0.34);
      osc.connect(filter); filter.connect(gain); gain.connect(musicMaster); osc.start(t); osc.stop(t+0.36);
    }
    musicBeat++; musicNextBeat += beatLength;
  }
  async function startBackgroundMusic() {
    if (!musicEnabled) return; const AudioCtor=window.AudioContext||window.webkitAudioContext; if(!AudioCtor)return;
    try {
      if(!musicContext){musicContext=new AudioCtor();musicMaster=musicContext.createGain();musicMaster.gain.value=0;musicMaster.connect(musicContext.destination);}
      if(musicContext.state==='suspended') await musicContext.resume();
      musicMaster.gain.cancelScheduledValues(musicContext.currentTime); musicMaster.gain.setTargetAtTime(0.18,musicContext.currentTime,0.65);
      if(musicTimer)return; musicNextBeat=musicContext.currentTime+0.12; musicBeat=0;
      musicTimer=window.setInterval(()=>{if(!musicContext||musicContext.state!=='running')return;while(musicNextBeat<musicContext.currentTime+0.18)scheduleMusicBeat();},80);
    } catch(error){console.warn('CyberPrime: фоновая музыка недоступна.',error);}
  }
  function stopBackgroundMusic(){
    if(musicTimer)window.clearInterval(musicTimer);musicTimer=null;
    if(musicContext&&musicMaster){musicMaster.gain.cancelScheduledValues(musicContext.currentTime);musicMaster.gain.setTargetAtTime(0,musicContext.currentTime,0.18);}
  }
  function renderMusicButton(){
    const button=$('#music-toggle');if(!button)return;button.textContent=musicEnabled?'♫':'♪';
    button.setAttribute('aria-pressed',musicEnabled?'true':'false');
    button.setAttribute('aria-label',musicEnabled?'Выключить фоновую музыку':'Включить фоновую музыку');
    button.title=musicEnabled?'Фоновая музыка включена':'Фоновая музыка выключена';button.classList.toggle('music-off',!musicEnabled);
  }
  function toggleBackgroundMusic(){
    // The first tap on the music control must start playback, not immediately mute it.
    musicEnabled = !(musicEnabled && musicTimer);
    try{localStorage.setItem(MUSIC_KEY,musicEnabled?'1':'0');}catch(_){}
    renderMusicButton();
    if(musicEnabled){startBackgroundMusic();showToast('ФОНОВАЯ МУЗЫКА ВКЛЮЧЕНА');}
    else{stopBackgroundMusic();showToast('ФОНОВАЯ МУЗЫКА ВЫКЛЮЧЕНА');}
  }

  function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = { version: 2, credits: STARTING_CREDITS, lastDailyBonus: null, inventory: [], paidRuns: [] };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const saved = JSON.parse(raw);
      return {
        version: 2,
        credits: Number.isFinite(saved.credits) && saved.credits >= 0 ? Math.floor(saved.credits) : STARTING_CREDITS,
        lastDailyBonus: typeof saved.lastDailyBonus === 'string' ? saved.lastDailyBonus : null,
        // Earlier versions stored full promo objects. Keep only their stable IDs.
        inventory: Array.isArray(saved.inventory)
          ? [...new Set(saved.inventory.map(item => typeof item === 'string' ? item : item && item.id).filter(id => typeof id === 'string'))]
          : [],
        paidRuns: Array.isArray(saved.paidRuns) ? [...new Set(saved.paidRuns.filter(id => typeof id === 'string'))].slice(-100) : []
      };
    } catch (error) {
      console.warn('CyberPrime: не удалось прочитать сохранение.', error);
      return { version: 2, credits: STARTING_CREDITS, lastDailyBonus: null, inventory: [], paidRuns: [] };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      console.error('CyberPrime: не удалось сохранить прогресс.', error);
      showToast('ОШИБКА СОХРАНЕНИЯ — ПРОВЕРЬТЕ ПАМЯТЬ БРАУЗЕРА');
      return false;
    }
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2800);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function safePartnerUrl(value) {
    try {
      const url = new URL(value, window.location.href);
      return url.protocol === 'https:' ? url.href : '';
    } catch (_) {
      return '';
    }
  }

  async function loadPromos() {
    const root = $('#prize-list');
    if (root) root.innerHTML = '<div class="catalog-loading">ПОДКЛЮЧЕНИЕ К КАТАЛОГУ НАГРАД...</div>';
    try {
      const response = await fetch('./promos.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('promos.json должен содержать массив объектов');
      promos = data.filter(item =>
        item && typeof item.id === 'string' && item.id &&
        typeof item.title === 'string' && typeof item.desc === 'string' &&
        Number.isFinite(Number(item.cost)) && Number(item.cost) >= 0 &&
        typeof item.code === 'string' && typeof item.url === 'string'
      ).map(item => ({ ...item, cost: Math.floor(Number(item.cost)) }));
      promosLoaded = true;
      render();
    } catch (error) {
      console.error('CyberPrime: каталог наград недоступен.', error);
      promos = [];
      promosLoaded = false;
      if (root) root.innerHTML = '<div class="empty-state"><span>⚠</span><h2>КАТАЛОГ НЕДОСТУПЕН</h2><p>Не удалось загрузить promos.json. Проверьте файл и подключение.</p><button class="btn btn-small" type="button" data-reload-promos>ПОВТОРИТЬ</button></div>';
    }
  }

  function renderWallet() {
    $('#balance').innerHTML = state.credits.toLocaleString('ru-RU') + ' <small>КР.</small>';
  }

  function renderDailyBonus() {
    const available = state.lastDailyBonus !== localDateKey();
    const button = $('#daily-bonus');
    button.disabled = !available;
    button.textContent = available ? '🎁 +20 CR ежедневно' : '✓ Бонус получен сегодня';
    $('#daily-note').textContent = available ? 'Забирай бонус каждый день' : 'Новая награда будет доступна завтра';
  }

  function claimDailyBonus() {
    if (state.lastDailyBonus === localDateKey()) {
      showToast('ЕЖЕДНЕВНЫЙ БОНУС УЖЕ ПОЛУЧЕН');
      return;
    }
    state.credits += DAILY_REWARD;
    state.lastDailyBonus = localDateKey();
    if (!saveState()) return;
    render();
    showToast('+20 КР. ДОБАВЛЕНО НА СЧЁТ');
  }

  function navigate(tab) {
    if (!['game', 'terminal', 'inventory'].includes(tab)) return;
    document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.id === 'view-' + tab));
    document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    if (tab === 'terminal') renderTerminal();
    if (tab === 'inventory') renderInventory();
    if (tab === 'game' && window.CyberPrimeGame) window.CyberPrimeGame.resize();
  }

  function renderTerminal() {
    const root = $('#prize-list');
    if (!root) return;
    if (!promosLoaded) {
      if (!promos.length) root.innerHTML = '<div class="catalog-loading">КАТАЛОГ НАГРАД НЕ ЗАГРУЖЕН</div>';
      return;
    }
    if (!promos.length) {
      root.innerHTML = '<div class="empty-state"><span>◇</span><h2>НЕТ АКТИВНЫХ ПРЕДЛОЖЕНИЙ</h2><p>Загляни позже — каталог обновляется.</p></div>';
      return;
    }
    root.innerHTML = promos.map((prize, index) => {
      const owned = state.inventory.includes(prize.id);
      const enough = state.credits >= prize.cost;
      const category = escapeHtml(prize.tag || 'СПЕЦИАЛЬНОЕ ПРЕДЛОЖЕНИЕ');
      return '<article class="prize-card">' +
        '<div class="prize-art ' + (index % 3 === 1 ? 'art-pink' : index % 3 === 2 ? 'art-yellow' : 'art-cyan') + '"><span>' + String(index + 1).padStart(2, '0') + '</span></div>' +
        '<p class="eyebrow">' + category + '</p><h2>' + escapeHtml(prize.title) + '</h2><p>' + escapeHtml(prize.desc) + '</p>' +
        '<div class="prize-buy"><strong>' + prize.cost.toLocaleString('ru-RU') + ' <small>КР.</small></strong>' +
        '<button class="btn btn-small" type="button" data-buy="' + escapeHtml(prize.id) + '"' + (owned || !enough ? ' disabled' : '') + '>' + (owned ? 'ПОЛУЧЕНО' : enough ? 'ОБМЕНЯТЬ' : 'НЕ ХВАТАЕТ КРЕДИТОВ') + '</button></div>' +
        (!owned && !enough ? '<p class="need-more">Нужно ещё ' + (prize.cost - state.credits).toLocaleString('ru-RU') + ' кредитов</p>' : '') +
        '</article>';
    }).join('');
  }

  function buyPrize(id) {
    const prize = promos.find(item => item.id === id);
    if (!prize) return;
    if (state.inventory.includes(id)) {
      showToast('ЭТОТ ПРИЗ УЖЕ В ИНВЕНТАРЕ');
      return;
    }
    if (state.credits < prize.cost) {
      const missing = prize.cost - state.credits;
      showToast('НЕ ХВАТАЕТ ' + missing.toLocaleString('ru-RU') + ' КР.');
      return;
    }
    // Persist the complete transaction before changing the visible balance.
    // If browser storage rejects the write, neither credits nor inventory changes.
    const nextState = {
      version: 2,
      credits: state.credits - prize.cost,
      lastDailyBonus: state.lastDailyBonus,
      inventory: [id, ...state.inventory.filter(item => item !== id)],
      paidRuns: state.paidRuns.slice(-100)
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (error) {
      console.error('CyberPrime: не удалось сохранить покупку.', error);
      showToast('ПОКУПКА НЕ СОХРАНЕНА — КРЕДИТЫ НЕ СПИСАНЫ');
      return;
    }
    state.credits = nextState.credits;
    state.inventory = nextState.inventory;
    render();
    navigate('inventory');
    showToast('ПРОМОКОД ПОЛУЧЕН И СОХРАНЁН В ХРАНИЛИЩЕ');
  }

  function renderInventory() {
    const root = $('#inventory-list');
    if (!root) return;
    const items = state.inventory.map(id => promos.find(item => item.id === id) || {
      id, title: 'ПРОМОКОД В ХРАНИЛИЩЕ', desc: 'Промокод сохранён, но его карточка временно отсутствует в загруженном каталоге.', code: '', url: '', tag: 'СОХРАНЁННЫЙ ПРИЗ'
    });
    $('#inventory-count').textContent = items.length + ' ПРОМОКОДОВ';
    if (!state.inventory.length) {
      root.innerHTML = '<div class="empty-state"><span>◇</span><h2>ХРАНИЛИЩЕ ПУСТО</h2><p>Заработай КР. и обменяй их на первый промокод.</p><div class="empty-actions"><button class="btn btn-small" type="button" data-go="terminal">ОТКРЫТЬ ТЕРМИНАЛ</button><button class="btn btn-small" type="button" data-go="game">НАЧАТЬ ИГРУ</button></div></div>';
      return;
    }
    root.innerHTML = items.map(item => {
      const url = safePartnerUrl(item.url);
      return '<article class="inventory-item">' +
        '<div class="inventory-main"><p class="eyebrow">' + escapeHtml(item.tag || 'ПОЛУЧЕННЫЙ ПРОМОКОД') + '</p><h2>' + escapeHtml(item.title) + '</h2><p>' + escapeHtml(item.desc) + '</p>' +
        (item.code ? '<div class="code-frame"><span class="code-label">ВАШ ПРОМОКОД</span><strong>' + escapeHtml(item.code) + '</strong><button class="copy-code" type="button" data-copy="' + escapeHtml(item.code) + '">СКОПИРОВАТЬ КОД</button></div>' : '<p class="need-more">Карточка предложения пока не загружена. Обнови каталог, чтобы увидеть код.</p>') +
        (url ? '<a class="activate-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">АКТИВИРОВАТЬ НА САЙТЕ ↗</a>' : '<span class="invalid-link">ПАРТНЁРСКАЯ ССЫЛКА НЕДОСТУПНА</span>') +
        '</div></article>';
    }).join('');
  }

  async function copyCode(code) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
      } else {
        const field = document.createElement('textarea');
        field.value = code;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Clipboard unavailable');
      }
      showToast('КОД СКОПИРОВАН!');
    } catch (error) {
      showToast('НЕ УДАЛОСЬ СКОПИРОВАТЬ — ' + code);
    }
  }

  function render() {
    renderWallet();
    renderDailyBonus();
    renderTerminal();
    renderInventory();
  }

  function awardGameRun(floors, suggestedPayout, runId) {
    const count = Math.max(0, Math.floor(Number(floors) || 0));
    const payout = Math.max(5, count);
    // A completed game round may be restored from the phone's browser history.
    // Persist its ID so the same round can never pay twice.
    if (typeof runId !== 'string' || !runId || state.paidRuns.includes(runId)) return 0;
    state.credits += payout;
    state.paidRuns.push(runId);
    if (state.paidRuns.length > 100) state.paidRuns = state.paidRuns.slice(-100);
    if (!saveState()) {
      state.credits -= payout;
      state.paidRuns = state.paidRuns.filter(id => id !== runId);
      return 0;
    }
    render();
    return payout;
  }

  function handleInstallPrompt() {
    const button = $('#install-app');
    if (!button) return;
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      installPrompt = event;
      button.hidden = false;
    });
    button.addEventListener('click', async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      installPrompt = null;
      button.hidden = true;
      if (choice && choice.outcome === 'accepted') showToast('ПРИЛОЖЕНИЕ УСТАНАВЛИВАЕТСЯ');
    });
    window.addEventListener('appinstalled', () => {
      installPrompt = null;
      button.hidden = true;
      showToast('ПРИЛОЖЕНИЕ УСТАНОВЛЕНО');
    });
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) button.hidden = true;
  }

  window.CyberPrimeApp = {
    navigate,
    showToast,
    awardGameRun,
    getBalance: () => state.credits,
    addCredits: amount => {
      const bonus = Math.max(0, Math.floor(Number(amount) || 0));
      if (!bonus) return 0;
      state.credits += bonus;
      if (!saveState()) { state.credits -= bonus; return 0; }
      render();
      showToast("+" + bonus + " КРЕДИТОВ — БОНУСНЫЙ ЧИП ПОЛУЧЕН");
      return bonus;
    }
  };
  if (window.CyberPrimeGame) {
    window.CyberPrimeGame.onGameOver = (floors, payout, runId) => awardGameRun(floors, payout, runId);
  }

  document.addEventListener('click', event => {
    const tabButton = event.target.closest('[data-tab]');
    const tabLink = event.target.closest('[data-tab-link]');
    const buyButton = event.target.closest('[data-buy]');
    const copyButton = event.target.closest('[data-copy]');
    const goButton = event.target.closest('[data-go]');
    const musicButton = event.target.closest('#music-toggle');
    if (tabButton) navigate(tabButton.dataset.tab);
    if (tabLink) { event.preventDefault(); navigate(tabLink.dataset.tabLink); }
    if (buyButton) buyPrize(buyButton.dataset.buy);
    if (copyButton) copyCode(copyButton.dataset.copy);
    if (goButton) navigate(goButton.dataset.go);
    if (musicButton) toggleBackgroundMusic();
    if (event.target.closest('[data-reload-promos]')) loadPromos();
  });

  $('#daily-bonus').addEventListener('click', claimDailyBonus);
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY) {
      const updated = loadState();
      state.credits = updated.credits;
      state.lastDailyBonus = updated.lastDailyBonus;
      state.inventory = updated.inventory;
      state.paidRuns = updated.paidRuns;
      render();
    }
  });

  let lastTouchEnd = 0;
  document.addEventListener('touchend', event => {
    const now = Date.now();
    if (now - lastTouchEnd <= 280) event.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  renderMusicButton();
  document.addEventListener('pointerdown', event => {
    // Start on the first interaction with the game, but let the music button
    // handle its own click so it cannot start and stop in the same gesture.
    if (musicEnabled && !event.target.closest('#music-toggle')) startBackgroundMusic();
  }, { passive: true });
  handleInstallPrompt();
  render();
  loadPromos();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker registration failed:', error)));
  }
})();