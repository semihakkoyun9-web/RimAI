const DEFAULT_API_URL = 'https://rimai-lime.vercel.app/api/chat';
const DEFAULT_APP_URL = 'https://rimai-lime.vercel.app';

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  const url = tab.url || '';
  if (!url || url.startsWith('chrome://') || url.startsWith('edge://') || url.startsWith('about:')) {
    chrome.tabs.create({ url: DEFAULT_APP_URL });
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'RIMAI_TOGGLE_PANEL' });
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
      setTimeout(() => {
        chrome.tabs.sendMessage(tab.id, { type: 'RIMAI_OPEN_PANEL' }).catch(() => {});
      }, 120);
    } catch {
      chrome.tabs.create({ url: DEFAULT_APP_URL });
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'RIMAI_CAPTURE_TAB') {
    const winId = sender?.tab?.windowId ?? null;
    chrome.tabs.captureVisibleTab(winId, { format: 'jpeg', quality: 60 }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ ok: false, error: chrome.runtime.lastError?.message || 'Ekran görüntüsü alınamadı.' });
        return;
      }
      sendResponse({ ok: true, dataUrl });
    });
    return true;
  }

  if (message?.type === 'RIMAI_CHAT') {
    const endpoint = (message.endpointUrl || DEFAULT_API_URL).trim();
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: message.prompt,
        system_prompt: message.systemPrompt || '',
        image_data_url: message.imageDataUrl || undefined,
        history: Array.isArray(message.history) ? message.history.slice(-8) : [],
      }),
    })
      .then(async (res) => {
        const text = await res.text();
        let data = {};
        try {
          data = JSON.parse(text);
        } catch {
          data = { error: text.slice(0, 180) };
        }
        if (!res.ok) {
          sendResponse({
            ok: false,
            error: data.error || `Sunucu hatası (${res.status})`,
          });
          return;
        }
        const reply = data.reply || data.response || data.choices?.[0]?.message?.content || '';
        if (!reply) {
          sendResponse({ ok: false, error: 'Model boş yanıt döndürdü.' });
          return;
        }
        sendResponse({ ok: true, reply: String(reply).trim(), model: data.model || 'RimAI' });
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: `Sunucuya bağlanılamadı: ${err?.message || 'Ağ hatası'}`,
        });
      });
    return true; // keep async message channel open
  }
});
