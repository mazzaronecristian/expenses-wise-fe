<script setup lang="ts">
import { watch } from 'vue'
import AuthPage from './components/AuthPage.vue'
import ExpensesWorkspace from './components/ExpensesWorkspace.vue'
import { sessionVersion } from './services/session'
import { useAuth } from './stores/auth'
import { useExpenses } from './stores/expenses'

const auth = useAuth()
const expenses = useExpenses()
watch(sessionVersion, () => expenses.reset(), { flush: 'sync' })
</script>

<template>
  <ExpensesWorkspace v-if="auth.authenticated" :key="sessionVersion" />
  <AuthPage v-else />
</template>
