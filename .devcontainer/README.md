# UyumKontrol — Codespaces

İlk açılışta kurulum otomatik çalışır (birkaç dakika): veritabanı, bağımlılıklar, mevzuat verisi.
Bitince terminalde `pnpm dev` başlar ve uygulama yeni sekmede açılır. Açılmazsa alttaki **Ports**
sekmesinde 3000 satırındaki küre simgesine tıklayın.

- Yönetim paneli: `/admin`
- Giriş: `admin@uyumkontrol.local` / `.env` içindeki `SEED_ADMIN_PASSWORD`
- 3000 portu **Private** kalmalı (yalnızca GitHub hesabınızla erişilir); Public yapmayın.

Codespace durdurulup yeniden açıldığında veritabanı korunur; yalnızca `pnpm dev` yeniden başlar.
