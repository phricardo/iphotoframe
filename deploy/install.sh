#!/usr/bin/env bash
# Instala o iPhotoFrame como serviço no Linux (systemd).
#
#   sudo ./deploy/install.sh /media/hd/fotos [porta] ['regex de exclusão']
#
# A regex (opcional) ignora pastas/fotos pelo caminho relativo, sem diferenciar
# maiúsculas. Ex.: ignorar a pasta _catalogo e as cópias _001, _002…:
#   sudo ./deploy/install.sh /media/fotos 8080 '(^|/)_catalogo(/|$)|_\d{3}\.[a-z0-9]+$'
# Ela fica gravada em /etc/iphotoframe.env; reinstalar sem ela remove a exclusão.
#
# Roda a partir da pasta do projeto. O serviço inicia sozinho no boot.
set -euo pipefail

PHOTOS_DIR="${1:-}"
PORT="${2:-8080}"
EXCLUDE="${3:-}"
SERVICE=iphotoframe
ENV_FILE="/etc/$SERVICE.env"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_USER="${SUDO_USER:-$(id -un)}"

die() { echo "Erro: $*" >&2; exit 1; }

[[ -n "$PHOTOS_DIR" ]] || die "informe a pasta das fotos. Ex.: sudo $0 /media/hd/fotos 8080"
[[ $EUID -eq 0 ]] || die "rode com sudo (precisa criar o serviço systemd)."
[[ -d "$PHOTOS_DIR" ]] || die "pasta não encontrada: $PHOTOS_DIR"
PHOTOS_DIR="$(cd "$PHOTOS_DIR" && pwd)"
[[ "$PORT" =~ ^[0-9]+$ ]] || die "porta inválida: $PORT"
# A regex vai entre aspas simples no arquivo de ambiente (literal para o systemd).
[[ "$EXCLUDE" != *"'"* ]] || die "a regex de exclusão não pode conter aspas simples (')."
[[ "$EXCLUDE" != *$'\n'* ]] || die "a regex de exclusão deve ter uma linha só."

NODE_BIN="$(sudo -u "$RUN_USER" bash -lc 'command -v node' 2>/dev/null || command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  die "Node.js não encontrado. Instale o Node 18+ (ex.: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs)"
fi
NODE_MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]')"
(( NODE_MAJOR >= 18 )) || die "Node $NODE_MAJOR encontrado; é preciso 18 ou mais novo."
NPM_BIN="$(dirname "$NODE_BIN")/npm"
[[ -x "$NPM_BIN" ]] || NPM_BIN="$(command -v npm)"

sudo -u "$RUN_USER" test -r "$PHOTOS_DIR" || die "o usuário $RUN_USER não consegue ler $PHOTOS_DIR"

# Botão "Girar": o servidor corrige a foto no HD, sem perda de qualidade, com o jpegtran.
if ! command -v jpegtran >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    echo "==> Instalando o jpegtran (para girar fotos sem perda)"
    apt-get install -y libjpeg-turbo-progs || echo "Aviso: não consegui instalar libjpeg-turbo-progs; o botão Girar fica desligado."
  else
    echo "Aviso: instale o jpegtran (libjpeg-turbo) para ligar o botão Girar."
  fi
fi
if ! sudo -u "$RUN_USER" test -w "$PHOTOS_DIR"; then
  echo "Aviso: o usuário $RUN_USER não pode gravar em $PHOTOS_DIR — o botão Girar não vai conseguir corrigir as fotos."
  echo "       Para liberar (ext4): sudo chown -R $RUN_USER: \"$PHOTOS_DIR\""
fi

echo "==> Instalando dependências e compilando (usuário $RUN_USER)"
cd "$APP_DIR"
if [[ -f package-lock.json ]]; then
  sudo -u "$RUN_USER" "$NPM_BIN" ci --no-audit --no-fund
else
  sudo -u "$RUN_USER" "$NPM_BIN" install --no-audit --no-fund
fi
sudo -u "$RUN_USER" "$NPM_BIN" run build

echo "==> Gravando configuração em $ENV_FILE"
{
  echo "# Gerado por deploy/install.sh — reinstale para mudar."
  if [[ -n "$EXCLUDE" ]]; then printf "PHOTOS_EXCLUDE='%s'\n" "$EXCLUDE"; fi
} > "$ENV_FILE"
chmod 644 "$ENV_FILE"

echo "==> Criando serviço /etc/systemd/system/$SERVICE.service"
cat > "/etc/systemd/system/$SERVICE.service" <<EOF
[Unit]
Description=iPhotoFrame
After=network.target local-fs.target
RequiresMountsFor=$PHOTOS_DIR

[Service]
Type=simple
User=$RUN_USER
WorkingDirectory=$APP_DIR
ExecStart=$NODE_BIN $APP_DIR/server/index.mjs --dir "$PHOTOS_DIR" --port $PORT
Restart=always
RestartSec=5
Environment=NODE_ENV=production
EnvironmentFile=-$ENV_FILE

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now "$SERVICE"
systemctl restart "$SERVICE"

IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo
echo "Pronto! iPhotoFrame rodando:"
echo "  http://localhost:$PORT"
[[ -n "$IP" ]] && echo "  http://$IP:$PORT  (outros aparelhos da rede)"
if [[ -n "$EXCLUDE" ]]; then echo "  Ignorando: $EXCLUDE"; fi
echo
echo "Logs:     journalctl -u $SERVICE -f"
echo "Parar:    sudo systemctl stop $SERVICE"
echo "Remover:  sudo systemctl disable --now $SERVICE && sudo rm /etc/systemd/system/$SERVICE.service $ENV_FILE"
