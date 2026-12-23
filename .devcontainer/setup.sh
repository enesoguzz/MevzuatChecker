#!/usr/bin/env bash
# Codespace ilk oluşturulurken bir kez çalışır: .env, bağımlılıklar, veritabanı, migration, seed.
set -euo pipefail
cd "$(dirname "$0")/.."

sudo corepack enable

[ -f .env ] || cp .env.example .env

# Codespaces'te uygulama https://<codespace>-3000.<alan> adresinden açılır; giriş (Better Auth) ve
# Server Action denetimi bu adresi bilmeli.
if [ -n "${CODESPACE_NAME:-}" ]; then
  url="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  sed -i "s#^BETTER_AUTH_URL=.*#BETTER_AUTH_URL=\"${url}\"#" .env
fi
# Örnek gizli anahtar yerine bu ortama özel rastgele bir anahtar.
if grep -q 'dev-only-secret-change-me' .env; then
  sed -i "s#^BETTER_AUTH_SECRET=.*#BETTER_AUTH_SECRET=\"$(openssl rand -hex 32)\"#" .env
fi

pnpm install --frozen-lockfile
pnpm db:up
pnpm db:deploy
pnpm db:seed

echo
echo "Kurulum tamam. 'pnpm dev' ile başlatın; 3000 portu tarayıcıda açılır (/admin)."
