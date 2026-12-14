(() => {
  'use strict';

  const STORAGE_KEY = 'cyberprime.save.v1';
  const STARTING_CREDITS = 50;
  const DAILY_REWARD = 150;
  const CATALOG = [
    { id: 'neon-access', name: 'NEON ACCESS', description: 'Тестовый промокод для первого дропа.', price: 100, code: 'NEON-7X4P' },
    { id: 'ghost-protocol', name: 'GHOST PROTOCOL', description: 'Редкий цифровой артефакт из терминала.', price: 250, code: 'GHOST-9Q2K' },
    { id: 'zero-day', name: 'ZERO DAY', description: 'Легендарный промокод.', price: 500, code: 'ZERO-0D77' }
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const state = loadState();
  let toastTimer;
  let animationFrame = 0;
  let simulationStarted = false;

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
        const fresh = { version: 1, credits: STARTING_CREDITS, lastDailyBonus: null, inventory: [] };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const saved = JSON.parse(raw);
      return {
        version: 1,
        credits: Number.isFinite(saved.credits) && saved.credits >= 0 ? Math.floor(saved.credits) : STARTING_CREDITS,
        lastDailyBonus: typeof saved.lastDailyBonus === 'string' ? saved.lastDailyBonus : null,
        inventory: Array.isArray(saved.inventory) ? saved.inventory.filter(item => item && typeof item.id === 'string' && typeof item.code === 'string') : []
      };
    } catch (error) {
      console.warn('CyberPrime: не удалось прочитать сохранение.', error);
      return { version: 1, credits: STARTING_CREDITS, lastDailyBonus: null, inventory: [] };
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
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function renderWallet() {
    $('#balance').innerHTML = state.credits.toLocaleString('ru-RU') + ' <small>CR</small>';
  }

  function renderDailyBonus() {
    const available = state.lastDailyBonus !== localDateKey();
    const button = $('#daily-bonus');
    button.disabled = !available;
    button.innerHTML = available ? 'ЕЖЕДНЕВНЫЙ БОНУС <b>+150 CR</b>' : 'БОНУС УЖЕ ПОЛУЧЕН';
    $('#daily-note').textContent = available ? 'Бонус доступен один раз в календарный день' : 'Возвращайся завтра за новой наградой';
  }

  function claimDailyBonus() {
    if (state.lastDailyBonus === localDateKey()) {
      showToast('ЕЖЕДНЕВНЫЙ БОНУС УЖЕ ПОЛУЧЕН');
      return;
    }
    state.credits += DAILY_REWARD;
    state.lastDailyBonus = localDateKey();
    saveState();
    render();
    showToast('+150 CR ДОБАВЛЕНО НА СЧЁТ');
  }

  function navigate(tab) {
    const allowed = ['game', 'terminal', 'inventory'];
    if (!allowed.includes(tab)) return;
    document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.id === 'view-' + tab));
    document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    if (tab === 'inventory') renderInventory();
    if (tab === 'game') resizeCanvas();
  }

  function buyPrize(id) {
    const prize = CATALOG.find(item => item.id === id);
    if (!prize) return;
    if (state.inventory.some(item => item.id === id)) {
      showToast('ЭТОТ ПРОМОКОД УЖЕ В ИНВЕНТАРЕ');
      return;
    }
    if (state.credits < prize.price) {
      showToast('НЕДОСТАТОЧНО КРЕДИТОВ');
      return;
    }
    state.credits -= prize.price;
    state.inventory.unshift({ id: prize.id, name: prize.name, description: prize.description, code: prize.code, acquiredAt: new Date().toISOString() });
    saveState();
    render();
    showToast('ПРОМОКОД ДОБАВЛЕН В ИНВЕНТАРЬ');
  }

  function renderInventory() {
    const root = $('#inventory-list');
    $('#inventory-count').textContent = state.inventory.length + ' ITEMS';
    if (!state.inventory.length) {
      root.innerHTML = '<div class="empty-state"><span>◇</span><h2>ХРАНИЛИЩЕ ПУСТО</h2><p>Полученные промокоды появятся здесь.</p></div>';
      return;
    }
    root.innerHTML = state.inventory.map(item => {
      const title = escapeHtml(item.name);
      const description = escapeHtml(item.description || '');
      const code = escapeHtml(item.code);
      return '<article class="inventory-item"><div><h2>' + title + '</h2><p>' + description + '</p><p class="code-value">' + code + '</p></div><button class="copy-code" type="button" data-copy="' + code + '">КОПИРОВАТЬ</button></article>';
    }).join('');
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  function render() {
    renderWallet();
    renderDailyBonus();
    renderInventory();
    document.querySelectorAll('[data-buy]').forEach(button => {
      const item = CATALOG.find(prize => prize.id === button.dataset.buy);
      const owned = state.inventory.some(entry => entry.id === button.dataset.buy);
      button.disabled = owned || !item || state.credits < item.price;
      button.textContent = owned ? 'ПОЛУЧЕНО' : 'ПОЛУЧИТЬ';
    });
  }

  // Canvas scaffold: lightweight animated cyber-grid, ready to be replaced by the game engine.
  function resizeCanvas() {
    const canvas = $('#game-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const context = canvas.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCanvas();
  }

  function drawCanvas() {
    const canvas = $('#game-canvas');
    if (!canvas) return;
    const context = canvas.getContext('2d');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    const horizon = height * 0.52;
    const offset = (Date.now() / 55) % 34;
    context.strokeStyle = 'rgba(0,243,255,0.12)';
    context.lineWidth = 1;
    for (let x = -width; x <= width * 2; x += 34) {
      context.beginPath();
      context.moveTo(width / 2 + (x - width / 2) * 0.12, horizon);
      context.lineTo(x, height);
      context.stroke();
    }
    for (let y = horizon + offset; y < height; y += 25) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    const glow = context.createRadialGradient(width / 2, horizon, 0, width / 2, horizon, width * .7);
    glow.addColorStop(0, 'rgba(0,243,255,0.10)');
    glow.addColorStop(1, 'rgba(0,243,255,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    if (simulationStarted) {
      context.fillStyle = 'rgba(0,243,255,.8)';
      context.font = '11px monospace';
      context.fillText('> HANDSHAKE ESTABLISHED', 18, 30);
      context.fillStyle = 'rgba(255,0,85,.8)';
      context.fillText('> SIMULATION RUNNING', 18, 48);
    }
  }

  function animateCanvas() {
    drawCanvas();
    animationFrame = window.requestAnimationFrame(animateCanvas);
  }

  function startSimulation() {
    if (simulationStarted) return;
    simulationStarted = true;
    $('#game-overlay').classList.add('hidden');
    $('#game-live').classList.remove('hidden');
    if (!animationFrame) animateCanvas();
    showToast('СОЕДИНЕНИЕ УСТАНОВЛЕНО');
  }

  function stopSimulation() {
    simulationStarted = false;
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    $('#game-live').classList.add('hidden');
    $('#game-overlay').classList.remove('hidden');
    drawCanvas();
    showToast('СИМУЛЯЦИЯ ОСТАНОВЛЕНА');
  }

  document.addEventListener('click', event => {
    const tabButton = event.target.closest('[data-tab]');
    const tabLink = event.target.closest('[data-tab-link]');
    const buyButton = event.target.closest('[data-buy]');
    const copyButton = event.target.closest('[data-copy]');
    if (tabButton) navigate(tabButton.dataset.tab);
    if (tabLink) { event.preventDefault(); navigate(tabLink.dataset.tabLink); }
    if (buyButton) buyPrize(buyButton.dataset.buy);
    if (copyButton) {
      const code = copyButton.dataset.copy;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => showToast('ПРОМОКОД СКОПИРОВАН')).catch(() => showToast('НЕ УДАЛОСЬ СКОПИРОВАТЬ КОД'));
      } else {
        showToast('СКОПИРУЙТЕ КОД: ' + code);
      }
    }
  });

  $('#daily-bonus').addEventListener('click', claimDailyBonus);
  $('#start-game').addEventListener('click', startSimulation);
  $('#stop-game').addEventListener('click', stopSimulation);
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY) {
      const updated = loadState();
      state.credits = updated.credits;
      state.lastDailyBonus = updated.lastDailyBonus;
      state.inventory = updated.inventory;
      render();
    }
  });

  // Avoid the legacy double-tap zoom gesture on mobile without blocking normal scrolling.
  let lastTouchEnd = 0;
  document.addEventListener('touchend', event => {
    const now = Date.now();
    if (now - lastTouchEnd <= 280) event.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  render();
  resizeCanvas();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) drawCanvas();
  else animateCanvas();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker registration failed:', error)));
  }
})();
