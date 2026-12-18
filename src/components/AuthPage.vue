<script setup lang="ts">
import { ref } from 'vue'
import { ApiError } from '../services/api'
import { useAuth } from '../stores/auth'

const auth = useAuth()
const registering = ref(false)
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')
const registered = ref(false)

function switchMode() {
  registering.value = !registering.value
  error.value = ''
  registered.value = false
  password.value = ''
}
async function submit() {
  if (busy.value) return
  error.value = ''
  const normalizedEmail = email.value.trim()
  if (!normalizedEmail || !password.value) { error.value = 'Inserisci email e password.'; return }
  if (registering.value) {
    const bytes = new TextEncoder().encode(password.value).length
    if (bytes < 8 || bytes > 72) { error.value = 'La password deve essere lunga da 8 a 72 byte.'; return }
  }
  busy.value = true
  try {
    if (registering.value) {
      await auth.register(normalizedEmail, password.value)
      registered.value = true
    }
    await auth.login(normalizedEmail, password.value)
    password.value = ''
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 409 && registering.value && !registered.value) error.value = 'Questa email è già registrata.'
    else if (cause instanceof ApiError && cause.status === 401) error.value = 'Email o password non corrette.'
    else if (cause instanceof ApiError && cause.status === 400) error.value = 'Controlla email e password e riprova.'
    else if (cause instanceof ApiError) error.value = 'Operazione non riuscita. Riprova.'
    else error.value = cause instanceof Error ? cause.message : 'Operazione non riuscita. Riprova.'
    if (registered.value) {
      registering.value = false
      error.value = `Account creato. ${error.value} Accedi per continuare.`
      registered.value = false
    }
  } finally { busy.value = false }
}
</script>

<template>
  <header class="masthead">
    <div class="masthead-inner">
      <div class="brand"><span class="brand-mark" aria-hidden="true"><span></span></span><span>Spese</span></div>
    </div>
  </header>
  <main class="auth-workspace">
    <section class="auth-card" aria-labelledby="auth-title">
      <p class="auth-eyebrow">IL TUO REGISTRO PERSONALE</p>
      <h1 id="auth-title">{{ registering ? 'Crea il tuo account' : 'Bentornato' }}</h1>
      <p class="auth-intro">{{ registering ? 'Inizia a tenere traccia delle tue spese.' : 'Accedi per ritrovare le tue spese.' }}</p>
      <p v-if="auth.notice && !error" class="auth-notice" role="status">{{ auth.notice }}</p>
      <form class="auth-form" @submit.prevent="submit">
        <label class="field"><span>Email</span><input v-model="email" type="email" name="email" autocomplete="email" required maxlength="254" :disabled="busy" /></label>
        <label class="field"><span>Password</span><input v-model="password" type="password" name="password" :autocomplete="registering ? 'new-password' : 'current-password'" required :disabled="busy" /></label>
        <p v-if="registering" class="form-hint">Da 8 a 72 byte.</p>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <button type="submit" class="button primary auth-submit" :disabled="busy">{{ busy ? 'Attendi…' : registering ? 'Crea account' : 'Accedi' }}</button>
      </form>
      <p class="auth-switch">{{ registering ? 'Hai già un account?' : 'Non hai ancora un account?' }} <button type="button" :disabled="busy" @click="switchMode">{{ registering ? 'Accedi' : 'Registrati' }}</button></p>
    </section>
  </main>
</template>
