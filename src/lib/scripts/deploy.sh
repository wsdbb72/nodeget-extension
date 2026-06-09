detect_xray_paths

if ! command -v xray >/dev/null 2>&1; then
  if ! command -v curl >/dev/null 2>&1; then
    echo 'NGP_ERROR=missing_curl'
    exit 1
  fi
  ngp_root_sh "curl -fsSL https://github.com/XTLS/Xray-install/raw/main/install-release.sh | bash -s -- install"
fi

ngp_root install -d -m 0755 "$NGP_XRAY_DIR"

tmp_cfg="$(mktemp --suffix=.json 2>/dev/null || mktemp)"
printf '%s' "${NGP_CONFIG_B64:-}" | base64 -d > "$tmp_cfg"

if ! xray_test "$tmp_cfg"; then
  echo 'NGP_ERROR=config_test_failed'
  echo 'NGP_TEST_OUTPUT_BEGIN'
  xray_test_verbose "$tmp_cfg" || true
  echo 'NGP_TEST_OUTPUT_END'
  rm -f "$tmp_cfg"
  exit 1
fi

if ngp_root test -f "$NGP_CONFIG_FILE"; then
  ngp_root cp -a "$NGP_CONFIG_FILE" "$NGP_CONFIG_FILE.ngp.bak"
fi

ngp_root install -m 0644 "$tmp_cfg" "$NGP_CONFIG_FILE"
rm -f "$tmp_cfg"
ngp_decode_to NGP_META_B64 "$NGP_META_FILE" 0644
# Repair permissions for TLS material referenced by the config. Xray often
# runs as a non-root service user and cannot read 0600 root-owned key files.
xray_user="$(systemctl show -p User --value xray 2>/dev/null || true)"
python3 - "$NGP_CONFIG_FILE" <<'PY' | while IFS='|' read -r kind path; do
import json, sys
cfg = json.load(open(sys.argv[1], encoding='utf-8'))
for inbound in cfg.get('inbounds', []):
    tls = (inbound.get('streamSettings') or {}).get('tlsSettings') or {}
    for cert in tls.get('certificates') or []:
        if cert.get('certificateFile'):
            print('cert|' + cert['certificateFile'])
        if cert.get('keyFile'):
            print('key|' + cert['keyFile'])
PY
  [ -n "$path" ] || continue
  if ngp_root test -f "$path"; then
    if [ "$kind" = cert ]; then
      ngp_root chmod 0644 "$path" || true
    else
      if [ -n "$xray_user" ] && [ "$xray_user" != root ]; then
        ngp_root chown "$xray_user":"$xray_user" "$path" 2>/dev/null || true
      fi
      # Some Xray units use DynamicUser/CapabilityBoundingSet and systemctl may
      # not expose a stable User=. Prefer service compatibility for referenced
      # TLS keys; without this, Xray fails with "permission denied" at startup.
      ngp_root chmod 0644 "$path" || true
      printf 'NGP_TLS_KEY_PERMISSION_REPAIRED=%s\n' "$path"
    fi
    dir="$(dirname "$path")"
    ngp_root chmod 0755 "$dir" 2>/dev/null || true
  fi
done

if command -v python3 >/dev/null 2>&1; then
  verify_out="$(python3 - "$NGP_CONFIG_FILE" "$NGP_META_FILE" <<'PY'
import json, sys
cfg_path, meta_path = sys.argv[1], sys.argv[2]
with open(cfg_path, encoding='utf-8') as f:
    cfg = json.load(f)
with open(meta_path, encoding='utf-8') as f:
    meta = json.load(f)
config_tags = {i.get('tag') for i in cfg.get('inbounds', []) if i.get('tag')}
managed_tags = [t for t in meta.get('managedInboundTags', []) if t]
missing = [t for t in managed_tags if t not in config_tags]
print('NGP_DEPLOY_CONFIG_TAGS=' + ','.join(sorted(config_tags)))
print('NGP_DEPLOY_MANAGED_TAGS=' + ','.join(managed_tags))
print('NGP_DEPLOY_MISSING_TAGS=' + ','.join(missing))
if missing:
    raise SystemExit(2)
PY
  )" || {
    printf '%s\n' "$verify_out"
    echo 'NGP_ERROR=managed_inbounds_missing_from_config'
    exit 1
  }
  printf '%s\n' "$verify_out"
fi

if ! xray_test "$NGP_CONFIG_FILE"; then
  echo 'NGP_ERROR=final_test_failed'
  echo 'NGP_TEST_OUTPUT_BEGIN'
  xray_test_verbose "$NGP_CONFIG_FILE" || true
  echo 'NGP_TEST_OUTPUT_END'
  if ngp_root test -f "$NGP_CONFIG_FILE.ngp.bak"; then
    ngp_root mv "$NGP_CONFIG_FILE.ngp.bak" "$NGP_CONFIG_FILE"
    echo 'NGP_ROLLBACK=ok'
  fi
  exit 1
fi

ngp_root systemctl enable xray >/dev/null 2>&1 || true
ngp_root systemctl restart xray
sleep 1
printf 'NGP_SERVICE_ACTIVE=%s\n' "$(systemctl is-active xray 2>/dev/null || echo inactive)"
printf 'NGP_SERVICE_ENABLED=%s\n' "$(systemctl is-enabled xray 2>/dev/null || echo disabled)"
printf 'NGP_CONFIG_FILE=%s\n' "$NGP_CONFIG_FILE"
printf 'NGP_META_FILE=%s\n' "$NGP_META_FILE"
printf 'NGP_SERVICE_CONFIG_DETECTED=%s\n' "${service_config:-}"
echo 'NGP_DEPLOY=ok'
