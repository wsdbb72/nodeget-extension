set -euo pipefail
export LC_ALL=C
exec 2>&1
trap 'code=$?; echo "NGP_EXIT_CODE=$code"; echo "NGP_FAILED_LINE=$LINENO"; exit $code' ERR

if [ "$(id -u)" -eq 0 ]; then
  ngp_root() { "$@"; }
  ngp_root_sh() { sh -c "$*"; }
else
  if ! command -v sudo >/dev/null 2>&1; then
    echo "NGP_ERROR=missing_sudo"
    exit 1
  fi
  ngp_root() { sudo -n "$@"; }
  ngp_root_sh() { sudo -n sh -c "$*"; }
fi

ngp_decode_to() {
  var="$1"
  target="$2"
  mode="${3:-0644}"
  tmp="$(mktemp)"
  printf '%s' "$(eval "printf '%s' \"\${$var:-}\"")" | base64 -d > "$tmp"
  ngp_root install -D -m "$mode" "$tmp" "$target"
  rm -f "$tmp"
}

detect_xray_paths() {
  service_config=""
  if command -v systemctl >/dev/null 2>&1; then
    unit_text="$(systemctl cat xray 2>/dev/null | tr '\n' ' ' || true)"
    prev=""
    for word in $unit_text; do
      if [ "$prev" = "-config" ] || [ "$prev" = "-c" ]; then
        service_config="$word"
      fi
      case "$word" in
        -config=*) service_config="${word#-config=}" ;;
        -c=*) service_config="${word#-c=}" ;;
      esac
      prev="$word"
    done
    service_config="$(printf '%s' "$service_config" | tr -d '"' | tr -d "'")"
  fi

  if [ -n "$service_config" ]; then
    NGP_CONFIG_FILE="$service_config"
    NGP_XRAY_DIR="$(dirname "$NGP_CONFIG_FILE")"
  elif ngp_root test -f /usr/local/etc/xray/config.json || ngp_root test -d /usr/local/etc/xray; then
    NGP_XRAY_DIR=/usr/local/etc/xray
    NGP_CONFIG_FILE="$NGP_XRAY_DIR/config.json"
  elif ngp_root test -f /etc/xray/config.json || ngp_root test -d /etc/xray; then
    NGP_XRAY_DIR=/etc/xray
    NGP_CONFIG_FILE="$NGP_XRAY_DIR/config.json"
  else
    NGP_XRAY_DIR=/usr/local/etc/xray
    NGP_CONFIG_FILE="$NGP_XRAY_DIR/config.json"
  fi
  NGP_META_FILE="$NGP_XRAY_DIR/nodeget.json"
  export NGP_XRAY_DIR NGP_CONFIG_FILE NGP_META_FILE
}

xray_test() {
  file="$1"
  # Xray 26.x removed the `test` command and detects config format by suffix.
  # Prefer `run -test -config` and ensure callers pass a .json file.
  if xray run -test -config "$file" >/dev/null 2>&1; then return 0; fi
  if xray run -test -c "$file" >/dev/null 2>&1; then return 0; fi
  if xray test -config "$file" >/dev/null 2>&1; then return 0; fi
  if xray test -c "$file" >/dev/null 2>&1; then return 0; fi
  return 1
}

xray_test_verbose() {
  file="$1"
  if xray run -test -config "$file" 2>&1; then return 0; fi
  if xray run -test -c "$file" 2>&1; then return 0; fi
  if xray test -config "$file" 2>&1; then return 0; fi
  xray test -c "$file" 2>&1
}
