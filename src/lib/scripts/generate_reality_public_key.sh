private_key="${NGP_REALITY_PRIVATE_KEY:-}"
if [ -z "$private_key" ]; then
  echo 'NGP_ERROR=missing_reality_private_key'
  exit 1
fi

if ! command -v xray >/dev/null 2>&1; then
  echo 'NGP_ERROR=missing_xray'
  exit 1
fi

out="$(xray x25519 -i "$private_key" 2>&1)" || {
  echo 'NGP_ERROR=x25519_failed'
  printf '%s\n' "$out"
  exit 1
}

printf '%s\n' "$out" | awk -F': *' '
  /^PrivateKey/ { printf "NGP_REALITY_PRIVATE_KEY=%s\n", $2 }
  /^Password/ { printf "NGP_REALITY_PRIVATE_KEY=%s\n", $2 }
  /^PublicKey/ { printf "NGP_REALITY_PUBLIC_KEY=%s\n", $2 }
'
