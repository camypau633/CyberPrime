(() => {
  'use strict';

  const STORAGE_KEY = 'cyberprime.save.v1';
  const BACKUP_KEY = 'cyberprime.save.guard.v1';
  const STARTING_CREDITS = 80;
  const DAILY_COOLDOWN_MS = 20 * 60 * 60 * 1000;
  const DAILY_REWARD = 50;
  const $ = (selector, root = document) => root.querySelector(selector);
  const state = loadState();
  let promos = [];
  let promosLoaded = false;
  let toastTimer;
  let installPrompt = null;
  function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function createPlayerId() {
    try {
      const bytes = new Uint8Array(8);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      return 'CP-' + Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('').toUpperCase();
    } catch (_) {
      return 'CP-' + Array.from({ length: 8 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
  }

  function normalizeState(saved) {
    if (!saved || typeof saved !== 'object') return null;
    const credits = Number(saved.credits);
    if (!Number.isFinite(credits) || credits < 0 || credits > 100000000) return null;
    return {
      version: 3,
      playerId: typeof saved.playerId === 'string' && /^(?:CP-[A-F0-9]{16}|VK-[0-9]{1,20})$/.test(saved.playerId) ? saved.playerId : createPlayerId(),
      nickname: typeof saved.nickname === 'string' && saved.nickname.trim() ? saved.nickname.trim().slice(0, 20) : 'Игрок',
      revision: Number.isSafeInteger(saved.revision) && saved.revision >= 0 ? saved.revision : 0,
      testBalanceReset: saved.testBalanceReset === 1 ? 1 : 0,
      credits: Math.floor(credits),
      lastDailyBonus: typeof saved.lastDailyBonus === 'string' ? saved.lastDailyBonus : null,
      lastDailyBonusAt: Number.isFinite(saved.lastDailyBonusAt) && saved.lastDailyBonusAt > 0 ? saved.lastDailyBonusAt : null,
      inventory: Array.isArray(saved.inventory)
        ? [...new Set(saved.inventory.map(item => typeof item === 'string' ? item : item && item.id).filter(id => typeof id === 'string' && id.length <= 160))].slice(0, 500)
        : [],
      prizeDetails: saved.prizeDetails && typeof saved.prizeDetails === 'object' && !Array.isArray(saved.prizeDetails) ? saved.prizeDetails : {},
      paidRuns: Array.isArray(saved.paidRuns) ? [...new Set(saved.paidRuns.filter(id => typeof id === 'string' && id.length <= 160))].slice(-500) : [],
      achievementResetV1: saved.achievementResetV1 === 1 ? 1 : 0,
      maxFloors: Number.isSafeInteger(saved.maxFloors) && saved.maxFloors >= 0 && saved.maxFloors <= 100000 ? saved.maxFloors : 0,
      cosmeticsOwned: Array.isArray(saved.cosmeticsOwned) ? [...new Set(saved.cosmeticsOwned.filter(id => typeof id === 'string' && id.length <= 80))] : ['avatar-default','tower-purple','scene-night'],
      cosmeticsEquipped: saved.cosmeticsEquipped && typeof saved.cosmeticsEquipped === 'object' ? {
        avatar: typeof saved.cosmeticsEquipped.avatar === 'string' ? saved.cosmeticsEquipped.avatar : 'avatar-default',
        tower: typeof saved.cosmeticsEquipped.tower === 'string' ? saved.cosmeticsEquipped.tower : 'tower-purple',
        scene: typeof saved.cosmeticsEquipped.scene === 'string' ? saved.cosmeticsEquipped.scene : 'scene-night',
        frame: typeof saved.cosmeticsEquipped.frame === 'string' ? saved.cosmeticsEquipped.frame : 'frame-purple',
        effect: typeof saved.cosmeticsEquipped.effect === 'string' ? saved.cosmeticsEquipped.effect : 'effect-neon'
      } : { avatar:'avatar-default', tower:'tower-purple', scene:'scene-night', frame:'frame-purple', effect:'effect-neon' }
    };
  }

  function readSnapshot(raw) {
    if (!raw) return null;
    try {
      return normalizeState(JSON.parse(raw));
    } catch (_) {
      return null;
    }
  }

  function loadState() {
    try {
      const primaryRaw = localStorage.getItem(STORAGE_KEY);
      const backupRaw = localStorage.getItem(BACKUP_KEY);
      const primary = readSnapshot(primaryRaw);
      const backup = readSnapshot(backupRaw);
      let saved = null;
      if (primary && backup) {
        if (primary.revision !== backup.revision) saved = primary.revision > backup.revision ? primary : backup;
        else saved = JSON.stringify(primary) === JSON.stringify(backup) ? primary : backup;
      } else {
        saved = primary || backup;
      }
      if (!saved) saved = { version: 3, playerId: createPlayerId(), nickname: 'Игрок', revision: 0, testBalanceReset: 1, credits: STARTING_CREDITS, lastDailyBonus: null, lastDailyBonusAt: null, inventory: [], paidRuns: [], maxFloors: 0, cosmeticsOwned: ['avatar-default','tower-purple','scene-night'], cosmeticsEquipped: { avatar:'avatar-default', tower:'tower-purple', scene:'scene-night', frame:'frame-purple', effect:'effect-neon' } };
      // Keep a second local copy. This catches casual edits or corruption of just one save key.
      const snapshot = JSON.stringify(saved);
      localStorage.setItem(STORAGE_KEY, snapshot);
      localStorage.setItem(BACKUP_KEY, snapshot);
      return saved;
    } catch (error) {
      console.warn('CyberPrime: не удалось прочитать сохранение.', error);
      return { version: 3, playerId: createPlayerId(), nickname: 'Игрок', revision: 0, testBalanceReset: 1, credits: STARTING_CREDITS, lastDailyBonus: null, lastDailyBonusAt: null, inventory: [], paidRuns: [], maxFloors: 0, cosmeticsOwned: ['avatar-default','tower-purple','scene-night'], cosmeticsEquipped: { avatar:'avatar-default', tower:'tower-purple', scene:'scene-night' } };
    }
  }

  function saveState() {
    const previousRevision = state.revision;
    const previousPrimary = localStorage.getItem(STORAGE_KEY);
    const previousBackup = localStorage.getItem(BACKUP_KEY);
    state.version = 3;
    state.revision = previousRevision + 1;
    const snapshot = JSON.stringify(state);
    try {
      localStorage.setItem(BACKUP_KEY, snapshot);
      localStorage.setItem(STORAGE_KEY, snapshot);
      return true;
    } catch (error) {
      state.revision = previousRevision;
      try {
        if (previousBackup === null) localStorage.removeItem(BACKUP_KEY);
        else localStorage.setItem(BACKUP_KEY, previousBackup);
        if (previousPrimary === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, previousPrimary);
      } catch (rollbackError) {
        console.error('CyberPrime: не удалось восстановить сохранение.', rollbackError);
      }
      console.error('CyberPrime: не удалось сохранить прогресс.', error);
      showToast('ОШИБКА СОХРАНЕНИЯ — ПРОВЕРЬТЕ ПАМЯТЬ БРАУЗЕРА');
      return false;
    }
  }

  function refreshState() {
    const latest = loadState();
    Object.assign(state, latest);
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
      const response = await fetch('./promos.json?t=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('promos.json должен содержать массив объектов');
      promos = data.filter(item =>
        item && typeof item.id === 'string' && item.id &&
        typeof item.title === 'string' &&
        typeof (item.description ?? item.desc) === 'string' &&
        Number.isFinite(Number(item.price ?? item.cost)) && Number(item.price ?? item.cost) >= 0 &&
        typeof item.code === 'string' && typeof item.url === 'string'
      ).map((item, index) => ({
        ...item,
        number: String(item.number || String(index + 1).padStart(2, '0')),
        tag: String(item.category || item.tag || 'СПЕЦИАЛЬНОЕ ПРЕДЛОЖЕНИЕ'),
        desc: String(item.description ?? item.desc ?? ''),
        cost: Math.floor(Number(item.price ?? item.cost))
      }));
      promosLoaded = true;
      render();
    } catch (error) {
      console.error('CyberPrime: каталог наград недоступен.', error);
      promos = [];
      promosLoaded = false;
      if (root) root.innerHTML = '<div class="empty-state"><span>⚠</span><h2>КАТАЛОГ НЕДОСТУПЕН</h2><p>Не удалось загрузить promos.json. Проверьте файл и подключение.</p><button class="btn btn-small" type="button" data-reload-promos>ПОВТОРИТЬ</button></div>';
    }
  }

  function renderPlayerProfile() {
    const id = $('#player-id');
    const nickname = $('#player-nickname');
    if (id) id.textContent = state.playerId;
    if (nickname && document.activeElement !== nickname) nickname.value = state.nickname;
    const label = $('#player-name-label');
    if (label) label.textContent = state.nickname;
    const profileStatus = $('.profile-status');
    if (profileStatus) profileStatus.textContent = /^VK-[0-9]{1,20}$/.test(state.playerId) ? 'VK ID' : 'ЛОКАЛЬНЫЙ ID';
  }

  async function initVKBridge() {
    const params = new URLSearchParams(window.location.search);
    const launchedFromVK = params.has('vk_user_id') || params.has('vk_app_id') || params.has('vk_platform');
    const bridge = window.vkBridge;
    if (!launchedFromVK || !bridge || typeof bridge.send !== 'function') return;

    try {
      await bridge.send('VKWebAppInit');
      const user = await bridge.send('VKWebAppGetUserInfo');
      if (!user || !/^\d{1,20}$/.test(String(user.id || ''))) return;

      state.playerId = 'VK-' + String(user.id);
      const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      if (fullName) state.nickname = fullName.slice(0, 20);
      if (saveState()) render();
    } catch (_) {
      // VK Bridge is optional: ordinary browsers and denied profile access keep the local profile.
    }
  }

  function saveNickname() {
    const field = $('#player-nickname');
    if (!field) return;
    const value = field.value.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (!value) { field.value = state.nickname; showToast('ВВЕДИ НИКНЕЙМ'); return; }
    const previous = state.nickname;
    state.nickname = value;
    if (!saveState()) { state.nickname = previous; return; }
    renderPlayerProfile();
    showToast('НИКНЕЙМ СОХРАНЁН');
  }

  function renderWallet() {
    $('#balance').innerHTML = state.credits.toLocaleString('ru-RU') + ' <small>КР.</small>';
  }

  function dailyBonusWait(now = Date.now()) {
    if (!state.lastDailyBonusAt) return 0;
    return Math.max(0, DAILY_COOLDOWN_MS - (now - state.lastDailyBonusAt));
  }

  function renderDailyBonus() {
    const sameDay = state.lastDailyBonus === localDateKey();
    const wait = dailyBonusWait();
    const available = !sameDay && wait === 0;
    const button = $('#daily-bonus');
    button.disabled = !available;
    button.textContent = available ? '🎁 +50 КР. ежедневно' : sameDay ? '✓ Бонус получен сегодня' : '🔒 Бонус пока недоступен';
    $('#daily-note').textContent = available ? 'Забирай бонус каждый день' : sameDay ? 'Новая награда будет доступна завтра' : 'Между бонусами должно пройти не менее 20 часов';
  }

  function claimDailyBonus() {
    refreshState();
    const previousDate = state.lastDailyBonus;
    const previousClaimAt = state.lastDailyBonusAt;
    const now = Date.now();
    if (state.lastDailyBonus === localDateKey()) {
      showToast('ЕЖЕДНЕВНЫЙ БОНУС УЖЕ ПОЛУЧЕН');
      return;
    }
    if (dailyBonusWait(now) > 0) {
      showToast('ЕЩЁ НЕ ПРОШЛО 20 ЧАСОВ С ПОСЛЕДНЕГО БОНУСА');
      return;
    }
    state.credits += DAILY_REWARD;
    state.lastDailyBonus = localDateKey();
    state.lastDailyBonusAt = now;
    if (!saveState()) {
      state.credits -= DAILY_REWARD;
      state.lastDailyBonus = previousDate;
      state.lastDailyBonusAt = previousClaimAt;
      return;
    }
    render();
    showToast('+50 КР. ДОБАВЛЕНО НА СЧЁТ');
  }


  const cosmetics = [
    {id:'avatar-default',type:'avatar',name:'Неоновый новичок',icon:'👾',cost:0,desc:'Стартовый аватар'},
    {id:'avatar-fox',type:'avatar',name:'Кибер-лис',icon:'🦊',cost:45,desc:'Хитрый цифровой спутник'},
    {id:'avatar-robot',type:'avatar',name:'Робот',icon:'🤖',cost:75,desc:'Стальной характер'},
    {id:'avatar-alien',type:'avatar',name:'Инопланетянин',icon:'👽',cost:110,desc:'Гость из другой галактики'},
    {id:'avatar-ninja',type:'avatar',name:'Неон-ниндзя',icon:'🥷',cost:160,desc:'Тень ночного города'},
    {id:'avatar-skull',type:'avatar',name:'Кибер-череп',icon:'💀',cost:190,desc:'Глитч из тёмной сети'},
    {id:'avatar-dragon',type:'avatar',name:'Дракон',icon:'🐉',cost:240,desc:'Страж цифрового мира'},
    {id:'avatar-ghost',type:'avatar',name:'Призрак',icon:'👻',cost:280,desc:'Невидимый пользователь'},
    {id:'tower-purple',type:'tower',name:'Фиолетовый неон',icon:'🟣',cost:0,desc:'Классический стиль башни',hue:284},
    {id:'tower-cyan',type:'tower',name:'Кибер-циан',icon:'🔵',cost:60,desc:'Холодное голубое свечение',hue:190},
    {id:'tower-pink',type:'tower',name:'Розовый импульс',icon:'💗',cost:85,desc:'Яркий розовый неон',hue:326},
    {id:'tower-gold',type:'tower',name:'Золотой протокол',icon:'🟡',cost:130,desc:'Премиальный золотой цвет',hue:45},
    {id:'tower-red',type:'tower',name:'Красный перегруз',icon:'🔴',cost:155,desc:'Алый энергетический контур',hue:4},
    {id:'tower-mint',type:'tower',name:'Квантовая мята',icon:'🟢',cost:175,desc:'Мятное свечение',hue:155},
    {id:'scene-night',type:'scene',name:'Ночной мегаполис',icon:'🌃',cost:0,desc:'Неоновый город и высокие башни'},
    {id:'scene-aurora',type:'scene',name:'Полярное сияние',icon:'🌌',cost:90,desc:'Ледяные горы и волны сияния'},
    {id:'scene-sunset',type:'scene',name:'Неоновый закат',icon:'🌇',cost:120,desc:'Большое солнце и силуэты небоскрёбов'},
    {id:'scene-void',type:'scene',name:'Космическая пустота',icon:'🪐',cost:180,desc:'Планета, звёздная пыль и космос'},
    {id:'scene-grid',type:'scene',name:'Кибер-сетка',icon:'💠',cost:210,desc:'Цифровой горизонт и световые линии'},
    {id:'scene-reactor',type:'scene',name:'Реактор',icon:'☢️',cost:240,desc:'Энергетическое ядро и техно-структуры'},
    {id:'frame-purple',type:'frame',name:'Плазменная рамка',icon:'💜',cost:0,desc:'Стартовая рамка профиля',hue:284},
    {id:'frame-cyan',type:'frame',name:'Ледяной контур',icon:'🧊',cost:65,desc:'Холодный свет вокруг аватара',hue:190},
    {id:'frame-gold',type:'frame',name:'Золотой обод',icon:'👑',cost:145,desc:'Премиальная золотая рамка',hue:45},
    {id:'frame-pink',type:'frame',name:'Розовый импульс',icon:'💗',cost:110,desc:'Яркий розовый контур',hue:326},
    {id:'effect-neon',type:'effect',name:'Неоновый контур',icon:'✨',cost:0,desc:'Чистое свечение блоков'},
    {id:'effect-pulse',type:'effect',name:'Пульсация',icon:'💫',cost:100,desc:'Дышащая подсветка башни'},
    {id:'effect-glass',type:'effect',name:'Голографик',icon:'🔮',cost:165,desc:'Стеклянный перелив граней'},
    {id:'effect-glitch',type:'effect',name:'Глитч',icon:'⚡',cost:220,desc:'Цифровые разрывы и искры'},
    {id:'frame-crimson',type:'frame',name:'Кровавый контур',icon:'🩸',cost:0,desc:'Эксклюзивная алая рамка за первый серьёзный рекорд.',hue:350,rewardFloors:10,rarity:'РЕДКАЯ'},
    {id:'tower-emerald',type:'tower',name:'Изумрудный реактор',icon:'💚',cost:0,desc:'Редкое зелёное свечение башни.',hue:145,rewardFloors:20,rarity:'РЕДКАЯ'},
    {id:'scene-abyss',type:'scene',name:'Бездна',icon:'🌑',cost:0,desc:'Глубокий космос с холодным свечением.',rewardFloors:30,rarity:'ЭПИЧЕСКАЯ'},
    {id:'effect-prism',type:'effect',name:'Призматический разлом',icon:'🔷',cost:0,desc:'Стеклянный перелив граней с холодным бликом.',rewardFloors:40,rarity:'ЭПИЧЕСКАЯ'},
    {id:'frame-solar',type:'frame',name:'Корона сверхновой',icon:'☀️',cost:0,desc:'Золотисто-оранжевая рамка профиля.',hue:28,rewardFloors:50,rarity:'ЭПИЧЕСКАЯ'},
    {id:'tower-quantum',type:'tower',name:'Квантовый спектр',icon:'🪬',cost:0,desc:'Редкий ультрафиолетовый цвет башни.',hue:265,rewardFloors:75,rarity:'ЛЕГЕНДАРНАЯ'},
    {id:'scene-singularity',type:'scene',name:'Сингулярность',icon:'🌀',cost:0,desc:'Тёмное ядро с сиянием далёкой галактики.',rewardFloors:100,rarity:'ЛЕГЕНДАРНАЯ'}
  ];
  const cosmeticDefaults = {avatar:'avatar-default',tower:'tower-purple',scene:'scene-night',frame:'frame-purple',effect:'effect-neon'};
  function equippedItem(type) { return cosmetics.find(item => item.id === state.cosmeticsEquipped[type]) || cosmetics.find(item => item.id === cosmeticDefaults[type]); }
  function avatarArtwork(item, className) { return '<img class="'+className+' pixel-avatar" src="assets/avatars/pixel-'+item.id+'.svg" alt="'+escapeHtml(item.name)+'" draggable="false">'; }
  function renderCustomization() {
    const root=$('#customize-list'); if(!root)return;
    $('#customize-balance').textContent=state.credits.toLocaleString('ru-RU')+' КР.';
    const avatar=equippedItem('avatar'),tower=equippedItem('tower'),scene=equippedItem('scene'),frame=equippedItem('frame');
    $('#player-avatar').innerHTML=avatarArtwork(avatar,'profile-avatar-art'); $('#player-avatar').style.borderColor='hsl('+(frame.hue||284)+' 100% 72%)'; $('#player-avatar').style.boxShadow='0 0 16px hsl('+(frame.hue||284)+' 100% 55% / .32)';
    $('#custom-preview-avatar').innerHTML=avatarArtwork(avatar,'preview-avatar-art'); $('#custom-preview-avatar').style.border='2px solid hsl('+(frame.hue||284)+' 100% 72%)';
    $('#custom-preview-name').textContent=avatar.name; $('#custom-preview-theme').textContent=tower.name+' · '+scene.name; $('#custom-preview-tower').style.color='hsl('+(tower.hue||284)+' 100% 70%)';
    const milestones=[{"floors":10,"id":"frame-crimson","name":"Кровавый контур","icon":"🩸","desc":"Эксклюзивная алая рамка за первый серьёзный рекорд.","rarity":"РЕДКАЯ"},{"floors":20,"id":"tower-emerald","name":"Изумрудный реактор","icon":"💚","desc":"Редкое зелёное свечение башни.","rarity":"РЕДКАЯ"},{"floors":30,"id":"scene-abyss","name":"Бездна","icon":"🌑","desc":"Глубокий космос с холодным свечением.","rarity":"ЭПИЧЕСКАЯ"},{"floors":40,"id":"effect-prism","name":"Призматический разлом","icon":"🔷","desc":"Стеклянный перелив граней с холодным бликом.","rarity":"ЭПИЧЕСКАЯ"},{"floors":50,"id":"frame-solar","name":"Корона сверхновой","icon":"☀️","desc":"Золотисто-оранжевая рамка профиля.","rarity":"ЭПИЧЕСКАЯ"},{"floors":75,"id":"tower-quantum","name":"Квантовый спектр","icon":"🪬","desc":"Редкий ультрафиолетовый цвет башни.","rarity":"ЛЕГЕНДАРНАЯ"},{"floors":100,"id":"scene-singularity","name":"Сингулярность","icon":"🌀","desc":"Тёмное ядро с сиянием далёкой галактики.","rarity":"ЛЕГЕНДАРНАЯ"}];
    const next=milestones.find(item=>state.maxFloors<item.floors);
    const progress=next?Math.min(100,Math.floor(state.maxFloors/next.floors*100)):100;
    const rewardPanel='<section class="achievement-panel"><div class="achievement-head"><div><p class="eyebrow">РЕКОРД: '+state.maxFloors+' ЭТАЖЕЙ</p><h2>НАГРАДЫ ЗА ДОСТИЖЕНИЯ</h2></div><span class="achievement-count">'+milestones.filter(item=>state.maxFloors>=item.floors).length+'/'+milestones.length+'</span></div><p class="achievement-note">'+(next?'До следующей награды «'+next.name+'» осталось '+(next.floors-state.maxFloors)+' этажей.':'Все награды открыты — легенда CyberPrime!')+'</p><div class="achievement-track"><span style="width:'+progress+'%"></span></div><div class="achievement-grid">'+milestones.map(item=>{const unlocked=state.maxFloors>=item.floors,owned=state.cosmeticsOwned.includes(item.id);return '<article class="achievement-card '+(unlocked?'is-unlocked':'is-locked')+'"><div class="achievement-icon">'+(unlocked?item.icon:'🔒')+'</div><div class="achievement-info"><strong>'+item.name+'</strong><span>'+item.floors+' ЭТАЖЕЙ · '+item.rarity+'</span><small>'+(unlocked?'ПРЕДМЕТ ОТКРЫТ':item.desc)+'</small></div><span class="achievement-state">'+(unlocked?'✓':'🔒')+'</span></article>';}).join('')+'</div></section>';
    const groups=[['avatar','АВАТАРЫ'],['tower','ЦВЕТ БАШНИ'],['scene','ИГРОВЫЕ МИРЫ'],['frame','РАМКИ ПРОФИЛЯ'],['effect','ЭФФЕКТЫ БЛОКОВ']];
    root.innerHTML=rewardPanel+groups.map(([type,title])=>'<section class="cosmetic-section"><h2>'+title+'</h2><div class="cosmetic-grid">'+cosmetics.filter(item=>item.type===type).map(item=>{const owned=state.cosmeticsOwned.includes(item.id),active=state.cosmeticsEquipped[type]===item.id,locked=item.rewardFloors&&state.maxFloors<item.rewardFloors,action=active?'ИСПОЛЬЗУЕТСЯ':locked?'🔒 '+item.rewardFloors+' ЭТАЖЕЙ':owned?'ВЫБРАТЬ':item.cost.toLocaleString('ru-RU')+' КР.';return '<article class="cosmetic-card '+(active?'is-equipped':'')+(locked?' is-locked':'')+'" data-kind="'+type+'" data-cosmetic-id="'+item.id+'"><div class="cosmetic-art">'+(type==='avatar'?avatarArtwork(item,'catalog-avatar-art'):item.icon)+'</div><h3>'+item.name+'</h3><p>'+item.desc+'</p><button class="btn btn-small" type="button" data-cosmetic="'+item.id+'" '+(active||locked?'disabled':'')+'>'+action+'</button></article>';}).join('')+'</div></section>').join('');
  }
  function useCosmetic(id) { refreshState(); const item=cosmetics.find(entry=>entry.id===id); if(!item)return; const type=item.type,owned=state.cosmeticsOwned.includes(id); if(item.rewardFloors&&state.maxFloors<item.rewardFloors){showToast('НУЖНО ДОСТИЧЬ '+item.rewardFloors+' ЭТАЖЕЙ');return;} if(!owned&&state.credits<item.cost){showToast('НЕ ХВАТАЕТ '+(item.cost-state.credits)+' КР.');return;} const previous={credits:state.credits,owned:state.cosmeticsOwned.slice(),equipped:{...state.cosmeticsEquipped}}; if(!owned){state.credits-=item.cost;state.cosmeticsOwned.push(id);} state.cosmeticsEquipped[type]=id; if(!saveState()){state.credits=previous.credits;state.cosmeticsOwned=previous.owned;state.cosmeticsEquipped=previous.equipped;return;} render();renderCustomization();if(window.CyberPrimeGame)window.CyberPrimeGame.draw();showToast(owned?'ОБРАЗ ОБНОВЛЁН':'ПОКУПКА СОХРАНЕНА — '+item.name);}

  // Horizontal swipe navigation between the four main mobile tabs.
  const tabOrder = ['game', 'terminal', 'customize', 'inventory'];
  const mainContent = $('.main-content');
  let tabSwipeStart = null;
  if (mainContent) {
    mainContent.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || event.button !== 0 || event.target.closest('button, a, input, textarea, select')) {
        tabSwipeStart = null;
        return;
      }
      tabSwipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }, { passive: true });
    mainContent.addEventListener('pointerup', event => {
      if (!tabSwipeStart || tabSwipeStart.id !== event.pointerId) return;
      const dx = event.clientX - tabSwipeStart.x;
      const dy = event.clientY - tabSwipeStart.y;
      tabSwipeStart = null;
      if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      const active = $('.view.active');
      const current = active ? tabOrder.indexOf(active.id.replace('view-', '')) : -1;
      if (current < 0) return;
      const next = current + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < tabOrder.length) navigate(tabOrder[next]);
    }, { passive: true });
    mainContent.addEventListener('pointercancel', () => { tabSwipeStart = null; }, { passive: true });
  }

  function navigate(tab) {
    if (!['game', 'terminal', 'customize', 'inventory'].includes(tab)) return;
    const views = [...document.querySelectorAll('.view')];
    const currentView = $('.view.active');
    const currentIndex = currentView ? tabOrder.indexOf(currentView.id.replace('view-', '')) : -1;
    const nextIndex = tabOrder.indexOf(tab);
    const nextView = $('#view-' + tab);
    if (currentView !== nextView) {
      const direction = currentIndex < 0 || nextIndex > currentIndex ? 'from-right' : 'from-left';
      views.forEach(view => {
        view.classList.remove('active', 'slide-from-right', 'slide-from-left');
        if (view === nextView) view.classList.add('active', 'slide-' + direction);
      });
    }
    document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    if (tab === 'terminal') renderTerminal();
    if (tab === 'inventory') renderInventory();
    if (tab === 'customize') renderCustomization();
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
      const rawCategory = String(prize.tag || 'PC');
      const category = escapeHtml(rawCategory);
      const platformKey = /epic/i.test(rawCategory) ? 'epic' : /gog/i.test(rawCategory) ? 'gog' : /steam/i.test(rawCategory) ? 'steam' : 'pc';
      const platformIcon = platformKey === 'steam' ? '◉' : platformKey === 'epic' ? 'E' : platformKey === 'gog' ? 'G' : '⌘';
      const platformLabel = platformKey === 'steam' ? 'STEAM' : platformKey === 'epic' ? 'EPIC GAMES' : platformKey === 'gog' ? 'GOG' : 'PC';
      return '<article class="prize-card">' +
        '<div class="prize-art prize-art-' + platformKey + '"><span class="prize-number">' + String(index + 1).padStart(2, '0') + '</span><span class="platform-emblem" aria-label="' + platformLabel + '">' + platformIcon + '</span><span class="platform-caption">' + platformLabel + '</span></div>' +
        '<p class="eyebrow">' + category + '</p><h2>' + escapeHtml(prize.title) + '</h2><p>' + escapeHtml(prize.desc) + '</p>' +
        '<div class="prize-buy"><strong>' + prize.cost.toLocaleString('ru-RU') + ' <small>КР.</small></strong>' +
        '<button class="btn btn-small" type="button" data-buy="' + escapeHtml(prize.id) + '"' + (owned || !enough ? ' disabled' : '') + '>' + (owned ? 'ПОЛУЧЕНО' : enough ? 'ОБМЕНЯТЬ' : 'НЕ ХВАТАЕТ КРЕДИТОВ') + '</button></div>' +
        (!owned && !enough ? '<p class="need-more">Нужно ещё ' + (prize.cost - state.credits).toLocaleString('ru-RU') + ' кредитов</p>' : '') +
        '</article>';
    }).join('');
  }

  function buyPrize(id) {
    refreshState();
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
      version: 3,
      playerId: state.playerId,
      nickname: state.nickname,
      revision: state.revision + 1,
      credits: state.credits - prize.cost,
      lastDailyBonus: state.lastDailyBonus,
      lastDailyBonusAt: state.lastDailyBonusAt,
      inventory: [id, ...state.inventory.filter(item => item !== id)],
      prizeDetails: { ...(state.prizeDetails || {}), [id]: { ...prize } },
      paidRuns: state.paidRuns.slice(-500),
      testBalanceReset: state.testBalanceReset,
      achievementResetV1: state.achievementResetV1,
      maxFloors: state.maxFloors,
      cosmeticsOwned: state.cosmeticsOwned.slice(),
      cosmeticsEquipped: { ...state.cosmeticsEquipped }
    };
    const previousPrimary = localStorage.getItem(STORAGE_KEY);
    const previousBackup = localStorage.getItem(BACKUP_KEY);
    try {
      const snapshot = JSON.stringify(nextState);
      localStorage.setItem(BACKUP_KEY, snapshot);
      localStorage.setItem(STORAGE_KEY, snapshot);
    } catch (error) {
      try {
        if (previousBackup === null) localStorage.removeItem(BACKUP_KEY);
        else localStorage.setItem(BACKUP_KEY, previousBackup);
        if (previousPrimary === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, previousPrimary);
      } catch (rollbackError) {
        console.error('CyberPrime: не удалось восстановить сохранение после покупки.', rollbackError);
      }
      console.error('CyberPrime: не удалось сохранить покупку.', error);
      showToast('ПОКУПКА НЕ СОХРАНЕНА — КРЕДИТЫ НЕ СПИСАНЫ');
      return;
    }
    state.revision = nextState.revision;
    state.credits = nextState.credits;
    state.inventory = nextState.inventory;
    render();
    navigate('inventory');
    showToast('ПРОМОКОД ПОЛУЧЕН И СОХРАНЁН В ХРАНИЛИЩЕ');
  }

  function renderInventory() {
    const root = $('#inventory-list');
    if (!root) return;
    const items = state.inventory.map(id => (state.prizeDetails && state.prizeDetails[id]) || promos.find(item => item.id === id) || {
      id, title: 'ПРОМОКОД В ХРАНИЛИЩЕ', desc: 'Промокод сохранён, но его карточка временно отсутствует в каталоге.', code: '', url: '', tag: 'СОХРАНЁННЫЙ ПРИЗ'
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
    const prizeCount = $('#available-prizes-count');
    if (prizeCount) prizeCount.textContent = String(promos.length);
    renderWallet();
    renderPlayerProfile();
    renderDailyBonus();
    renderTerminal();
    renderInventory();
    renderCustomization();
  }

  function awardGameRun(floors, suggestedPayout, runId, chipEarned) {
    refreshState();
    const game = window.CyberPrimeGame;
    const count = Math.floor(Number(floors));
    // Accept a reward only from the currently completed game state, not from an arbitrary console call.
    if (!game || game.running || !game.roundPaid || game.roundId !== runId ||
        !Number.isSafeInteger(count) || count < 0 || count !== game.score ||
        !Array.isArray(game.blocks) || game.blocks.length !== count + 1 ||
        typeof runId !== 'string' || !/^run-[0-9]+-[a-z0-9]+$/.test(runId) ||
        state.paidRuns.includes(runId)) return 0;
    const hasChip = chipEarned === true && game.chipEarned === true;
    const payout = Math.max(5, count) + (hasChip ? 5 : 0);
    const previous={credits:state.credits,paidRuns:state.paidRuns.slice(),maxFloors:state.maxFloors,owned:state.cosmeticsOwned.slice()};
    state.credits += payout;
    state.paidRuns.push(runId);
    if (state.paidRuns.length > 500) state.paidRuns = state.paidRuns.slice(-500);
    state.maxFloors=Math.max(state.maxFloors,count);
    const rewards=[{"floors":10,"id":"frame-crimson","name":"Кровавый контур"},{"floors":20,"id":"tower-emerald","name":"Изумрудный реактор"},{"floors":30,"id":"scene-abyss","name":"Бездна"},{"floors":40,"id":"effect-prism","name":"Призматический разлом"},{"floors":50,"id":"frame-solar","name":"Корона сверхновой"},{"floors":75,"id":"tower-quantum","name":"Квантовый спектр"},{"floors":100,"id":"scene-singularity","name":"Сингулярность"}];
    const unlocked=rewards.filter(item=>previous.maxFloors<item.floors&&state.maxFloors>=item.floors&&!state.cosmeticsOwned.includes(item.id));
    unlocked.forEach(item=>state.cosmeticsOwned.push(item.id));
    if (!saveState()) {
      state.credits=previous.credits;
      state.paidRuns=previous.paidRuns;
      state.maxFloors=previous.maxFloors;
      state.cosmeticsOwned=previous.owned;
      return 0;
    }
    render();
    if(unlocked.length)showToast('НОВАЯ НАГРАДА: '+unlocked.map(item=>item.name).join(', '));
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
    getBalance: () => state.credits,
    getCustomization: () => ({ tower: equippedItem('tower'), scene: equippedItem('scene'), effect: equippedItem('effect') })
  };
  if (window.CyberPrimeGame) {
    window.CyberPrimeGame.onGameOver = (floors, payout, runId, chipEarned) => awardGameRun(floors, payout, runId, chipEarned);
  }

  document.addEventListener('click', event => {
    const tabButton = event.target.closest('[data-tab]');
    const tabLink = event.target.closest('[data-tab-link]');
    const buyButton = event.target.closest('[data-buy]');
    const copyButton = event.target.closest('[data-copy]');
    const goButton = event.target.closest('[data-go]');
    const cosmeticButton = event.target.closest('[data-cosmetic]');
    if (tabButton) navigate(tabButton.dataset.tab);
    if (tabLink) { event.preventDefault(); navigate(tabLink.dataset.tabLink); }
    if (buyButton) buyPrize(buyButton.dataset.buy);
    if (copyButton) copyCode(copyButton.dataset.copy);
    if (goButton) navigate(goButton.dataset.go);
    if (cosmeticButton) useCosmetic(cosmeticButton.dataset.cosmetic);
    if (event.target.closest('[data-reload-promos]')) loadPromos();
  });

  $('#daily-bonus').addEventListener('click', claimDailyBonus);
  const saveNicknameButton = $('#save-player-nickname');
  if (saveNicknameButton) saveNicknameButton.addEventListener('click', saveNickname);
  const nicknameInput = $('#player-nickname');
  if (nicknameInput) nicknameInput.addEventListener('keydown', event => { if (event.key === 'Enter') saveNickname(); });
  const copyPlayerId = $('#copy-player-id');
  if (copyPlayerId) copyPlayerId.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(state.playerId);
      else {
        const field = document.createElement('textarea'); field.value = state.playerId;
        field.style.position = 'fixed'; field.style.opacity = '0'; document.body.appendChild(field);
        field.select(); const ok = document.execCommand('copy'); field.remove(); if (!ok) throw new Error('copy failed');
      }
      showToast('ID СКОПИРОВАН');
    } catch (_) { showToast('ТВОЙ ID: ' + state.playerId); }
  });
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY) {
      const updated = loadState();
      state.playerId = updated.playerId;
      state.nickname = updated.nickname;
      state.credits = updated.credits;
      state.lastDailyBonus = updated.lastDailyBonus;
      state.inventory = updated.inventory;
      state.paidRuns = updated.paidRuns;
      state.lastDailyBonusAt = updated.lastDailyBonusAt;
      state.revision = updated.revision;
      state.cosmeticsOwned = updated.cosmeticsOwned;
      state.cosmeticsEquipped = updated.cosmeticsEquipped;
      render();
    }
  });

  let lastTouchEnd = 0;
  document.addEventListener('touchend', event => {
    const now = Date.now();
    if (now - lastTouchEnd <= 280) event.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  // One-time cleanup after achievement testing: preserve ordinary cosmetics and all wallet data.
  const achievementRewardIds = ['frame-crimson','tower-emerald','scene-abyss','effect-prism','frame-solar','tower-quantum','scene-singularity'];
  if (state.achievementResetV1 !== 1) {
    state.maxFloors = 0;
    state.cosmeticsOwned = state.cosmeticsOwned.filter(id => !achievementRewardIds.includes(id));
    if (achievementRewardIds.includes(state.cosmeticsEquipped.frame)) state.cosmeticsEquipped.frame = 'frame-purple';
    if (achievementRewardIds.includes(state.cosmeticsEquipped.tower)) state.cosmeticsEquipped.tower = 'tower-purple';
    if (achievementRewardIds.includes(state.cosmeticsEquipped.scene)) state.cosmeticsEquipped.scene = 'scene-night';
    if (achievementRewardIds.includes(state.cosmeticsEquipped.effect)) state.cosmeticsEquipped.effect = 'effect-neon';
    state.achievementResetV1 = 1;
    saveState();
  }

  handleInstallPrompt();
  render();
  initVKBridge();
  loadPromos();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker registration failed:', error)));
  }
})();