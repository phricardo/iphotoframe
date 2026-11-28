#!/usr/bin/env bash
# Instala o Foto do Dia como serviço no Linux (systemd).
#
#   sudo ./deploy/install.sh /media/hd/fotos [porta]
#
# Roda a partir da pasta do projeto. O serviço inicia sozinho no boot.
set -euo pipefail

PHOTOS_DIR="${1:-}"
PORT="${2:-8080}"
SERVICE=foto-do-dia
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_USER="${SUDO_USER:-$(id -un)}"

die() { echo "Erro: $*" >&2; exit 1; }

[[ -n "$PHOTOS_DIR" ]] || die "informe a pasta das fotos. Ex.: sudo $0 /media/hd/fotos 8080"
[[ $EUID -eq 0 ]] || die "rode com sudo (precisa criar o serviço systemd)."
[[ -d "$PHOTOS_DIR" ]] || die "pasta não encontrada: $PHOTOS_DIR"
PHOTOS_DIR="$(cd "$PHOTOS_DIR" && pwd)"
[[ "$PORT" =~ ^[0-9]+$ ]] || die "porta inválida: $PORT"

NODE_BIN="$(sudo -u "$RUN_USER" bash -lc 'command -v node' 2>/dev/null || command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  die "Node.js não encontrado. Instale o Node 18+ (ex.: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs)"
fi
NODE_MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]')"
(( NODE_MAJOR >= 18 )) || die "Node $NODE_MAJOR encontrado; é preciso 18 ou mais novo."
NPM_BIN="$(dirname "$NODE_BIN")/npm"
[[ -x "$NPM_BIN" ]] || NPM_BIN="$(command -v npm)"

sudo -u "$RUN_USER" test -r "$PHOTOS_DIR" || die "o usuário $RUN_USER não consegue ler $PHOTOS_DIR"

echo "==> Instalando dependências e compilando (usuário $RUN_USER)"
cd "$APP_DIR"
if [[ -f package-lock.json ]]; then
  sudo -u "$RUN_USER" "$NPM_BIN" ci --no-audit --no-fund
else
  sudo -u "$RUN_USER" "$NPM_BIN" install --no-audit --no-fund
fi
sudo -u "$RUN_USER" "$NPM_BIN" run build

echo "==> Criando serviço /etc/systemd/system/$SERVICE.service"
cat > "/etc/systemd/system/$SERVICE.service" <<EOF
[Unit]
Description=Foto do Dia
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

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now "$SERVICE"
systemctl restart "$SERVICE"

IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo
echo "Pronto! Foto do Dia rodando:"
echo "  http://localhost:$PORT"
[[ -n "$IP" ]] && echo "  http://$IP:$PORT  (outros aparelhos da rede)"
echo
echo "Logs:     journalctl -u $SERVICE -f"
echo "Parar:    sudo systemctl stop $SERVICE"
echo "Remover:  sudo systemctl disable --now $SERVICE && sudo rm /etc/systemd/system/$SERVICE.service"
