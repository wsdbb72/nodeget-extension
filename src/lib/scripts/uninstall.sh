detect_xray_paths

ngp_root systemctl disable --now xray >/dev/null 2>&1 || true
if command -v curl >/dev/null 2>&1; then
  ngp_root_sh "curl -fsSL https://github.com/XTLS/Xray-install/raw/main/install-release.sh | bash -s -- remove --purge" || true
fi
ngp_root rm -f "$NGP_META_FILE" >/dev/null 2>&1 || true
printf 'NGP_SERVICE_ACTIVE=%s\n' "$(systemctl is-active xray 2>/dev/null || echo inactive)"
echo 'NGP_UNINSTALL=ok'
