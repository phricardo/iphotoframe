# 📸 iPhotoFrame

**Uma foto por dia, sorteada do seu HD de fotos, em tela cheia** — com data e hora em efeito *Liquid Glass*.

- Lê um HD (ou pasta) inteiro, com todas as subpastas.
- Não repete fotos dentro da semana, do mês, do trimestre ou do ano — o sistema decide sozinho pela quantidade de fotos.
- Fotos novas copiadas para o HD entram no sorteio automaticamente.
- **A foto sempre aparece inteira:** nada é cortado por adivinhação. Quando o formato da foto é diferente do da tela, ela é reduzida até caber, centralizada, sobre uma cópia desfocada dela mesma. Ela só ocupa a tela toda quando já tem o formato da tela (ex.: foto 4:3 no iPad 2, 1024 × 768 ou 768 × 1024) ou quando é uma foto em pé num celular em pé.
- **Só a foto, quando quiser:** toque (ou clique) na foto para esconder ou mostrar a data e os botões; tocar na data também esconde. O botão de olho no canto inferior direito também esconde. Escondido, a tela fica só com a foto (o aviso para tocar e mostrar some em 15 segundos), e a escolha fica salva no aparelho.
- **Não gostou da foto de hoje?** Toque em **Outra foto** (canto inferior direito) ou **puxe a tela para baixo** e solte: outra foto é sorteada para o dia. A foto recusada **não é apagada** — só não volta hoje. A troca fica guardada no servidor e vai **na hora** para todas as telas abertas (TV, iPad, celular), até a meia-noite.
- **Foto deitada?** Toque em **Girar**: ela gira 90° no sentido horário (toque de novo até ficar em pé). O servidor **corrige o próprio arquivo no HD**, sem perder qualidade e mantendo a data e os dados da câmera. Todas as telas abertas mostram a foto girada na hora, e com o tempo todas as fotos ficam certas, em qualquer aparelho ou programa. Funciona com fotos JPEG e precisa do `jpegtran` (o instalador já coloca).
- Funciona em qualquer navegador da rede: PC, celular, Smart TV, porta-retrato digital — até iPad 2 (Safari 9).

---

## Instalando no Linux (Debian), passo a passo

Este guia leva você do zero até uma tela mostrando **uma foto diferente por dia**, tirada de um HD cheio de fotos — tudo configurado pelo terminal, sem precisar saber Linux.

> ⏱️ Tempo estimado: 30 a 60 minutos.
> 💡 Leia cada passo inteiro antes de digitar os comandos.

---

## Sumário

0. [O que você vai ter no final](#0-o-que-você-vai-ter-no-final)
1. [Por que usar um HD só para fotos](#1-por-que-usar-um-hd-só-para-fotos)
2. [Primeiros passos no terminal](#2-primeiros-passos-no-terminal)
3. [Atualizar o Debian e instalar ferramentas](#3-atualizar-o-debian-e-instalar-ferramentas)
4. [Instalar o Node.js](#4-instalar-o-nodejs)
5. [Baixar o projeto do GitHub](#5-baixar-o-projeto-do-github)
6. [Preparar o HD de fotos](#6-preparar-o-hd-de-fotos)
7. [Instalar o iPhotoFrame](#7-instalar-o-iphotoframe)
8. [Abrir no navegador](#8-abrir-no-navegador)
9. [(Opcional) Transformar em porta-retrato digital](#9-opcional-transformar-em-porta-retrato-digital)
10. [Adicionando fotos novas](#10-adicionando-fotos-novas)
11. [Comandos do dia a dia](#11-comandos-do-dia-a-dia)
12. [Problemas comuns](#12-problemas-comuns)
13. [Como o sorteio das fotos funciona](#13-como-o-sorteio-das-fotos-funciona)

---

## 0. O que você vai ter no final

- Um computador com Linux que, ao ligar, **sobe sozinho** o iPhotoFrame.
- Um **HD de fotos** que é lido automaticamente — inclusive todas as subpastas.
- Uma página (`http://IP-da-máquina:8080`) que mostra a foto do dia em tela cheia, com data e hora, acessível do próprio computador, do celular ou da TV na mesma rede.
- Fotos novas copiadas para o HD **entram no sorteio sozinhas**.

### Do que você precisa

| Item | Observação |
|---|---|
| Um computador com **Debian 12** (ou Ubuntu / Raspberry Pi OS) | Pode ser um PC antigo, um mini-PC ou um Raspberry Pi 4/5 |
| Um **HD externo** (USB) ou um **HD interno dedicado** | Veja a seção 1 |
| Internet | Só durante a instalação |
| Um usuário com permissão de `sudo` | Normalmente o usuário que você criou ao instalar o Debian |

### Hardware mínimo

O servidor do iPhotoFrame é leve: ele só lista as fotos e as entrega pela rede. O efeito visual e a exibição em tela cheia rodam no navegador de quem está vendo (TV, celular, PC).

| | Mínimo (só servidor) | Recomendado (servidor + tela na mesma máquina) |
|---|---|---|
| **Processador** | 2 núcleos (x86_64 ou ARM64, ex.: Raspberry Pi 3B+/4) | 4 núcleos |
| **Memória RAM** | 1 GB | 2 GB ou mais |
| **Armazenamento do sistema** | 8 GB | 16 GB |
| **Vídeo** | Não precisa (pode rodar sem monitor) | Com suporte a WebGL (efeito de vidro) |
| **Rede** | Cabo ou Wi-Fi | Cabo ou Wi-Fi |

Consumo típico do iPhotoFrame em funcionamento: **~40–70 MB de RAM** e CPU praticamente parada (ele só trabalha ao reler o HD, a cada 30 minutos). Uma lista com 100 mil fotos ocupa cerca de 10–20 MB.

> 💡 **Com 1 GB de RAM:** a **instalação** (download das dependências e compilação) é o momento mais pesado e pode usar 300–500 MB por um ou dois minutos. Se a máquina já roda outros serviços, crie 1 GB de *swap* antes de instalar:
>
> ```bash
> sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile
> sudo mkswap /swapfile && sudo swapon /swapfile
> echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
> ```
>
> Nessa configuração, prefira **não** usar a mesma máquina como tela (seção 9): o navegador sozinho pode passar de 400 MB. Deixe-a só como servidor e abra a foto na TV, tablet ou outro PC.

---

## 1. Por que usar um HD só para fotos

O iPhotoFrame **relê o HD a cada 30 minutos**. Isso significa que tudo o que você colocar nele vira parte do sorteio, sem precisar mexer em nada no sistema. Por isso a recomendação é: **um HD (externo ou interno) dedicado apenas às fotos**.

**Vantagens:**

- ✅ **Fotos novas entram sozinhas** — copiou para o HD, no dia seguinte já podem aparecer.
- ✅ **Organize como quiser** — `2023/Natal`, `Viagens/Praia`, `Família`… todas as subpastas são lidas.
- ✅ **Nada de lixo no sorteio** — se o HD tivesse o sistema ou outros arquivos, ícones, prints e imagens de programas poderiam aparecer na tela.
- ✅ **Fácil de alimentar** — um HD externo pode ser desconectado, levado ao PC, receber fotos e voltar.
- ✅ **Seguro** — se o sistema der problema, as fotos continuam intactas no HD.

### Qual formato (sistema de arquivos) usar no HD?

| Situação | Formato recomendado |
|---|---|
| O HD vai ficar **sempre** ligado no Linux | **ext4** (mais rápido e estável no Linux) |
| Você vai **tirar o HD** e plugar no Windows/Mac para copiar fotos | **exFAT** (funciona em Windows, Mac e Linux) |
| O HD já tem fotos e está em **NTFS** (padrão do Windows) | Pode usar como está — sem formatar |

### Quais fotos são aceitas?

`.jpg` `.jpeg` `.png` `.webp` `.gif` `.avif` `.bmp`

> ⚠️ **HEIC** (padrão do iPhone) e arquivos **RAW** de câmera (`.CR2`, `.NEF`, `.ARW`…) **não** são exibidos pelos navegadores. No iPhone, vá em *Ajustes → Câmera → Formatos → Mais Compatível*, ou converta as fotos para JPG antes de copiar.

> ℹ️ Arquivos e pastas ocultos (que começam com `.`), `lost+found`, `$RECYCLE.BIN` e `System Volume Information` são ignorados automaticamente.

---

## 2. Primeiros passos no terminal

O **terminal** é a janela onde digitamos comandos.

- **Abrir:** no Debian com interface gráfica, procure por *Terminal* no menu (ou `Ctrl` + `Alt` + `T`).
- **Colar** no terminal: `Ctrl` + `Shift` + `V` (o `Ctrl` + `V` comum não funciona).
- **Completar nomes** de pastas: digite o começo e aperte `Tab`.
- **Cancelar** um comando travado: `Ctrl` + `C`.

### Como ler os blocos deste tutorial

```bash
sudo apt update
```

- Copie **uma linha por vez** (ou o bloco inteiro, se estiver dito) e aperte `Enter`.
- **`sudo`** na frente = "executar como administrador". Na primeira vez ele pede **a sua senha**. Enquanto você digita, **nada aparece na tela** — isso é normal, digite e aperte `Enter`.
- Textos em `MAIÚSCULAS` como `SEU_USUARIO` ou `XXXX-XXXX` devem ser **trocados** pelo seu valor.

### Seu usuário tem `sudo`?

```bash
sudo whoami
```

Se aparecer `root`, está tudo certo. Se aparecer *"não está no arquivo sudoers"*, rode:

```bash
su -
usermod -aG sudo SEU_USUARIO
exit
```

…e depois **saia da sessão e entre de novo** (ou reinicie).

---

## 3. Atualizar o Debian e instalar ferramentas

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y curl git exfatprogs ntfs-3g
```

O que cada coisa faz:

| Pacote | Para quê |
|---|---|
| `curl` | Baixar o instalador do Node.js |
| `git` | Baixar o projeto do GitHub (e atualizar depois) |
| `exfatprogs` | Suporte a HDs em exFAT |
| `ntfs-3g` | Suporte a HDs em NTFS (Windows) |

---

## 4. Instalar o Node.js

O iPhotoFrame roda com **Node.js 18 ou mais novo**. Vamos instalar a versão 20:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

Confira:

```bash
node -v
npm -v
```

Deve aparecer algo como `v20.x.x` e `10.x.x`. ✅

---

## 5. Baixar o projeto do GitHub

Vamos baixar o iPhotoFrame direto do GitHub para a pasta **`/opt/iphotoframe`**:

```bash
sudo git clone https://github.com/phricardo/iphotoframe.git /opt/iphotoframe
```

Agora faça seu usuário ser o dono da pasta e entre nela:

```bash
sudo chown -R $USER:$USER /opt/iphotoframe
cd /opt/iphotoframe
ls
```

Você deve ver arquivos como `package.json`, `server`, `deploy`, `src`… ✅

> 💡 Mais tarde, para **atualizar** para a versão mais nova, basta `git pull` dentro dessa pasta (veja a seção 11).

---

## 6. Preparar o HD de fotos

Aqui vamos fazer o HD **montar sempre no mesmo lugar** (`/media/fotos`), automaticamente, toda vez que o computador ligar.

### 6.1 Descobrir qual é o HD

Plugue o HD e rode:

```bash
lsblk -f
```

Exemplo de saída:

```
NAME   FSTYPE LABEL  UUID                                 MOUNTPOINTS
sda
├─sda1 vfat          3C1A-55F2                            /boot/efi
└─sda2 ext4          9b1f...                              /
sdb
└─sdb1 exfat  FOTOS  64A1-9F2C                            /media/pedro/FOTOS
```

Como identificar o HD de fotos:

- `sda` geralmente é o disco do **sistema** (tem `/` em MOUNTPOINTS). **Não mexa nele.**
- O HD de fotos é outro — no exemplo, **`sdb`**, com a partição **`sdb1`**.
- Confira pelo **tamanho** com `lsblk` (sem o `-f`) e pela **LABEL** (nome).

> 📝 Anote: a partição (ex.: `sdb1`), o **FSTYPE** (ex.: `exfat`) e o **UUID** (ex.: `64A1-9F2C`).

Se o HD foi montado automaticamente pela interface gráfica (aparece algo em `/media/SEU_USUARIO/...`), desmonte antes de continuar:

```bash
sudo umount /dev/sdb1
```

### 6.2 (Opcional) Formatar o HD

> 🛑 **ATENÇÃO: FORMATAR APAGA TUDO O QUE ESTÁ NO HD.**
> Pule este passo se o HD já tem fotos que você quer manter.
> Confira **três vezes** que `sdb` é o HD certo — formatar o disco errado apaga o sistema.

**HD novo/vazio, que vai ficar sempre no Linux (ext4):**

```bash
sudo parted /dev/sdb --script mklabel gpt mkpart fotos ext4 0% 100%
sudo mkfs.ext4 -L FOTOS /dev/sdb1
```

**HD que você vai alternar com Windows/Mac (exFAT):**

```bash
sudo parted /dev/sdb --script mklabel gpt mkpart fotos 0% 100%
sudo mkfs.exfat -L FOTOS /dev/sdb1
```

Depois rode `lsblk -f` de novo e anote o **novo UUID**.

### 6.3 Criar a pasta onde o HD vai aparecer

```bash
sudo mkdir -p /media/fotos
```

### 6.4 Montar automaticamente no boot (`/etc/fstab`)

Pegue o UUID exato:

```bash
sudo blkid /dev/sdb1
```

Descubra o número do seu usuário (normalmente `1000`):

```bash
id -u
id -g
```

Abra o arquivo de montagens:

```bash
sudo nano /etc/fstab
```

Vá até o **final** do arquivo e adicione **uma** linha, conforme o formato do seu HD (troque o UUID e, se precisar, o `1000`):

**ext4:**

```
UUID=SEU-UUID  /media/fotos  ext4   defaults,nofail,x-systemd.device-timeout=10s  0  2
```

**exFAT:**

```
UUID=SEU-UUID  /media/fotos  exfat  defaults,nofail,uid=1000,gid=1000,umask=022,x-systemd.device-timeout=10s  0  0
```

**NTFS:**

```
UUID=SEU-UUID  /media/fotos  ntfs-3g  defaults,nofail,uid=1000,gid=1000,umask=022,x-systemd.device-timeout=10s  0  0
```

Salve com `Ctrl` + `O`, `Enter`, e saia com `Ctrl` + `X`.

> 💡 **O que é `nofail`?** Se o HD estiver desconectado, o computador liga normalmente em vez de travar no boot.

### 6.5 Testar a montagem

```bash
sudo systemctl daemon-reload
sudo mount -a
ls /media/fotos
```

Se aparecerem suas pastas/fotos (ou nada, se o HD é novo), funcionou. ✅
Se aparecer erro, **revise a linha do fstab** antes de reiniciar.

### 6.6 Permissões (só para ext4)

Em ext4, deixe seu usuário ser o dono das fotos:

```bash
sudo chown -R $USER:$USER /media/fotos
```

(Em exFAT e NTFS isso já foi resolvido pelo `uid=1000,gid=1000` no fstab.)

> 💡 O app **só grava no HD quando você toca em Girar** (para corrigir uma foto deitada). Sem permissão de escrita, todo o resto funciona normalmente; só o Girar avisa que não conseguiu.

### 6.7 Teste final: reinicie

```bash
sudo reboot
```

Depois de ligar, confira:

```bash
ls /media/fotos
```

---

## 7. Instalar o iPhotoFrame

Entre na pasta do projeto e rode o instalador, informando **a pasta das fotos** e (opcional) **a porta**:

```bash
cd /opt/iphotoframe
sudo bash deploy/install.sh /media/fotos 8080
```

> 💡 Quer usar só uma pasta dentro do HD? Passe o caminho completo, **entre aspas** se tiver espaços:
> `sudo bash deploy/install.sh "/media/fotos/Fotos de Família"`

### 7.1 (Opcional) Ignorar cópias e pastas

Se o HD tem **fotos repetidas** ou pastas que não são fotos (por exemplo, cópias com final `_001`, `_002`… e uma pasta `_catalogo` com planilhas), diga ao instalador o que ignorar. Isso é feito com um **terceiro valor**, depois da porta:

```bash
cd /opt/iphotoframe
sudo bash deploy/install.sh /media/fotos 8080 '(^|/)_catalogo(/|$)|_\d{3}\.[a-z0-9]+$'
```

Esse texto é uma *regra de exclusão* (uma "expressão regular"). A do exemplo ignora:

| O quê | Exemplo ignorado | Exemplo mantido |
|---|---|---|
| A pasta `_catalogo` (e tudo dentro dela) | `_catalogo/lista.csv` | `2024/Natal/foto.jpg` |
| Fotos terminadas em `_` + **3 números** | `2011-06-05_124001_001.jpg` | `2011-06-05_124001.jpg`, `sem-data_0001.jpg` |

> ⚠️ **Copie exatamente como está, com as aspas simples (`'`)** — sem elas o terminal estraga a regra.
> Para usar a regra, a **porta precisa ser informada** (o `8080` antes dela).
> Maiúsculas e minúsculas tanto faz (`_001.JPG` também é ignorado).

A regra fica salva em `/etc/iphotoframe.env`. Para **mudar** a regra, rode o instalador de novo com a nova; para **remover**, rode de novo **sem** o terceiro valor.

### 7.2 O que o instalador faz

1. Verificar se o Node.js está instalado.
2. Instalar o `jpegtran` (pacote `libjpeg-turbo-progs`), usado pelo botão **Girar** para corrigir fotos deitadas sem perder qualidade. Ele também avisa se o seu usuário não puder gravar na pasta das fotos.
3. Baixar as dependências e compilar o app (pode levar alguns minutos — normal, principalmente no Raspberry Pi).
4. Criar o serviço **`iphotoframe`**, que liga sozinho junto com o computador.
5. Mostrar o endereço para acessar:

```
Pronto! iPhotoFrame rodando:
  http://localhost:8080
  http://192.168.0.42:8080  (outros aparelhos da rede)
```

Confira se ele encontrou as fotos:

```bash
journalctl -u iphotoframe -n 20
```

Procure uma linha assim:

```
[scan] 1234 fotos em /media/fotos (850 ms)
```

Se você usou a regra de exclusão (7.1), aparece também:

```
Excluindo: /(^|\/)_catalogo(\/|$)|_\d{3}\.[a-z0-9]+$/i
```

…e o número de fotos já vem **sem** as cópias.

✅ Se o número de fotos estiver certo, está tudo funcionando!

---

## 8. Abrir no navegador

- **No próprio computador:** `http://localhost:8080`
- **No celular, outro PC ou Smart TV** (na mesma rede Wi-Fi/cabo): `http://IP-DO-LINUX:8080`

Para descobrir o IP:

```bash
hostname -I
```

(é o primeiro número, ex.: `192.168.0.42`)

### Não abre em outros aparelhos? Libere no firewall

Se você usa o `ufw`:

```bash
sudo ufw allow 8080/tcp
```

> 💡 **Dica:** configure no seu roteador um **IP fixo** (reserva de DHCP) para o computador do iPhotoFrame, assim o endereço nunca muda.

### iPad antigo, tablets e TVs velhas

O iPhotoFrame também abre em navegadores antigos — até o **Safari 9 do iPad 2 (iOS 9.3)**. É só abrir o mesmo endereço (`http://IP-DO-LINUX:8080`): o navegador antigo recebe automaticamente uma versão compatível do app, e os modernos continuam com a versão normal.

No aparelho antigo:

- A foto (inteira, com o fundo desfocado), a data e a hora funcionam iguais.
- O brilho do vidro que segue o dedo/mouse não aparece (o iPad 2 não tem esse tipo de evento) — o resto do efeito de vidro funciona.
- Para usar como porta-retrato, adicione à tela inicial: no Safari, botão **Compartilhar → Adicionar à Tela de Início**, e desative o bloqueio automático em *Ajustes → Geral → Bloqueio Automático → Nunca*.

---

## 9. (Opcional) Transformar em porta-retrato digital

Para o próprio computador ligar já mostrando a foto em tela cheia, como um porta-retrato.

> Requer o Debian **com interface gráfica** (GNOME, XFCE, LXDE…). No Raspberry Pi OS Desktop também funciona.

### 9.1 Instalar o navegador

```bash
sudo apt install -y chromium
```

### 9.2 Abrir o iPhotoFrame automaticamente ao entrar na sessão

```bash
mkdir -p ~/.config/autostart
nano ~/.config/autostart/iphotoframe.desktop
```

Cole:

```ini
[Desktop Entry]
Type=Application
Name=iPhotoFrame
Exec=sh -c "sleep 10; chromium --kiosk --noerrdialogs --disable-infobars --password-store=basic --check-for-update-interval=31536000 http://localhost:8080"
X-GNOME-Autostart-enabled=true
```

Salve (`Ctrl` + `O`, `Enter`, `Ctrl` + `X`).
O `sleep 10` dá tempo do serviço subir antes do navegador abrir.

> Para sair do modo quiosque: `Alt` + `F4`.

### 9.3 Login automático (sem pedir senha ao ligar)

**GNOME** (padrão do Debian):

```bash
sudo nano /etc/gdm3/daemon.conf
```

Na seção `[daemon]`, deixe assim (trocando o usuário):

```ini
[daemon]
AutomaticLoginEnable = true
AutomaticLogin = SEU_USUARIO
```

**XFCE / LXDE / Raspberry Pi OS** (LightDM):

```bash
sudo nano /etc/lightdm/lightdm.conf
```

Na seção `[Seat:*]`:

```ini
[Seat:*]
autologin-user=SEU_USUARIO
```

> No Raspberry Pi OS também dá pelo `sudo raspi-config` → *System Options* → *Boot / Auto Login* → *Desktop Autologin*.

### 9.4 Não deixar a tela apagar

**GNOME:**

```bash
gsettings set org.gnome.desktop.session idle-delay 0
gsettings set org.gnome.desktop.screensaver lock-enabled false
gsettings set org.gnome.settings-daemon.plugins.power sleep-inactive-ac-type 'nothing'
```

**XFCE / LXDE (X11):** adicione ao autostart outro arquivo `~/.config/autostart/sem-descanso.desktop`:

```ini
[Desktop Entry]
Type=Application
Name=Sem descanso de tela
Exec=sh -c "xset s off; xset -dpms; xset s noblank"
```

Reinicie (`sudo reboot`) e o computador deve ligar direto na foto do dia. 🖼️

---

## 10. Adicionando fotos novas

É só **copiar fotos para o HD** — do jeito que for mais prático:

| Jeito | Como |
|---|---|
| **Direto no Linux** | Plugue um pendrive/cartão e copie para `/media/fotos` pelo gerenciador de arquivos |
| **Pela rede (do Windows)** | `scp -r .\MinhasFotos SEU_USUARIO@IP_DO_LINUX:/media/fotos/` |
| **HD externo no PC** | Desligue o computador (ou `sudo umount /media/fotos`), plugue o HD no PC, copie, e devolva |

### Quando as fotos novas aparecem?

1. O servidor **relê o HD a cada 30 minutos**.
2. Para a foto **não trocar no meio do dia**, a tela só adota a lista nova **na virada do dia**.

Ou seja: copiou hoje → **a partir de amanhã** elas participam do sorteio.

Quer forçar agora?

```bash
sudo systemctl restart iphotoframe
```

…e recarregue a página (`F5`). (Isso pode mudar a foto de hoje, porque a quantidade de fotos mudou.)

> 💡 **Organização sugerida:** `/media/fotos/2024/Natal`, `/media/fotos/Viagens/Praia 2023`… Use as pastas que quiser — todas são lidas.

---

## 11. Comandos do dia a dia

| Quero… | Comando |
|---|---|
| Ver se está rodando | `systemctl status iphotoframe` |
| Ver os logs ao vivo | `journalctl -u iphotoframe -f` (sair: `Ctrl`+`C`) |
| Reiniciar | `sudo systemctl restart iphotoframe` |
| Parar | `sudo systemctl stop iphotoframe` |
| Iniciar | `sudo systemctl start iphotoframe` |
| **Trocar a pasta/HD** | `cd /opt/iphotoframe && sudo bash deploy/install.sh /novo/caminho` |
| **Trocar a porta** | `cd /opt/iphotoframe && sudo bash deploy/install.sh /media/fotos 9090` |
| **Mudar/ligar a regra de exclusão** | `cd /opt/iphotoframe && sudo bash deploy/install.sh /media/fotos 8080 'NOVA_REGRA'` |
| **Desligar a regra de exclusão** | `cd /opt/iphotoframe && sudo bash deploy/install.sh /media/fotos 8080` |
| Ver a regra em uso | `cat /etc/iphotoframe.env` |
| **Atualizar o app** | `cd /opt/iphotoframe && git pull && sudo bash deploy/install.sh /media/fotos` |
| Instalar dependências + compilar (rápido) | `npm run setup` |
| **Checar pendrive + compilar + reiniciar** | `npm run deploy -- phdrive` (troque `phdrive` pelo nome em `/mnt/`; sem nome usa `phdrive`) |
| Desinstalar | `sudo systemctl disable --now iphotoframe && sudo rm /etc/systemd/system/iphotoframe.service /etc/iphotoframe.env && sudo rm -rf /opt/iphotoframe` |

> ⚠️ **O instalador sempre grava a configuração completa.** Se você usa a regra de exclusão (7.1), **repita-a** ao trocar a pasta, a porta ou atualizar o app — senão ela é desligada. Ex.:
> `git pull && sudo bash deploy/install.sh /media/fotos 8080 '(^|/)_catalogo(/|$)|_\d{3}\.[a-z0-9]+$'`

> Desinstalar **não apaga** nenhuma foto do HD.

---

## 12. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| Página não abre (`localhost:8080`) | Serviço parado ou com erro | `systemctl status iphotoframe` e `journalctl -u iphotoframe -n 50` |
| Abre no Linux, mas não no celular/TV | Firewall ou rede diferente | `sudo ufw allow 8080/tcp`; confira se estão na mesma rede e o IP com `hostname -I` |
| Log mostra `0 fotos` | HD não montado ou pasta errada | `ls /media/fotos`; se vazio, `sudo mount -a`; confira o caminho passado ao instalador |
| `Pasta não encontrada` no log | HD não estava conectado no boot | Conecte o HD e rode `sudo mount -a && sudo systemctl restart iphotoframe` |
| `não consegui ler ... EACCES` / permissão negada | Dono das fotos é outro usuário | ext4: `sudo chown -R $USER:$USER /media/fotos`; exFAT/NTFS: confira `uid`/`gid` no fstab |
| HD não monta sozinho ao ligar | Erro na linha do fstab | `sudo mount -a` mostra o erro; revise UUID e tipo (`sudo blkid`) |
| Instalador: `Node.js não encontrado` | Node não instalado | Refaça a seção 4 |
| Instalador: `Permission denied` | Script sem permissão de execução | Use `sudo bash deploy/install.sh ...` |
| Cópias `_001` voltaram a aparecer | Reinstalou/atualizou sem repetir a regra de exclusão | `cat /etc/iphotoframe.env`; rode o instalador de novo com a regra (seção 7.1) |
| Sumiram fotos que deviam aparecer | A regra de exclusão pega mais do que devia | Confira a linha `Excluindo:` em `journalctl -u iphotoframe -n 20`; ajuste a regra ou reinstale sem ela |
| `PHOTOS_EXCLUDE inválido, ignorado` no log | Regra digitada errada (ex.: parêntese sem fechar) | Copie a regra de novo da seção 7.1, **com as aspas simples** |
| Instalador: `não pode conter aspas simples` | A regra tem `'` dentro | Tire o `'` de dentro da regra (use só as aspas de fora) |
| Erro `EADDRINUSE` no log | Porta já usada por outro programa | Veja quem usa com `sudo ss -ltnp \| grep 8080` ou instale com outra porta |
| Uma foto não aparece / tela fica sem foto | Formato não suportado (HEIC, RAW) ou arquivo corrompido | Converta para JPG |
| A foto não mudou de um dia para o outro | Página aberta há dias sem internet/rede com o servidor | Recarregue a página (`F5`); no quiosque, reinicie o computador |
| Página "App não compilado" | Build não foi feito | `cd /opt/iphotoframe && npm run build && sudo systemctl restart iphotoframe` |

---

## 13. Como o sorteio das fotos funciona

O sistema decide sozinho, pela **quantidade de fotos**, por quanto tempo **nenhuma foto se repete**:

| Fotos no HD | Não repete durante… | Exemplo |
|---|---|---|
| menos de 7 | o número de dias igual à quantidade de fotos | 5 fotos → ciclo de 5 dias |
| 7 a 29 | **uma semana** | cada semana tem 7 fotos diferentes |
| 30 a 89 | **um mês** | cada mês, uma foto diferente por dia |
| 90 a 364 | **um trimestre** | 3 meses sem repetir |
| 365 ou mais | **um ano inteiro** | só repete no ano seguinte, em outro dia |

- A cada novo ciclo, a **ordem é sorteada de novo**.
- Se houver **mais fotos do que dias** no ciclo, cada ciclo sorteia um **grupo diferente** — com o tempo, todas aparecem.
- A foto do dia é a **mesma em todos os aparelhos** (TV, celular, PC) e **troca sozinha à meia-noite**.
- **Sortear outra** (botão *Outra foto* ou puxar a tela para baixo) troca só a foto de hoje. A nova vem, de preferência, das fotos que não estão marcadas para nenhum dia do ciclo atual, para continuar sem repetir. As fotos recusadas hoje não voltam no mesmo dia, e nada é apagado do HD. O servidor guarda essa troca em `.data/today.json`, dentro da pasta do app. No dia seguinte o sorteio normal volta sozinho.

---

Pronto! Agora é só ir enchendo o HD de memórias. 📷✨

---

## Para desenvolvedores

### Rodar manualmente

```bash
npm install
npm run build
npm start -- --dir /caminho/das/fotos --port 8080
```

Opções do servidor ([server/index.mjs](server/index.mjs)):

| Opção | Variável de ambiente | Padrão | Descrição |
|---|---|---|---|
| `--dir` | `PHOTOS_DIR` | — (obrigatório) | Pasta das fotos (lida recursivamente) |
| `--port` | `PORT` | `8080` | Porta HTTP |
| `--host` | `HOST` | `0.0.0.0` | Interface de rede |
| `--rescan` | `RESCAN_MINUTES` | `30` | Minutos entre varreduras do disco (`0` desliga) |
| `--exclude` | `PHOTOS_EXCLUDE` | — | Regex (sem diferenciar maiúsculas) testada contra o caminho relativo de pastas e fotos, com `/`. Ex.: `(^\|/)_catalogo(/\|$)\|_\d{3}\.[a-z0-9]+$` ignora a pasta `_catalogo` e cópias `_001`, `_002`… |
| `--state` | `STATE_FILE` | `.data/today.json` (na pasta do app) | Onde guardar a foto sorteada de novo para o dia (`GET`/`POST /api/today`) |
| — | `JPEGTRAN` | `jpegtran` (no PATH) | Programa usado pelo botão **Girar** (`POST /api/rotate`). Sem ele, o Girar fica desligado |

### Desenvolvimento

O `npm run dev` já inclui a API de fotos (`/api/photos`, `/api/today`, `/api/rotate`, `/api/events` e `/photos/*`) — basta dizer qual é a pasta com `PHOTOS_DIR`:

```bash
# Linux / macOS / Git Bash
PHOTOS_DIR=/caminho/das/fotos npm run dev

# Windows (PowerShell)
$env:PHOTOS_DIR="D:\Fotos"; npm run dev
```

Ou deixe fixo num `.env.local` na raiz do projeto — ele é **ignorado pelo git** (cada máquina tem o seu). Parta do modelo [.env.example](.env.example):

```bash
cp .env.example .env.local    # depois edite PHOTOS_DIR
```

Exemplo de `.env.local`:

```
PHOTOS_DIR=/caminho/das/fotos
# opcional: ignorar pastas/arquivos (regex entre aspas simples, para o "$" não ser expandido)
PHOTOS_EXCLUDE='(^|/)_catalogo(/|$)|_\d{3}\.[a-z0-9]+$'
```

A pasta é lida só quando o `npm run dev` sobe: para **trocar de pasta**, edite o `.env.local` e reinicie.

Sem `PHOTOS_DIR` (ou com uma pasta que não existe), o app fica no modo navegador: o usuário escolhe a pasta pelo botão (lembrada só no Chrome/Edge).

A lógica de varredura e das rotas fica em [server/photoLibrary.mjs](server/photoLibrary.mjs) e é a mesma usada pelo `npm start` em produção.

### Hora e dia: sempre do servidor, no fuso de São Paulo

O relógio e o fuso do aparelho não são confiáveis (um iPad com hora ou fuso errado trocaria a foto fora de hora). Por isso o app pega a hora em `GET /api/time` — servida pelo `npm start`, pelo `npm run dev` e pelo `npm run serve`, **com ou sem `PHOTOS_DIR`** ([server/clock.mjs](server/clock.mjs)):

```json
{ "now": 1764522300000, "timeZone": "America/Sao_Paulo", "offsetMinutes": -180, "date": "2026-11-30", "time": "14:05" }
```

O cliente ([src/lib/clock.ts](src/lib/clock.ts)) mede a diferença entre o relógio do aparelho e o do servidor ao abrir, a cada 30 min e quando a aba volta a ficar visível, e mostra a hora de São Paulo. A foto do dia e o recarregamento da biblioteca viram **à meia-noite de São Paulo**, qualquer que seja o fuso do aparelho. Sem servidor (hospedagem estática), usa o instante do aparelho convertido para UTC−3.

### Navegadores antigos (iPad 2 / Safari 9)

O build gera **dois bundles** com [`@vitejs/plugin-legacy`](https://github.com/vitejs/vite/tree/main/packages/plugin-legacy): o moderno (`<script type="module">`) e um legado (`nomodule`, transpilado pelo Babel com polyfills core-js + `whatwg-fetch`). Cada navegador baixa só o seu.

> ⚠️ O `npm run dev` serve só ES modules — **o Safari 9 não abre o dev**. Para testar no iPad, use o build:
>
> ```bash
> npm run serve        # build + preview com a API de fotos, em http://IP:4173
> ```

O que não tem polyfill foi resolvido no código, sempre preservando o comportamento moderno:

| Falta no Safari 9 | Solução |
|---|---|
| `Intl` | Datas por tabela pt-BR ([dateFormat.ts](src/lib/dateFormat.ts)); fuso de São Paulo pelo offset vindo do servidor ([clock.ts](src/lib/clock.ts)), sem `timeZone` do Intl; `Intl.Collator` só se existir |
| `img.decode()` | `onload` como alternativa ([Backdrop.tsx](src/components/Backdrop/Backdrop.tsx)) |
| `object-fit` | Fundo com `background-size: cover` + `background-position` (mesma conta) |
| `gap` em flexbox | Margens, só quando `<html class="no-flex-gap">` ([compat.ts](src/lib/compat.ts)) |
| `clamp()`, `min()`, grid | `@supports` / declaração de fallback antes da moderna |
| `rgb(r g b / a)` | Cores em `rgba(r, g, b, a)`; as do vidro calculadas no JS |
| `ResizeObserver`, pointer events, `matchMedia().addEventListener` | Usados só se existirem (`resize`, `touchstart`, `addListener`) |

`build.cssTarget` (`safari9`) faz o esbuild converter `inset` e prefixos no CSS final.

### Stack

React + Vite + TypeScript, CSS Modules por componente, tokens em `src/styles/global.css`, fonte Montserrat (Google Fonts).
O efeito Liquid Glass (WebGL com refração, dispersão RGB e aberração guiada pelo ponteiro, com fallback em CSS) está em `src/components/LiquidGlass/` e documentado como skill em `.claude/skills/liquid-glass/SKILL.md`.
