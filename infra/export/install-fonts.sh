#!/usr/bin/env bash
set -euo pipefail

# Р›РёС†РµРЅР·РёСЏ MS РѕР±СЏР·Р°С‚РµР»СЊРЅР°
echo "РЈСЃС‚Р°РЅРѕРІРєР° Times New Roman; С‚СЂРµР±СѓРµС‚СЃСЏ РїСЂРёРЅСЏС‚СЊ Р»РёС†РµРЅР·РёСЋ Microsoft Core Fonts" >&2
apt-get update
apt-get install -y --no-install-recommends cabextract xfonts-utils fontconfig || true
if ! dpkg -s ttf-mscorefonts-installer >/dev/null 2>&1; then
  echo "ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true" | debconf-set-selections
  apt-get install -y --no-install-recommends ttf-mscorefonts-installer
fi
fc-cache -f
rm -rf /var/lib/apt/lists/*
