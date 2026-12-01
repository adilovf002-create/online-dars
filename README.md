# Onlayn dars — elektron doska uchun yengil dars sayti

## Bu nima qiladi
- **O'quvchilar** Telegram'dagi havola orqali kiradi, **ism va familiyasini** yozadi.
- **O'qituvchi** qaysi o'quvchilar darsda ekanini ko'rib turadi (kim gapirayotgani yashil bo'lib turadi).
- **O'qituvchining ovozini hamma eshitadi.** O'quvchining ovozini **faqat o'qituvchi** eshitadi — o'quvchilar bir-birini eshitmaydi.
- **Doska:** yozish, chizish, ranglar, qalinlik, o'chirg'ich, orqaga qaytarish, yangi sahifa.
- **PDF ochish:** PDF sahifalari doskaga qo'yiladi, ustidan yozish mumkin. O'quvchilar ham shu sahifani ko'radi.
- O'qituvchi o'quvchining mikrofonini o'chira oladi yoki darsdan chiqara oladi.

## Nega Zoom'dan tezroq
Zoom doskani **video** qilib yuboradi — bu kuchsiz Android doskani qiynaydi va ovozni ham kechiktiradi.
Bu yerda doska **video emas**: faqat chiziq nuqtalari yuboriladi (juda kichik ma'lumot), o'quvchi ekranida
o'sha chiziq qayta chiziladi. Kamera ham yo'q. Shuning uchun doska qotmaydi, ovoz tez boradi.
Ovoz LiveKit (WebRTC) orqali uzatiladi — bu Zoom ishlatadigan texnologiyaga o'xshash, kechikish ~0.2–0.4 soniya.

## Saytni internetga qo'yish (bir marta, ~20 daqiqa)

### 1-qadam. LiveKit (ovoz uchun bepul xizmat)
1. https://cloud.livekit.io saytiga kiring va ro'yxatdan o'ting (Google orqali bo'ladi).
2. Yangi loyiha (project) yarating.
3. **Settings → Keys** bo'limidan quyidagilarni nusxa olib qo'ying:
   - **URL** (`wss://....livekit.cloud` ko'rinishida)
   - **API Key**
   - **API Secret**

Bepul tarifda oyiga bir necha ming daqiqa ulanish beriladi — kichik guruh darslari uchun odatda yetadi.

### 2-qadam. Kodni GitHub'ga joylash
1. https://github.com da ro'yxatdan o'ting.
2. Yangi repository yarating (masalan `onlayn-dars`) va shu papkadagi barcha fayllarni yuklang
   ("Add file → Upload files", `node_modules` papkasi kerak emas).

### 3-qadam. Render.com (sayt ishlaydigan joy)
1. https://render.com ga GitHub orqali kiring.
2. **New → Web Service** → `onlayn-dars` repository'ni tanlang.
3. Sozlamalar: Build command `npm install`, Start command `npm start`.
4. **Environment** bo'limiga 4 ta qiymat qo'shing:
   | Nomi | Qiymati |
   |---|---|
   | `LIVEKIT_URL` | 1-qadamdagi URL |
   | `LIVEKIT_API_KEY` | 1-qadamdagi API Key |
   | `LIVEKIT_API_SECRET` | 1-qadamdagi API Secret |
   | `TEACHER_PASSWORD` | O'zingiz o'ylab topgan parol |
5. **Create Web Service** tugmasini bosing. Bir necha daqiqadan keyin sizga manzil beriladi,
   masalan `https://onlayn-dars.onrender.com`.

> Eslatma: Render'ning bepul tarifida sayt 15 daqiqa ishlatilmasa "uxlab qoladi" va birinchi ochilishi
> ~1 daqiqa vaqt oladi. Darsdan 2–3 daqiqa oldin saytni ochib qo'ysangiz bo'ldi. Oyiga $7 lik tarifda bu muammo yo'q.

## Dars o'tish
1. Doskada `https://SIZNING-SAYT/teacher` ni oching, parolni kiriting → **Darsni boshlash**.
2. O'ng paneldagi **Telegram** tugmasi bilan o'quvchilarga havolani yuboring
   (havola: `https://SIZNING-SAYT/?r=dars`).
3. O'quvchilar ism-familiyasini yozib kiradi va o'ng panelda paydo bo'ladi.
4. **📄 PDF** — PDF ochish, **◀ ▶** — sahifalar, **＋📃** — toza sahifa, **🧽** — o'chirg'ich, **↶** — orqaga.

Har xil guruhlar uchun xona nomini o'zgartirishingiz mumkin (kirishda "Dars xonasi nomi"),
masalan `7a` — unda havola `?r=7a` bo'ladi.

## Android doskaga ilova qilib o'rnatish
**Oson yo'l:** doskada Chrome'da `https://SIZNING-SAYT/teacher` ni oching → o'ng yuqoridagi ⋮ menyu →
**"Ilovani o'rnatish" / "Bosh ekranga qo'shish"**. Ekranda "Dars" ikonkasi paydo bo'ladi va to'liq ekranda ochiladi.

**APK fayl kerak bo'lsa:** https://www.pwabuilder.com saytiga sayt manzilini kiriting → **Package for stores → Android**
→ APK yuklab olinadi va doskaga o'rnatiladi.

## Kompyuterda sinash (dasturchilar uchun)
```
npm install
LIVEKIT_URL=wss://... LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=... TEACHER_PASSWORD=parol npm start
```
