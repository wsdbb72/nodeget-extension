if ! command -v xray >/dev/null 2>&1; then
  if ! command -v curl >/dev/null 2>&1; then
    echo 'NGP_ERROR=missing_curl'
    exit 1
  fi
  ngp_root_sh "curl -fsSL https://github.com/XTLS/Xray-install/raw/main/install-release.sh | bash -s -- install"
fi

out="$(xray x25519 2>&1)"
printf '%s\n' "$out" | awk -F': ' '
  /[Pp]rivate/ { printf "NGP_REALITY_PRIVATE_KEY=%s\n", $2 }
  /[Pp]ublic/ { printf "NGP_REALITY_PUBLIC_KEY=%s\n", $2 }
'
