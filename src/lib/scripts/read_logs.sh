detect_xray_paths

lines="${NGP_LOG_LINES:-300}"
unit="xray"

if command -v journalctl >/dev/null 2>&1; then
  logs="$(journalctl -u "$unit" -n "$lines" --no-pager -o short-iso 2>&1 || true)"
else
  logs='journalctl not found'
fi

echo 'NGP_XRAY_LOG_BEGIN'
printf '%s\n' "$logs"
echo 'NGP_XRAY_LOG_END'

echo 'NGP_XRAY_LOG_ERRORS_BEGIN'
printf '%s\n' "$logs" \
  | grep -Ei 'error|failed|fail|panic|fatal|warn|invalid|denied|timeout|refused|cannot|unable|permission|address already in use|tls|reality|handshake|certificate' \
  || true
echo 'NGP_XRAY_LOG_ERRORS_END'
