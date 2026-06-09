import { computed } from 'vue'
import { validateForm } from '../lib/xray.js'

export function useFormValidation(form) {
  const errors = computed(() => validateForm(form.value || form))
  const valid = computed(() => errors.value.length === 0)

  return { errors, valid }
}
