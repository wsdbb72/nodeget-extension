detect_xray_paths

if command -v xray >/dev/null 2>&1; then
  version="$(xray version 2>/dev/null | head -n 1 | awk '{print $2}')"
  printf 'NGP_XRAY_VERSION=%s\n' "${version:-installed}"
else
  printf 'NGP_XRAY_VERSION=missing\n'
fi

printf 'NGP_SERVICE_ACTIVE=%s\n' "$(systemctl is-active xray 2>/dev/null || echo inactive)"
printf 'NGP_SERVICE_ENABLED=%s\n' "$(systemctl is-enabled xray 2>/dev/null || echo disabled)"
printf 'NGP_CONFIG_FILE=%s\n' "$NGP_CONFIG_FILE"
printf 'NGP_META_FILE=%s\n' "$NGP_META_FILE"
printf 'NGP_HOST_ARCH=%s\n' "$(uname -m)"
printf 'NGP_HOST_KERNEL=%s\n' "$(uname -r)"

is_public_ipv4() {
  case "$1" in
    ''|127.*|10.*|192.168.*|169.254.*) return 1 ;;
    172.*)
      second="$(printf '%s' "$1" | cut -d. -f2)"
      if [ "$second" -ge 16 ] 2>/dev/null && [ "$second" -le 31 ] 2>/dev/null; then return 1; fi
      ;;
    100.*)
      second="$(printf '%s' "$1" | cut -d. -f2)"
      if [ "$second" -ge 64 ] 2>/dev/null && [ "$second" -le 127 ] 2>/dev/null; then return 1; fi
      ;;
  esac
  return 0
}

route_v4=""
if command -v ip >/dev/null 2>&1; then
  route_v4="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++)if($i=="src"){print $(i+1);exit}}' || true)"
fi
if is_public_ipv4 "$route_v4"; then
  public_v4="$route_v4"
  public_v4_source="route"
else
  public_v4="$(curl -4 -fsS --max-time 3 https://api.ipify.org 2>/dev/null || true)"
  public_v4_source="http"
fi
if ! is_public_ipv4 "$public_v4"; then public_v4=""; public_v4_source="none"; fi

public_v6=""
public_v6_source="none"
if command -v ip >/dev/null 2>&1; then
  public_v6="$(ip -6 route get 2606:4700:4700::1111 2>/dev/null | awk '{for(i=1;i<=NF;i++)if($i=="src"){print $(i+1);exit}}' || true)"
  if [ -n "$public_v6" ]; then public_v6_source="route"; fi
fi
if [ -z "$public_v6" ]; then
  public_v6="$(curl -6 -fsS --max-time 3 https://api64.ipify.org 2>/dev/null || true)"
  if [ -n "$public_v6" ]; then public_v6_source="http"; fi
fi

printf 'NGP_PUBLIC_IPV4=%s\n' "$public_v4"
printf 'NGP_PUBLIC_IPV4_SOURCE=%s\n' "$public_v4_source"
printf 'NGP_PUBLIC_IPV6=%s\n' "$public_v6"
printf 'NGP_PUBLIC_IPV6_SOURCE=%s\n' "$public_v6_source"

echo 'NGP_LISTEN_TCP_BEGIN'
if command -v ss >/dev/null 2>&1; then
  ss -ltnH 2>/dev/null || true
elif command -v netstat >/dev/null 2>&1; then
  netstat -ltn 2>/dev/null || true
fi
echo 'NGP_LISTEN_TCP_END'

echo 'NGP_LISTEN_UDP_BEGIN'
if command -v ss >/dev/null 2>&1; then
  ss -lunH 2>/dev/null || true
elif command -v netstat >/dev/null 2>&1; then
  netstat -lun 2>/dev/null || true
fi
echo 'NGP_LISTEN_UDP_END'

if ngp_root test -f "$NGP_META_FILE"; then
  echo 'NGP_META_BEGIN'
  ngp_root cat "$NGP_META_FILE"
  echo 'NGP_META_END'
else
  echo 'NGP_META_MISSING=1'
  echo 'NGP_META_BEGIN'
  echo 'NGP_META_END'
fi

echo 'NGP_CONFIG_BEGIN'
if ngp_root test -f "$NGP_CONFIG_FILE"; then
  ngp_root cat "$NGP_CONFIG_FILE"
fi
echo 'NGP_CONFIG_END'
