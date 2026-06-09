detect_xray_paths

action="${NGP_ACTION:-status}"
case "$action" in
  start|stop|restart)
    ngp_root systemctl "$action" xray
    ;;
  status)
    ;;
  *)
    echo 'NGP_ERROR=invalid_action'
    exit 1
    ;;
esac

printf 'NGP_SERVICE_ACTIVE=%s\n' "$(systemctl is-active xray 2>/dev/null || echo inactive)"
printf 'NGP_SERVICE_ENABLED=%s\n' "$(systemctl is-enabled xray 2>/dev/null || echo disabled)"
printf 'NGP_CONFIG_FILE=%s\n' "$NGP_CONFIG_FILE"
echo 'NGP_CONTROL=ok'
