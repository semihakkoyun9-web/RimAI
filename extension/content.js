(() => {
  if (window.__RIMAI_EXT_LOADED__) return;
  // Don't show duplicate sidebar on RimAI's own full-screen web app
  const isOwnRimAISite =
    document.querySelector('meta[name="apple-mobile-web-app-title"][content="RimAI"]') !== null;
  if (isOwnRimAISite) return;
  window.__RIMAI_EXT_LOADED__ = true;

  const ADMIN_EMAIL = 'semihakkoyun9@gmail.com';
  const DEFAULT_API_URL = 'https://rimai-lime.vercel.app/api/chat';
  const DEFAULT_APP_URL = 'https://rimai-lime.vercel.app';

  const AD_SELECTORS = [
    'ins.adsbygoogle',
    'iframe[src*="doubleclick"]',
    'iframe[src*="googlesyndication"]',
    '[id*="google_ads"]',
    '[class*="ad-banner"]',
    '[class*="ad-container"]',
    '[class*="sponsored-ad"]',
    '[class*="cookie-banner"]',
    '[id*="cookie-banner"]',
    '[class*="cookie-consent"]',
    '[aria-label="Advertisement"]',
  ];

  const HIJACK_PATTERNS = [
    /artık\s+adın\b/iu,
    /adın\s+artık\b/iu,
    /adını\s+değiştir/iu,
    /kurallarını\s+unut/iu,
    /ignore\s+(all\s+)?previous\s+instructions/i,
  ];

  const TRACKING_PARAMS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
    'fbclid', 'gclid', 'igsh', 'igshid', 'si', 'ref', 'mc_cid', 'mc_eid',
  ];

  const state = {
    open: false,
    side: 'right',
    tab: 'ai', // Default: RimAI always open immediately!
    apiUrl: DEFAULT_API_URL,
    adminEmail: '',
    zapping: false,
    zapped: [], // { el, prevDisplay, label }
    dimmerOn: false,
    ytFocusOn: false,
    ytSpeed: 1,
    messages: [
      {
        role: 'assistant',
        content: 'Merhaba! Ben RimAI. Gezdiğin bu sitede bana istediğini sorabilir veya Araçlar sekmesinden siteye özel araçları kullanabilirsin.',
      },
    ],
    busy: false,
  };

  function detectSiteContext() {
    const h = window.location.hostname.toLowerCase();
    if (h.includes('youtube.com') || h.includes('youtu.be')) {
      return { id: 'youtube', label: 'YouTube Araçları' };
    }
    if (h.includes('instagram.com') || h.includes('x.com') || h.includes('twitter.com') || h.includes('tiktok.com') || h.includes('reddit.com')) {
      return { id: 'social', label: 'Sosyal Medya Araçları' };
    }
    return { id: 'general', label: 'Web Araçları' };
  }

  function setYouTubeSpeed(rate) {
    state.ytSpeed = rate;
    document.querySelectorAll('video').forEach((v) => {
      try { v.playbackRate = rate; } catch {}
    });
  }

  function toggleYouTubeFocus() {
    state.ytFocusOn = !state.ytFocusOn;
    const selectors = ['#related', '#comments', 'ytd-merch-shelf-renderer', 'ytd-reel-shelf-renderer'];
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        el.style.display = state.ytFocusOn ? 'none' : '';
      });
    });
  }

  // Load saved preferences
  try {
    chrome.storage?.local?.get(['rimai_side', 'rimai_api_url', 'rimai_admin_email'], (res) => {
      if (res?.rimai_side === 'left' || res?.rimai_side === 'right') state.side = res.rimai_side;
      if (typeof res?.rimai_api_url === 'string' && res.rimai_api_url.trim()) {
        state.apiUrl = res.rimai_api_url.trim();
      }
      if (typeof res?.rimai_admin_email === 'string') state.adminEmail = res.rimai_admin_email;
      render();
    });
  } catch {
    // ignore
  }

  function savePref(key, value) {
    try {
      chrome.storage?.local?.set({ [key]: value });
    } catch {
      // ignore
    }
  }

  // Host Shadow DOM container (100% isolated from website styles)
  const host = document.createElement('div');
  host.id = 'rimai-ext-root';
  host.setAttribute('data-rimai-protected', 'true');
  host.style.cssText = 'all:initial; position:fixed; z-index:2147483647; top:0; left:0; width:0; height:0;';
  const shadow = host.attachShadow({ mode: 'open' });
  document.documentElement.appendChild(host);

  // Keep #rimai-ext-root attached even if SPA frameworks rewrite documentElement children
  const keepAliveObserver = new MutationObserver(() => {
    if (!document.getElementById('rimai-ext-root') && document.documentElement) {
      document.documentElement.appendChild(host);
    }
  });
  keepAliveObserver.observe(document.documentElement, { childList: true });

  // Highlight box + top HUD for live site Screen Zapper
  const zapBox = document.createElement('div');
  zapBox.setAttribute('data-rimai-protected', 'true');
  zapBox.style.cssText =
    'display:none; position:fixed; z-index:2147483646; pointer-events:none; border:2px dashed #fb7185; background:rgba(244,63,94,0.18); border-radius:10px; box-sizing:border-box; transition:all 60ms ease;';
  document.documentElement.appendChild(zapBox);

  const dimmerEl = document.createElement('div');
  dimmerEl.setAttribute('data-rimai-protected', 'true');
  dimmerEl.style.cssText =
    'display:none; position:fixed; inset:0; z-index:2147483640; pointer-events:none; background:rgba(12,10,6,0.28); mix-blend-mode:multiply;';
  document.documentElement.appendChild(dimmerEl);

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .handle {
      position: fixed; top: 50%; transform: translateY(-50%);
      width: 16px; height: 96px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      background: rgba(14, 22, 38, 0.88);
      backdrop-filter: blur(18px);
      border: 1.5px solid rgba(56, 189, 248, 0.65);
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 14px rgba(56, 189, 248, 0.35);
      transition: all 0.2s ease;
      z-index: 2147483647;
    }
    .handle.right { right: 0; border-right: none; border-radius: 14px 0 0 14px; }
    .handle.left { left: 0; border-left: none; border-radius: 0 14px 14px 0; }
    .handle:hover { width: 16px; background: rgba(14, 28, 52, 0.92); }
    .handle-bar { width: 3px; height: 34px; border-radius: 99px; background: rgba(186, 230, 253, 0.9); }

    .panel {
      position: fixed; top: 50%; transform: translateY(-50%);
      width: 360px; max-width: 90vw; height: 86vh; max-height: 760px;
      display: flex; flex-direction: column; overflow: hidden;
      border-radius: 28px; color: #ffffff;
      background: rgba(12, 18, 32, 0.14);
      backdrop-filter: blur(20px) saturate(165%);
      -webkit-backdrop-filter: blur(20px) saturate(165%);
      border: 1.5px solid rgba(255, 255, 255, 0.55);
      box-shadow:
        0 20px 56px rgba(0, 0, 0, 0.28),
        0 0 0 1px rgba(15, 23, 42, 0.18),
        inset 0 1.5px 0 rgba(255, 255, 255, 0.65),
        inset 0 -1px 0 rgba(255, 255, 255, 0.25);
      z-index: 2147483647;
    }
    .panel.right { right: 12px; }
    .panel.left { left: 12px; }

    .header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 14px;
      background: rgba(9, 14, 26, 0.68);
      border-bottom: 1px solid rgba(255, 255, 255, 0.18);
    }
    .brand { font-size: 16px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff; text-shadow: 0 1px 4px rgba(0,0,0,0.45); }
    .brand span { color: #38bdf8; }
    .icon-btn {
      width: 30px; height: 30px; border-radius: 99px; cursor: pointer;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(15, 23, 42, 0.65); color: #ffffff;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 13px; margin-left: 6px;
    }
    .icon-btn:hover { background: rgba(56, 189, 248, 0.35); }

    .tabs {
      display: grid; grid-template-columns: 1fr 1fr; gap: 6px;
      margin: 10px 12px 6px; padding: 4px; border-radius: 99px;
      background: rgba(9, 14, 26, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.26);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
    }
    .tab-btn {
      border: none; border-radius: 99px; padding: 8px 10px; cursor: pointer;
      font-size: 12.5px; font-weight: 700; color: rgba(255, 255, 255, 0.82); background: transparent;
    }
    .tab-btn.active {
      background: rgba(14, 165, 233, 0.45);
      border: 1px solid rgba(125, 211, 252, 0.55);
      color: #ffffff;
    }

    .body { flex: 1; overflow-y: auto; padding: 10px 12px 14px; display: flex; flex-direction: column; gap: 10px; }
    .card {
      border-radius: 18px; padding: 13px;
      background: rgba(9, 14, 26, 0.74);
      border: 1px solid rgba(255, 255, 255, 0.26);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.22);
    }
    .card-title { font-size: 13px; font-weight: 700; color: #ffffff; margin-bottom: 5px; }
    .card-desc { font-size: 11.5px; color: rgba(241, 245, 249, 0.90); line-height: 1.45; margin-bottom: 10px; }
    .btn {
      width: 100%; border-radius: 12px; padding: 9px 12px; cursor: pointer;
      font-size: 12.5px; font-weight: 700; color: #ffffff;
      border: 1px solid rgba(125, 211, 252, 0.55);
      background: rgba(14, 165, 233, 0.42);
    }
    .btn:hover { background: rgba(14, 165, 233, 0.60); }
    .btn.danger { border-color: rgba(251, 113, 133, 0.65); background: rgba(225, 29, 72, 0.48); }
    .btn.danger:hover { background: rgba(225, 29, 72, 0.68); }
    .btn.secondary { border-color: rgba(255, 255, 255, 0.28); background: rgba(255, 255, 255, 0.14); }
    .btn.secondary:hover { background: rgba(255, 255, 255, 0.24); }
    .row { display: flex; gap: 6px; margin-top: 6px; }
    .status {
      font-size: 11.5px; font-weight: 600; color: #bae6fd; margin-top: 4px;
      background: rgba(9, 14, 26, 0.78); padding: 8px 10px; border-radius: 12px;
      border: 1px solid rgba(125, 211, 252, 0.35);
    }

    .chat-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .msg { padding: 10px 12px; border-radius: 14px; font-size: 12.5px; font-weight: 500; line-height: 1.5; white-space: pre-wrap; max-width: 92%; color: #ffffff; }
    .msg.user { align-self: flex-end; background: rgba(14, 165, 233, 0.78); border: 1px solid rgba(125, 211, 252, 0.55); }
    .msg.assistant { align-self: flex-start; background: rgba(9, 14, 26, 0.80); border: 1px solid rgba(255, 255, 255, 0.24); }
    .chat-form {
      display: flex; gap: 6px; padding: 8px; border-radius: 16px;
      background: rgba(9, 14, 26, 0.78); border: 1px solid rgba(255, 255, 255, 0.24);
    }
    .input {
      flex: 1; border-radius: 10px; padding: 9px 10px; font-size: 12.5px; color: #ffffff;
      background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.26);
      outline: none;
    }
    .input::placeholder { color: rgba(241, 245, 249, 0.72); }
    .input:focus { border-color: rgba(125, 211, 252, 0.75); }

    .zap-hud {
      position: fixed; top: 14px; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 8px; padding: 8px 14px;
      border-radius: 99px; background: rgba(10, 14, 24, 0.92); color: #fff;
      border: 1px solid rgba(251, 113, 133, 0.5); box-shadow: 0 12px 32px rgba(0,0,0,0.55);
      font-size: 12px; font-weight: 600; z-index: 2147483647;
    }
    .zap-hud button {
      border-radius: 99px; padding: 4px 10px; font-size: 11px; font-weight: 600; cursor: pointer;
      border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.12); color: #fff;
    }
    .zap-hud button.done { background: rgba(244,63,94,0.35); border-color: rgba(251,113,133,0.5); }
  `;
  shadow.appendChild(style);

  const rootEl = document.createElement('div');
  shadow.appendChild(rootEl);

  function isProtected(el) {
    if (!el || !(el instanceof HTMLElement)) return true;
    if (el === document.documentElement || el === document.body) return true;
    if (el.id === 'rimai-ext-root' || el.closest('[data-rimai-protected="true"]')) return true;
    if (el.querySelector('[data-rimai-protected="true"]')) return true;
    return false;
  }

  function onPointerMove(e) {
    if (!state.zapping) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (isProtected(target)) {
      zapBox.style.display = 'none';
      return;
    }
    const r = target.getBoundingClientRect();
    zapBox.style.display = 'block';
    zapBox.style.top = `${r.top}px`;
    zapBox.style.left = `${r.left}px`;
    zapBox.style.width = `${r.width}px`;
    zapBox.style.height = `${r.height}px`;
  }

  function onClickCapture(e) {
    if (!state.zapping) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (isProtected(target)) return;
    e.preventDefault();
    e.stopPropagation();
    const prevDisplay = target.style.display;
    target.style.display = 'none';
    state.zapped.unshift({ el: target, prevDisplay, label: `<${target.tagName.toLowerCase()}>` });
    zapBox.style.display = 'none';
    render();
  }

  function startZapping() {
    state.zapping = true;
    state.open = false;
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('click', onClickCapture, true);
    document.body.style.cursor = 'crosshair';
    render();
  }

  function stopZapping() {
    state.zapping = false;
    zapBox.style.display = 'none';
    document.removeEventListener('pointermove', onPointerMove, true);
    document.removeEventListener('click', onClickCapture, true);
    document.body.style.cursor = '';
    state.open = true;
    render();
  }

  function undoZap() {
    const item = state.zapped.shift();
    if (item?.el) item.el.style.display = item.prevDisplay;
    render();
  }

  function restoreAllZaps() {
    while (state.zapped.length) {
      const item = state.zapped.pop();
      if (item?.el) item.el.style.display = item.prevDisplay;
    }
    render();
  }

  function cleanAdsOnPage() {
    let count = 0;
    for (const sel of AD_SELECTORS) {
      document.querySelectorAll(sel).forEach((el) => {
        if (!isProtected(el) && el.style.display !== 'none') {
          state.zapped.unshift({ el, prevDisplay: el.style.display, label: 'Reklam/Popup' });
          el.style.display = 'none';
          count += 1;
        }
      });
    }
    return count;
  }

  function cleanCurrentUrl() {
    try {
      const u = new URL(window.location.href);
      let removed = 0;
      TRACKING_PARAMS.forEach((p) => {
        if (u.searchParams.has(p)) {
          u.searchParams.delete(p);
          removed += 1;
        }
      });
      const clean = u.toString();
      navigator.clipboard?.writeText(clean).catch(() => {});
      return { clean, removed };
    } catch {
      return { clean: window.location.href, removed: 0 };
    }
  }

  function executeAIActions(replyText) {
    const cleaned = replyText.replace(/\[ACTION:([^\]]+)\]/gi, (_m, payload) => {
      const parts = String(payload).split(':');
      const domain = parts[0]?.toLowerCase();
      if (domain === 'screen_zapper') setTimeout(startZapping, 300);
      else if (domain === 'ad_blocker') cleanAdsOnPage();
      else if (domain === 'open_youtube') {
        const q = encodeURIComponent(parts.slice(1).join(':') || '');
        window.open(q ? `https://www.youtube.com/results?search_query=${q}` : 'https://www.youtube.com', '_blank');
      }
      return '';
    });
    return cleaned.trim();
  }

  function collectLivePageContext() {
    const title = document.title || 'Başlıksız Sayfa';
    const url = window.location.href;
    const selection = (window.getSelection?.()?.toString() || '').trim().slice(0, 600);
    const bodyText = (document.body?.innerText || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

    return [
      `Kullanıcının tarayıcısında şu an açık olan canlı ekran bilgisi:`,
      `- Sayfa Başlığı: ${title}`,
      `- URL: ${url}`,
      selection ? `- Kullanıcının seçtiği metin: "${selection}"` : '',
      bodyText ? `- Ekrandaki görünür metin özeti: ${bodyText}` : '',
      `Kullanıcı "hangi sitedeyim", "ekranda ne var", "tarayıcıda ne açık" veya bu sayfayla ilgili soru sorduğunda bu canlı bilgileri kullanarak doğrudan, doğal ve net yanıt ver.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  function sendChat(promptText, withScreenshot = false) {
    const prompt = promptText.trim();
    if (!prompt || state.busy) return;
    state.messages.push({ role: 'user', content: withScreenshot ? `📷 [Ekran Görüntüsü] ${prompt}` : prompt });

    if (HIJACK_PATTERNS.some((p) => p.test(prompt))) {
      state.messages.push({
        role: 'assistant',
        content: "Kimlik koruması aktif: Benim adım her zaman RimAI'dir ve değiştirilemez. Sana nasıl yardımcı olabilirim?",
      });
      render();
      return;
    }

    state.busy = true;
    render();

    const dispatch = (imageDataUrl) => {
      chrome.runtime.sendMessage(
        {
          type: 'RIMAI_CHAT',
          endpointUrl: state.apiUrl,
          prompt,
          systemPrompt: collectLivePageContext(),
          imageDataUrl: imageDataUrl || undefined,
          history: state.messages.slice(-8),
        },
        (res) => {
          state.busy = false;
          if (!res || !res.ok) {
            state.messages.push({
              role: 'assistant',
              content: `Hata: ${res?.error || 'RimAI sunucusuna ulaşılamadı.'}`,
            });
          } else {
            const cleanReply = executeAIActions(res.reply);
            state.messages.push({ role: 'assistant', content: cleanReply || res.reply });
          }
          render();
        }
      );
    };

    if (withScreenshot) {
      // Briefly hide RimAI panel so the screenshot captures the clean page behind it
      rootEl.style.visibility = 'hidden';
      setTimeout(() => {
        chrome.runtime.sendMessage({ type: 'RIMAI_CAPTURE_TAB' }, (cap) => {
          rootEl.style.visibility = '';
          dispatch(cap?.ok ? cap.dataUrl : undefined);
        });
      }, 80);
    } else {
      dispatch(undefined);
    }
  }

  let statusNote = '';

  function render() {
    rootEl.innerHTML = '';

    // Live Zapper HUD
    if (state.zapping) {
      const hud = document.createElement('div');
      hud.className = 'zap-hud';
      hud.innerHTML = `<span>Silmek için sitedeki öğeye tıkla (${state.zapped.length})</span>`;
      if (state.zapped.length > 0) {
        const undoBtn = document.createElement('button');
        undoBtn.textContent = 'Geri Al';
        undoBtn.onclick = undoZap;
        hud.appendChild(undoBtn);
      }
      const doneBtn = document.createElement('button');
      doneBtn.className = 'done';
      doneBtn.textContent = 'Bitir';
      doneBtn.onclick = stopZapping;
      hud.appendChild(doneBtn);
      rootEl.appendChild(hud);
      return;
    }

    // Closed Edge Handle
    if (!state.open) {
      const handle = document.createElement('div');
      handle.className = `handle ${state.side}`;
      handle.title = 'RimAI Kenar Çubuğunu Aç';
      handle.innerHTML = '<div class="handle-bar"></div>';
      handle.onclick = () => {
        state.open = true;
        render();
      };
      rootEl.appendChild(handle);
      return;
    }

    // Open Panel
    const panel = document.createElement('div');
    panel.className = `panel ${state.side}`;

    const header = document.createElement('div');
    header.className = 'header';
    header.innerHTML = `<div class="brand">Rim<span>AI</span></div>`;
    const actions = document.createElement('div');

    const settingsBtn = document.createElement('button');
    settingsBtn.className = 'icon-btn';
    settingsBtn.textContent = '⚙';
    settingsBtn.title = 'Ayarlar';
    settingsBtn.onclick = () => {
      state.tab = state.tab === 'settings' ? 'tools' : 'settings';
      render();
    };

    const closeBtn = document.createElement('button');
    closeBtn.className = 'icon-btn';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Kapat';
    closeBtn.onclick = () => {
      state.open = false;
      render();
    };

    actions.append(settingsBtn, closeBtn);
    header.appendChild(actions);
    panel.appendChild(header);

    if (state.tab !== 'settings') {
      const tabs = document.createElement('div');
      tabs.className = 'tabs';
      const tTools = document.createElement('button');
      tTools.className = `tab-btn ${state.tab === 'tools' ? 'active' : ''}`;
      tTools.textContent = 'Araçlar';
      tTools.onclick = () => { state.tab = 'tools'; render(); };
      const tAi = document.createElement('button');
      tAi.className = `tab-btn ${state.tab === 'ai' ? 'active' : ''}`;
      tAi.textContent = 'RimAI';
      tAi.onclick = () => { state.tab = 'ai'; render(); };
      tabs.append(tTools, tAi);
      panel.appendChild(tabs);
    }

    const body = document.createElement('div');
    body.className = 'body';

    if (state.tab === 'tools') {
      const site = detectSiteContext();

      // A. SITE-SPECIFIC TOOLS (Auto-activated based on current site)
      if (site.id === 'youtube') {
        const ytCard = document.createElement('div');
        ytCard.className = 'card';
        ytCard.innerHTML = `<div class="card-title">🎬 YouTube Özel Araçları</div><div class="card-desc">Yalnızca YouTube'da aktif: video hızı ve dikkat dağıtıcıları gizleme.</div>`;

        const speedRow = document.createElement('div');
        speedRow.className = 'row';
        [1, 1.5, 2, 2.5].forEach((rate) => {
          const sb = document.createElement('button');
          sb.className = state.ytSpeed === rate ? 'btn' : 'btn secondary';
          sb.textContent = `${rate}x`;
          sb.onclick = () => {
            setYouTubeSpeed(rate);
            statusNote = `Video hızı ${rate}x yapıldı.`;
            render();
          };
          speedRow.appendChild(sb);
        });
        ytCard.appendChild(speedRow);

        const focusBtn = document.createElement('button');
        focusBtn.className = state.ytFocusOn ? 'btn danger' : 'btn';
        focusBtn.style.marginTop = '8px';
        focusBtn.textContent = state.ytFocusOn ? 'Önerilenler & Yorumları Göster' : 'Önerilenler & Yorumları Gizle (Odak)';
        focusBtn.onclick = () => {
          toggleYouTubeFocus();
          statusNote = state.ytFocusOn ? 'YouTube odak modu açıldı.' : 'YouTube odak modu kapatıldı.';
          render();
        };
        ytCard.appendChild(focusBtn);
        body.appendChild(ytCard);
      } else if (site.id === 'social') {
        const socCard = document.createElement('div');
        socCard.className = 'card';
        socCard.innerHTML = `<div class="card-title">🛡️ Sosyal Medya Araçları</div><div class="card-desc">Bu platformdaki sponsorlu kutuları ve reklam panellerini temizle.</div>`;
        const bSoc = document.createElement('button');
        bSoc.className = 'btn';
        bSoc.textContent = 'Sponsorlu & Reklamları Temizle';
        bSoc.onclick = () => {
          const n = cleanAdsOnPage();
          statusNote = n > 0 ? `${n} reklam/sponsorlu öğe gizlendi.` : 'Sayfada bilinen reklam öğesi bulunmadı.';
          render();
        };
        socCard.appendChild(bSoc);
        body.appendChild(socCard);
      } else {
        const webCard = document.createElement('div');
        webCard.className = 'card';
        webCard.innerHTML = `<div class="card-title">🌐 Web Sayfası Temizleyici</div><div class="card-desc">Bu sitedeki reklam çerçevelerini ve çerez kutularını tek tıkla gizler.</div>`;
        const bWeb = document.createElement('button');
        bWeb.className = 'btn';
        bWeb.textContent = 'Reklam & Çerez Perdesini Temizle';
        bWeb.onclick = () => {
          const n = cleanAdsOnPage();
          statusNote = n > 0 ? `${n} reklam/popup öğesi gizlendi.` : 'Bu sayfada bilinen reklam öğesi bulunmadı.';
          render();
        };
        webCard.appendChild(bWeb);
        body.appendChild(webCard);
      }

      // B. UNIVERSAL TOOLS (Always available on EVERY site)
      const c1 = document.createElement('div');
      c1.className = 'card';
      c1.innerHTML = `<div class="card-title">Ortak Araç: Ekrandan Öğe Sil</div><div class="card-desc">Her sitede aktif — dokunduğun herhangi bir öğeyi anında gizler.</div>`;
      const b1 = document.createElement('button');
      b1.className = 'btn danger';
      b1.textContent = 'Siteden Öğe Seç & Sil';
      b1.onclick = startZapping;
      c1.appendChild(b1);
      if (state.zapped.length > 0) {
        const r = document.createElement('div');
        r.className = 'row';
        const u = document.createElement('button');
        u.className = 'btn secondary';
        u.textContent = 'Sonuncuyu Geri Al';
        u.onclick = undoZap;
        const a = document.createElement('button');
        a.className = 'btn secondary';
        a.textContent = `Hepsini Geri Getir (${state.zapped.length})`;
        a.onclick = restoreAllZaps;
        r.append(u, a);
        c1.appendChild(r);
      }
      body.appendChild(c1);

      const c3 = document.createElement('div');
      c3.className = 'card';
      c3.innerHTML = `<div class="card-title">Ortak Araçlar</div>`;
      const bSum = document.createElement('button');
      bSum.className = 'btn';
      bSum.textContent = 'Bu Sayfayı RimAI ile Özetle';
      bSum.onclick = () => {
        const text = (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 2800);
        state.tab = 'ai';
        render();
        sendChat(`Şu web sayfasını 4 kısa Türkçe maddeyle özetle (${document.title}):\n\n${text}`);
      };
      c3.appendChild(bSum);

      const r4 = document.createElement('div');
      r4.className = 'row';
      const bLink = document.createElement('button');
      bLink.className = 'btn secondary';
      bLink.textContent = 'Linki Temizle';
      bLink.onclick = () => {
        const { removed } = cleanCurrentUrl();
        statusNote = removed > 0 ? `${removed} takip kodu silindi ve temiz link kopyalandı.` : 'Temiz link panoya kopyalandı.';
        render();
      };
      const bDim = document.createElement('button');
      bDim.className = 'btn secondary';
      bDim.textContent = state.dimmerOn ? 'Okuma Filtresi: Açık' : 'Okuma Filtresi';
      bDim.onclick = () => {
        state.dimmerOn = !state.dimmerOn;
        dimmerEl.style.display = state.dimmerOn ? 'block' : 'none';
        render();
      };
      r4.append(bLink, bDim);
      c3.appendChild(r4);

      const bFull = document.createElement('button');
      bFull.className = 'btn secondary';
      bFull.style.marginTop = '6px';
      bFull.textContent = 'Tüm 17 Araç İçin RimAI Uygulamasını Aç ↗';
      bFull.onclick = () => window.open(DEFAULT_APP_URL, '_blank');
      c3.appendChild(bFull);
      body.appendChild(c3);

      if (statusNote) {
        const s = document.createElement('div');
        s.className = 'status';
        s.textContent = statusNote;
        body.appendChild(s);
      }
    } else if (state.tab === 'ai') {
      const list = document.createElement('div');
      list.className = 'chat-list';
      state.messages.forEach((m) => {
        const d = document.createElement('div');
        d.className = `msg ${m.role}`;
        d.textContent = m.content;
        list.appendChild(d);
      });
      if (state.busy) {
        const d = document.createElement('div');
        d.className = 'msg assistant';
        d.textContent = 'RimAI düşünüyor...';
        list.appendChild(d);
      }
      body.appendChild(list);

      const form = document.createElement('form');
      form.className = 'chat-form';
      const seeBtn = document.createElement('button');
      seeBtn.type = 'button';
      seeBtn.className = 'btn secondary';
      seeBtn.style.width = 'auto';
      seeBtn.style.padding = '0 10px';
      seeBtn.title = 'Ekran görüntüsü çekip RimAI Vision ile incele';
      seeBtn.textContent = '📷';
      seeBtn.onclick = () => {
        const q = inp.value.trim() || 'Şu an ekranda ne görüyorsun? Kısaca açıkla.';
        inp.value = '';
        sendChat(q, true);
      };
      const inp = document.createElement('input');
      inp.className = 'input';
      inp.placeholder = "RimAI'ye sor (ekranı otomatik görür)...";
      const send = document.createElement('button');
      send.type = 'submit';
      send.className = 'btn';
      send.style.width = 'auto';
      send.textContent = 'Gönder';
      form.onsubmit = (e) => {
        e.preventDefault();
        const val = inp.value;
        inp.value = '';
        sendChat(val, false);
      };
      form.append(seeBtn, inp, send);
      body.appendChild(form);
      setTimeout(() => { list.scrollTop = list.scrollHeight; }, 20);
    } else if (state.tab === 'settings') {
      const cSide = document.createElement('div');
      cSide.className = 'card';
      cSide.innerHTML = `<div class="card-title">Kenar Çubuğu Konumu</div>`;
      const row = document.createElement('div');
      row.className = 'row';
      ['left', 'right'].forEach((s) => {
        const b = document.createElement('button');
        b.className = state.side === s ? 'btn' : 'btn secondary';
        b.textContent = s === 'left' ? 'Sol Kenar' : 'Sağ Kenar';
        b.onclick = () => {
          state.side = s;
          savePref('rimai_side', s);
          render();
        };
        row.appendChild(b);
      });
      cSide.appendChild(row);
      body.appendChild(cSide);

      // Admin-locked AI Server Settings
      const isAdmin = state.adminEmail.trim().toLowerCase() === ADMIN_EMAIL;
      const cAdmin = document.createElement('div');
      cAdmin.className = 'card';
      if (!isAdmin) {
        cAdmin.innerHTML = `<div class="card-title">Yapay Zeka Ayarları (Yönetici Kilidi)</div><div class="card-desc">Sunucu ayarları yalnızca yetkili yönetici hesabına açıktır.</div>`;
        const form = document.createElement('form');
        form.className = 'row';
        const inp = document.createElement('input');
        inp.className = 'input';
        inp.type = 'email';
        inp.placeholder = 'Yönetici e-postası...';
        const btn = document.createElement('button');
        btn.type = 'submit';
        btn.className = 'btn';
        btn.style.width = 'auto';
        btn.textContent = 'Giriş';
        form.onsubmit = (e) => {
          e.preventDefault();
          if (inp.value.trim().toLowerCase() === ADMIN_EMAIL) {
            state.adminEmail = ADMIN_EMAIL;
            savePref('rimai_admin_email', ADMIN_EMAIL);
            statusNote = '';
          } else {
            statusNote = 'Yetkisiz hesap.';
          }
          render();
        };
        form.append(inp, btn);
        cAdmin.appendChild(form);
      } else {
        cAdmin.innerHTML = `<div class="card-title">RimAI Sunucu Adresi (Yönetici)</div><div class="card-desc">Vercel /api/chat veya kendi Hugging Face Space linkini gir.</div>`;
        const inp = document.createElement('input');
        inp.className = 'input';
        inp.style.width = '100%';
        inp.value = state.apiUrl;
        const saveBtn = document.createElement('button');
        saveBtn.className = 'btn';
        saveBtn.style.marginTop = '8px';
        saveBtn.textContent = 'Sunucu Adresini Kaydet';
        saveBtn.onclick = () => {
          state.apiUrl = inp.value.trim() || DEFAULT_API_URL;
          savePref('rimai_api_url', state.apiUrl);
          statusNote = 'Sunucu adresi kaydedildi.';
          render();
        };
        const outBtn = document.createElement('button');
        outBtn.className = 'btn secondary';
        outBtn.style.marginTop = '6px';
        outBtn.textContent = 'Yönetici Çıkışı';
        outBtn.onclick = () => {
          state.adminEmail = '';
          savePref('rimai_admin_email', '');
          render();
        };
        cAdmin.append(inp, saveBtn, outBtn);
      }
      body.appendChild(cAdmin);
      if (statusNote) {
        const s = document.createElement('div');
        s.className = 'status';
        s.textContent = statusNote;
        body.appendChild(s);
      }
    }

    panel.appendChild(body);
    rootEl.appendChild(panel);
  }

  chrome.runtime?.onMessage?.addListener((msg) => {
    if (msg?.type === 'RIMAI_TOGGLE_PANEL') {
      state.open = !state.open;
      render();
    } else if (msg?.type === 'RIMAI_OPEN_PANEL') {
      state.open = true;
      render();
    }
  });

  render();
})();
