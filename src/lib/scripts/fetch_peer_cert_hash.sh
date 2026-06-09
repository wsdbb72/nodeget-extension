host="${NGP_TLS_HOST:-}"
port="${NGP_TLS_PORT:-443}"
sni="${NGP_TLS_SNI:-$host}"

if [ -z "$host" ]; then
  echo 'NGP_ERROR=missing_tls_host'
  exit 1
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo 'NGP_ERROR=missing_openssl'
  exit 1
fi

cert_file="$(mktemp)"
cleanup_peer_cert() { rm -f "$cert_file"; }
trap cleanup_peer_cert EXIT

if ! timeout 15 openssl s_client -connect "$host:$port" -servername "$sni" -showcerts </dev/null 2>/dev/null \
  | awk '/-----BEGIN CERTIFICATE-----/{flag=1} flag{print} /-----END CERTIFICATE-----/{exit}' > "$cert_file"; then
  echo 'NGP_ERROR=openssl_s_client_failed'
  exit 1
fi

if ! grep -q 'BEGIN CERTIFICATE' "$cert_file"; then
  echo 'NGP_ERROR=no_certificate_received'
  exit 1
fi

hash="$(openssl x509 -in "$cert_file" -outform DER 2>/dev/null | openssl dgst -sha256 -binary | od -An -tx1 | tr -d ' \n')"
subject="$(openssl x509 -in "$cert_file" -noout -subject 2>/dev/null | sed 's/^subject=//')"
issuer="$(openssl x509 -in "$cert_file" -noout -issuer 2>/dev/null | sed 's/^issuer=//')"
not_after="$(openssl x509 -in "$cert_file" -noout -enddate 2>/dev/null | sed 's/^notAfter=//')"

printf 'NGP_TLS_PEER_CERT_SHA256=%s\n' "$hash"
printf 'NGP_TLS_PEER_CERT_SUBJECT=%s\n' "$subject"
printf 'NGP_TLS_PEER_CERT_ISSUER=%s\n' "$issuer"
printf 'NGP_TLS_PEER_CERT_NOT_AFTER=%s\n' "$not_after"
echo 'NGP_TLS_PEER_CERT_FETCH=ok'
