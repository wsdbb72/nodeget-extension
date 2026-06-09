echo 'NGP_INSTALL_BEGIN=1'
if ! command -v curl >/dev/null 2>&1; then
  echo 'NGP_ERROR=missing_curl'
  exit 1
fi

ngp_root_sh "bash -c \"\$(curl -L https://github.com/XTLS/Xray-install/raw/main/install-release.sh)\" @ install"
hash -r 2>/dev/null || true

if ! command -v xray >/dev/null 2>&1; then
  echo 'NGP_ERROR=install_failed_xray_not_found'
  exit 1
fi

version="$(xray version 2>/dev/null | head -n 1 || true)"
printf 'NGP_XRAY_VERSION_LINE=%s\n' "$version"
ngp_root systemctl enable xray >/dev/null 2>&1 || true
printf 'NGP_SERVICE_ACTIVE=%s\n' "$(systemctl is-active xray 2>/dev/null || echo inactive)"
printf 'NGP_SERVICE_ENABLED=%s\n' "$(systemctl is-enabled xray 2>/dev/null || echo disabled)"
echo 'NGP_INSTALL=ok'
