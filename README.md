# UyumKontrol

Siber güvenlik mevzuat uyum kontrol platformu (çalışma adı). Geliştirme rehberi: [CLAUDE.md](CLAUDE.md),
ilerleme: [docs/PROGRESS.md](docs/PROGRESS.md), kararlar: [docs/DECISIONS.md](docs/DECISIONS.md).

```bash
cp .env.example .env
pnpm install
pnpm db:up && pnpm db:deploy && pnpm db:seed
pnpm dev
```

> UyumKontrol bir karar destek aracıdır, hukuki görüş değildir.
