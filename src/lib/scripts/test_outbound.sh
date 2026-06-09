detect_xray_paths

if ! command -v xray >/dev/null 2>&1; then
  echo 'NGP_ERROR=missing_xray'
  exit 1
fi
if ! command -v curl >/dev/null 2>&1; then
  echo 'NGP_ERROR=missing_curl'
  exit 1
fi

work_dir="$(mktemp -d)"
cleanup_outbound_test() {
  if [ -n "${xray_pid:-}" ]; then kill "$xray_pid" >/dev/null 2>&1 || true; fi
  rm -rf "$work_dir"
}
trap cleanup_outbound_test EXIT

outbound_json="$work_dir/outbound.json"
config_json="$work_dir/config.json"
log_file="$work_dir/xray.log"
port="$(awk 'BEGIN{srand(); print int(20000 + rand() * 20000)}')"
printf '%s' "${NGP_OUTBOUND_B64:-}" | base64 -d > "$outbound_json"

python3 - "$outbound_json" "$config_json" "$port" <<'PY'
import json, sys
out_path, cfg_path, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
with open(out_path, 'r', encoding='utf-8') as f:
    outbound = json.load(f)
outbound.setdefault('tag', 'proxy')
config = {
    'log': {'loglevel': 'warning'},
    'inbounds': [{
        'tag': 'test-socks-in',
        'listen': '127.0.0.1',
        'port': port,
        'protocol': 'socks',
        'settings': {'auth': 'noauth', 'udp': False},
    }],
    'outbounds': [outbound],
    'routing': {'rules': [{'type': 'field', 'inboundTag': ['test-socks-in'], 'outboundTag': outbound['tag']}]},
}
with open(cfg_path, 'w', encoding='utf-8') as f:
    json.dump(config, f, ensure_ascii=False, indent=2)
PY

if ! xray_test "$config_json"; then
  echo 'NGP_ERROR=outbound_config_test_failed'
  echo 'NGP_TEST_OUTPUT_BEGIN'
  xray_test_verbose "$config_json" || true
  echo 'NGP_TEST_OUTPUT_END'
  exit 1
fi

xray run -config "$config_json" >"$log_file" 2>&1 &
xray_pid="$!"
sleep 1
if ! kill -0 "$xray_pid" >/dev/null 2>&1; then
  echo 'NGP_ERROR=xray_test_instance_failed'
  echo 'NGP_XRAY_TEST_LOG_BEGIN'
  cat "$log_file" || true
  echo 'NGP_XRAY_TEST_LOG_END'
  exit 1
fi

start_ts="$(date +%s)"
response="$(curl -fsS --max-time 15 --socks5-hostname "127.0.0.1:$port" https://api.ipify.org 2>&1)" || {
  code="$?"
  echo 'NGP_OUTBOUND_TEST=failed'
  printf 'NGP_OUTBOUND_TEST_CODE=%s\n' "$code"
  echo 'NGP_OUTBOUND_TEST_OUTPUT_BEGIN'
  printf '%s\n' "$response"
  echo 'NGP_OUTBOUND_TEST_OUTPUT_END'
  echo 'NGP_XRAY_TEST_LOG_BEGIN'
  cat "$log_file" || true
  echo 'NGP_XRAY_TEST_LOG_END'
  exit 0
}
end_ts="$(date +%s)"

echo 'NGP_OUTBOUND_TEST=ok'
printf 'NGP_OUTBOUND_TEST_IP=%s\n' "$response"
printf 'NGP_OUTBOUND_TEST_SECONDS=%s\n' "$((end_ts - start_ts))"
echo 'NGP_XRAY_TEST_LOG_BEGIN'
cat "$log_file" || true
echo 'NGP_XRAY_TEST_LOG_END'
