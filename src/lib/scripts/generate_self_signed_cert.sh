detect_xray_paths

sni="${NGP_CERT_SNI:-}"
if [ -z "$sni" ]; then
  echo 'NGP_ERROR=missing_sni'
  exit 1
fi

if printf '%s' "$sni" | grep -q '[[:space:]]'; then
  echo 'NGP_ERROR=bad_sni'
  echo 'NGP_ERROR_DETAIL=SNI must not contain whitespace'
  exit 1
fi

if ! printf '%s' "$sni" | grep -Eq '^([A-Za-z0-9][A-Za-z0-9-]{0,62}\.)*[A-Za-z0-9][A-Za-z0-9-]{0,62}$|^([0-9]{1,3}\.){3}[0-9]{1,3}$'; then
  echo 'NGP_ERROR=bad_sni'
  echo 'NGP_ERROR_DETAIL=SNI must be a hostname or IPv4 address'
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo 'NGP_ERROR=missing_openssl'
  exit 1
fi

safe_name="$(printf '%s' "$sni" | tr -c 'A-Za-z0-9_.-' '_')"
cert_dir="$NGP_XRAY_DIR/certs"
cert_file="$cert_dir/$safe_name.crt"
key_file="$cert_dir/$safe_name.key"

ngp_root install -d -m 0755 "$cert_dir"
tmp_dir="$(mktemp -d)"
cleanup_cert_tmp() { rm -rf "$tmp_dir"; }
trap cleanup_cert_tmp EXIT
conf_file="$tmp_dir/openssl.cnf"
cn="$(printf '%.64s' "$sni")"

cat > "$conf_file" <<EOF
[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
CN = $cn

[v3_req]
subjectAltName = @alt_names

[alt_names]
EOF

if printf '%s' "$sni" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}$'; then
  printf 'IP.1 = %s\n' "$sni" >> "$conf_file"
else
  printf 'DNS.1 = %s\n' "$sni" >> "$conf_file"
fi

if ! openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
  -keyout "$tmp_dir/server.key" \
  -out "$tmp_dir/server.crt" \
  -config "$conf_file"; then
  echo 'NGP_ERROR=openssl_failed'
  exit 1
fi
chmod 0600 "$tmp_dir/server.key"

# Xray official systemd units commonly run as an unprivileged user, so the
# service must be able to read the TLS key. Keep the directory non-writable
# and make plugin-generated key/cert world-readable for service compatibility.
ngp_root install -m 0644 "$tmp_dir/server.key" "$key_file"
ngp_root install -m 0644 "$tmp_dir/server.crt" "$cert_file"

printf 'NGP_CERT_FILE=%s\n' "$cert_file"
printf 'NGP_KEY_FILE=%s\n' "$key_file"
printf 'NGP_CERT_SNI=%s\n' "$sni"
echo 'NGP_CERT_GENERATE=ok'
