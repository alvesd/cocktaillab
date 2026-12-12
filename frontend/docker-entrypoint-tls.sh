#!/bin/sh
set -e
if [ -f /etc/nginx/certs/origin.pem ] && [ -f /etc/nginx/certs/origin.key ]; then
  envsubst '${API_UPSTREAM}' < /etc/nginx/nginx-tls.conf.template > /etc/nginx/conf.d/tls.conf
  echo "CocktailLab: Enabled TLS 1.3 + Post-Quantum (X25519MLKEM768) with Cloudflare Origin Certificate on :443"
else
  rm -f /etc/nginx/conf.d/tls.conf
fi
