#!/bin/bash
set -e

chown -R openclaw:openclaw /data
chmod 700 /data

if [ ! -d /data/.linuxbrew ]; then
  cp -a /home/linuxbrew/.linuxbrew /data/.linuxbrew
fi

rm -rf /home/linuxbrew/.linuxbrew
ln -sfn /data/.linuxbrew /home/linuxbrew/.linuxbrew

# Gemini on Vertex: the service account in GOOGLE_SERVICE_ACCOUNT_JSON becomes the key
# file OpenClaw's google-vertex provider reads (Application Default Credentials), outside
# /data and readable by openclaw only. Unset: nothing happens (AI Studio, as before).
if [ -n "${GOOGLE_SERVICE_ACCOUNT_JSON:-}" ]; then
  install -d -o openclaw -g openclaw -m 700 /run/gcp
  adc_exports="$(node src/adc.js /run/gcp)"
  eval "$adc_exports"
  chown openclaw:openclaw /run/gcp/sa.json
fi

exec tini -- gosu openclaw node src/server.js
