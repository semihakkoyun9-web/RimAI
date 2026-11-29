(() => {
  if (window.__RIMAI_WIDGET_LOADED__) return;
  window.__RIMAI_WIDGET_LOADED__ = true;

  const scriptEl = document.currentScript;
  const API_URL =
    scriptEl?.getAttribute('data-api') || 'https://rimai-lime.vercel.app/api/chat';
  const BOT_TITLE = scriptEl?.getAttribute('data-title') || 'RimAI';
  const GREETING =
    scriptEl?.getAttribute('data-greeting') ||
    'Merhaba! Ben RimAI. Sana nasıl yardımcı olabilirim?';
  const SYSTEM_CONTEXT = scriptEl?.getAttribute('data-context') || '';

  const MOBILE_BOTTOM = scriptEl?.getAttribute('data-mobile-bottom') || '86px';

  const RIMAI_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;">
    <defs>
      <linearGradient id="rw-ring" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#67e8f9"/>
        <stop offset="50%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#3b82f6"/>
      </linearGradient>
      <linearGradient id="rw-core" x1="20" y1="16" x2="46" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#bae6fd"/>
        <stop offset="100%" stop-color="#38bdf8"/>
      </linearGradient>
      <radialGradient id="rw-glow" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="#071022" stop-opacity="1"/>
      </radialGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="18" fill="url(#rw-glow)"/>
    <rect x="5.5" y="5.5" width="53" height="53" rx="16.5" stroke="url(#rw-ring)" stroke-width="2.5"/>
    <path d="M15 21C19 14.5 26 11 34 11.5C43 12 50 18.5 51.5 27.5" stroke="#67e8f9" stroke-opacity="0.55" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M21 46V19H34.5C39.8 19 43.5 22.2 43.5 27.2C43.5 31.1 41.1 33.9 37.3 34.9L44.5 46H38.1L31.7 35.6H26.4V46H21ZM26.4 31H33.9C36.6 31 38.2 29.6 38.2 27.3C38.2 25 36.6 23.6 33.9 23.6H26.4V31Z" fill="url(#rw-core)"/>
    <circle cx="48" cy="17" r="3" fill="#67e8f9"/>
  </svg>`;

  const host = document.createElement('div');
  host.id = 'rimai-embed-widget';
  host.style.cssText = 'all:initial; position:fixed; z-index:2147483647; bottom:0; right:0;';
  const shadow = host.attachShadow({ mode: 'open' });
  document.body.appendChild(host);

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .fab {
      position: fixed; bottom: 20px; right: 20px;
      width: 54px; height: 54px; padding: 0; border-radius: 18px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      background: transparent; border: none;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), 0 0 20px rgba(56, 189, 248, 0.4);
      color: #fff; font-size: 18px; font-weight: 800;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .fab:hover { transform: scale(1.06); box-shadow: 0 14px 36px rgba(0,0,0,0.5), 0 0 26px rgba(56,189,248,0.6); }
    .fab.is-open {
      background: rgba(10, 16, 30, 0.92);
      border: 1.5px solid rgba(125, 211, 252, 0.55);
    }

    .box {
      position: fixed; bottom: 86px; right: 20px;
      width: 355px; max-width: calc(100vw - 24px); height: 500px; max-height: 68vh;
      display: flex; flex-direction: column; overflow: hidden;
      border-radius: 24px; color: #ffffff;
      background: rgba(10, 15, 28, 0.88);
      backdrop-filter: blur(26px) saturate(170%);
      -webkit-backdrop-filter: blur(26px) saturate(170%);
      border: 1px solid rgba(125, 211, 252, 0.30);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.52);
    }
    @media (max-width: 768px) {
      .fab { bottom: ${MOBILE_BOTTOM}; right: 14px; width: 48px; height: 48px; border-radius: 15px; }
      .box { bottom: calc(${MOBILE_BOTTOM} + 58px); right: 12px; max-height: 62vh; }
    }
    .hdr {
      display: flex; align-items: center; justify-content: space-between;
      padding: 13px 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(15, 23, 42, 0.55);
    }
    .title { font-size: 15px; font-weight: 800; letter-spacing: -0.02em; }
    .title span { color: #38bdf8; }
    .close {
      width: 28px; height: 28px; border-radius: 99px; cursor: pointer;
      border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
      color: #fff; font-size: 13px;
    }
    .list { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    .msg { padding: 9px 12px; border-radius: 14px; font-size: 13px; line-height: 1.5; white-space: pre-wrap; max-width: 88%; }
    .msg.user { align-self: flex-end; background: rgba(14, 165, 233, 0.72); border: 1px solid rgba(125, 211, 252, 0.45); }
    .msg.assistant { align-self: flex-start; background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.15); }
    .form { display: flex; gap: 6px; padding: 10px; border-top: 1px solid rgba(255, 255, 255, 0.12); }
    .inp {
      flex: 1; border-radius: 12px; padding: 9px 12px; font-size: 13px; color: #fff;
      background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2);
      outline: none;
    }
    .inp::placeholder { color: rgba(255, 255, 255, 0.55); }
    .send {
      border-radius: 12px; padding: 0 14px; cursor: pointer; font-size: 13px; font-weight: 700;
      color: #fff; border: 1px solid rgba(125, 211, 252, 0.5); background: rgba(14, 165, 233, 0.45);
    }
    .send:disabled { opacity: 0.45; cursor: not-allowed; }
  `;
  shadow.appendChild(style);

  const root = document.createElement('div');
  shadow.appendChild(root);

  let open = false;
  let busy = false;
  const messages = [{ role: 'assistant', content: GREETING }];

  async function sendPrompt(text) {
    const prompt = text.trim();
    if (!prompt || busy) return;
    messages.push({ role: 'user', content: prompt });
    busy = true;
    render();
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          system_prompt: SYSTEM_CONTEXT,
          history: messages.slice(-8),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Sunucu hatası (${res.status})`);
      const reply = (data.reply || '').replace(/\[ACTION:[^\]]+\]/gi, '').trim();
      messages.push({ role: 'assistant', content: reply || 'Yanıt alınamadı.' });
    } catch (err) {
      messages.push({
        role: 'assistant',
        content: `Bağlantı hatası: ${err?.message || 'Sunucuya ulaşılamadı.'}`,
      });
    } finally {
      busy = false;
      render();
    }
  }

  function render() {
    root.innerHTML = '';

    if (open) {
      const box = document.createElement('div');
      box.className = 'box';

      const hdr = document.createElement('div');
      hdr.className = 'hdr';
      hdr.innerHTML = `<div class="title">${BOT_TITLE.replace(/AI$/, '<span>AI</span>')}</div>`;
      const cls = document.createElement('button');
      cls.className = 'close';
      cls.textContent = '✕';
      cls.onclick = () => { open = false; render(); };
      hdr.appendChild(cls);
      box.appendChild(hdr);

      const list = document.createElement('div');
      list.className = 'list';
      messages.forEach((m) => {
        const d = document.createElement('div');
        d.className = `msg ${m.role}`;
        d.textContent = m.content;
        list.appendChild(d);
      });
      if (busy) {
        const d = document.createElement('div');
        d.className = 'msg assistant';
        d.textContent = 'Yazıyor...';
        list.appendChild(d);
      }
      box.appendChild(list);

      const form = document.createElement('form');
      form.className = 'form';
      const inp = document.createElement('input');
      inp.className = 'inp';
      inp.placeholder = `${BOT_TITLE}'ye sor...`;
      const btn = document.createElement('button');
      btn.type = 'submit';
      btn.className = 'send';
      btn.textContent = 'Gönder';
      btn.disabled = busy;
      form.onsubmit = (e) => {
        e.preventDefault();
        const v = inp.value;
        inp.value = '';
        sendPrompt(v);
      };
      form.append(inp, btn);
      box.appendChild(form);
      root.appendChild(box);
      setTimeout(() => { list.scrollTop = list.scrollHeight; }, 10);
    }

    const fab = document.createElement('button');
    fab.className = open ? 'fab is-open' : 'fab';
    fab.title = `${BOT_TITLE} Sohbet`;
    if (open) {
      fab.textContent = '✕';
    } else {
      fab.innerHTML = RIMAI_LOGO_SVG;
    }
    fab.onclick = () => { open = !open; render(); };
    root.appendChild(fab);
  }

  render();
})();
