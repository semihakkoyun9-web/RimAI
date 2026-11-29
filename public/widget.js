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
      width: 56px; height: 56px; border-radius: 999px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      background: linear-gradient(145deg, rgba(14, 165, 233, 0.92), rgba(15, 23, 42, 0.95));
      border: 1.5px solid rgba(186, 230, 253, 0.6);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42), 0 0 18px rgba(56, 189, 248, 0.35);
      color: #fff; font-size: 20px; font-weight: 800;
      transition: transform 0.2s ease;
    }
    .fab:hover { transform: scale(1.06); }

    .box {
      position: fixed; bottom: 88px; right: 20px;
      width: 355px; max-width: calc(100vw - 32px); height: 500px; max-height: 75vh;
      display: flex; flex-direction: column; overflow: hidden;
      border-radius: 24px; color: #ffffff;
      background: rgba(10, 15, 28, 0.86);
      backdrop-filter: blur(26px) saturate(170%);
      -webkit-backdrop-filter: blur(26px) saturate(170%);
      border: 1px solid rgba(255, 255, 255, 0.24);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.52);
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
    fab.className = 'fab';
    fab.title = `${BOT_TITLE} Sohbet`;
    fab.textContent = open ? '✕' : 'R';
    fab.onclick = () => { open = !open; render(); };
    root.appendChild(fab);
  }

  render();
})();
