# RimAI — 7/24 Ücretsiz Sabit Sunucu Kurulum Rehberi (Hugging Face + Modal)

Bu rehberle Google Drive'da yedekli olan **`rimai-pro-7b`** modelini **Colab kapalıyken bile 7/24 çalışan sabit bir URL'ye** kavuşturacaksın.

---

## Adım 1: Modelini Google Drive'dan Hugging Face'e Yükle (Ücretsiz, 1 dk)
1. [huggingface.co](https://huggingface.co) üzerinden ücretsiz hesap aç.
2. Sağ üstten **Profil → Settings → Access Tokens → Create new token** kısmından **Write** yetkili bir token oluştur ve kopyala (`hf_...`).
3. Google Colab'a **`colab/RimAI_Drive_to_HuggingFace.ipynb`** dosyasını yükle (**GPU açmana gerek yok**, ücretsiz CPU yeter!).
4. 1 ve 2. adımı çalıştır, senden istenince `hf_...` tokenını yapıştır.
5. İşlem bitince ekranda yazan repo adını not et (örnek: `semih/rimai-pro-7b`).

---

## Adım 2: Modal.com Hesabı Aç ve Kur (Aylık $30 Ücretsiz Kredi)
1. [modal.com](https://modal.com) sitesinden GitHub veya Google ile ücretsiz hesap aç.
2. Bilgisayarında terminal (PowerShell) aç ve şu komutları çalıştır:
   ```powershell
   pip install modal
   modal setup
   ```
   *(Tarayıcı açılacak, Modal hesabına onay ver.)*

---

## Adım 3: Hugging Face Tokenını Modal'a Tanıt
Aşağıdaki komuttaki `hf_SENIN_TOKENIN` yerine 1. adımda aldığın tokenı yazıp çalıştır:
```powershell
modal secret create hf-token HF_TOKEN=hf_SENIN_TOKENIN
```

---

## Adım 4: RimAI Sunucusunu 7/24 Yayına Al!
1. `deploy/modal_rimai_server.py` dosyasını aç ve 17. satırdaki `KULLANICI_ADIN/rimai-pro-7b` kısmını kendi Hugging Face repo adınla değiştir.
2. Terminalde şu komutu çalıştır:
   ```powershell
   modal deploy deploy/modal_rimai_server.py
   ```
3. Ekranda sana **hiç değişmeyen sabit bir link** verilecek:
   `https://senin-adin--rimai-pro-server-rimaiserver-web-app.modal.run`
4. Bu linki kopyalayıp **RimAI → Yapay Zeka → Ayarlar → Endpoint URL** kutusuna yapıştır ve **Kaydet**'e bas!

> **Not:** İlk mesajda GPU uykudan uyanacağı için 10–15 saniye bekletebilir; uyandıktan sonraki tüm mesajlar **1–2 saniyede** gelir. 2 dakika mesaj gelmezse GPU otomatik uyur ve kredi harcamaz.
