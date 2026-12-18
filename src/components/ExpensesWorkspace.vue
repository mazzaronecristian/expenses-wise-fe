<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import ExpenseEntry from './ExpenseEntry.vue'
import ExpenseForm from './ExpenseForm.vue'
import {
  adjacentPeriod,
  euro,
  expenseAmounts,
  formatDate,
  periodRange,
  today,
  validDate,
} from '../expenseMath'
import type { DateRange, Expense, Period } from '../expenseMath'
import { useExpenses } from '../stores/expenses'
import { useAuth } from '../stores/auth'
import { sessionVersion } from '../services/session'

const store = useExpenses()
const auth = useAuth()
onMounted(() => void store.load())
const periods = [
  { id: 'day', label: 'Giorno' },
  { id: 'week', label: 'Settimana' },
  { id: 'month', label: 'Mese' },
  { id: 'custom', label: 'Personalizzato' },
] as const

const period = ref<Period>('month')
const anchor = ref(today())
const custom = ref<DateRange>(periodRange('month', anchor.value))
const customStart = ref(custom.value.start)
const customEnd = ref(custom.value.end)
const appliedCustom = ref(false)
const rangeError = ref('')
const range = computed(() =>
  period.value === 'custom' ? custom.value : periodRange(period.value, anchor.value),
)
const rangeKey = computed(() => `${period.value}-${range.value.start}-${range.value.end}`)

const fullDate: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }

const periodLabel = computed(() => {
  const { start, end } = range.value
  if (period.value === 'month') return formatDate(start, { month: 'long', year: 'numeric' })
  if (start === end) return formatDate(start, fullDate)
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  const startLabel = formatDate(start, sameYear ? { day: 'numeric', month: 'short' } : fullDate)
  return `${startLabel} – ${formatDate(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
})

function selectPeriod(next: Period) {
  if (next === period.value) return
  if (next === 'custom' && !appliedCustom.value) custom.value = { ...range.value }
  customStart.value = custom.value.start
  customEnd.value = custom.value.end
  rangeError.value = ''
  period.value = next
}

function navigate(step: number) {
  if (period.value !== 'custom') anchor.value = adjacentPeriod(period.value, anchor.value, step)
}

function applyCustom() {
  const start = customStart.value
  const end = customEnd.value
  if (!validDate(start) || !validDate(end)) {
    rangeError.value = 'Inserisci entrambe le date.'
    return
  }
  if (start > end) {
    rangeError.value = 'La data finale deve essere uguale o successiva alla data iniziale.'
    return
  }

  custom.value = { start, end }
  rangeError.value = ''
  appliedCustom.value = true
}

function inRange(date: string) {
  return date >= range.value.start && date <= range.value.end
}

const visible = computed(() =>
  store.expenses
    .filter((expense) => inRange(expense.date))
    .sort((first, second) => second.date.localeCompare(first.date)),
)

const groups = computed(() => {
  const byDay = new Map<string, Expense[]>()
  for (const expense of visible.value) {
    const group = byDay.get(expense.date)
    if (group) group.push(expense)
    else byDay.set(expense.date, [expense])
  }
  return byDay
})

const totals = computed(() => {
  let spent = 0
  let pending = 0
  let avoidable = 0
  for (const expense of visible.value) {
    const amounts = expenseAmounts(expense)
    spent += amounts.spent
    pending += amounts.pending
    if (expense.avoidable) avoidable += amounts.spent
  }
  return { spent, pending, avoidable }
})

const dialog = ref<{ expense: Expense | null } | null>(null)
const newButton = ref<HTMLButtonElement>()
const status = ref('')
let formTrigger: HTMLElement | null = null

function openExpense(expense: Expense | null, event: MouseEvent) {
  formTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  dialog.value = { expense }
}

function closeExpense() {
  const trigger = formTrigger
  formTrigger = null
  dialog.value = null
  void nextTick(() => (trigger?.isConnected ? trigger : newButton.value)?.focus())
}

async function announce(message: string) {
  status.value = ''
  await nextTick()
  status.value = message
}

function saved(date: string) {
  const editing = Boolean(dialog.value?.expense)
  closeExpense()

  if (!inRange(date)) {
    anchor.value = date
    selectPeriod('day')
  }
  void announce(editing ? 'Spesa aggiornata.' : 'Spesa aggiunta.')
}

async function removeExpense(id: string) {
  const version = sessionVersion.value
  const index = visible.value.findIndex((expense) => expense.id === id)
  const neighbor = visible.value[index + 1] ?? visible.value[index - 1]
  try {
    await store.removeExpense(id)
  void nextTick(() => {
    const target = neighbor ? document.getElementById('delete-expense-' + neighbor.id) : null
    const nextButton = target ?? newButton.value
    nextButton?.focus()
  })
  void announce('Spesa eliminata.')
  } catch (cause) {
    if (version === sessionVersion.value) store.error = cause instanceof Error ? cause.message : 'Impossibile eliminare la spesa.'
  }
}
</script>

<template>
  <header class="masthead">
    <div class="masthead-inner">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true"><span></span></span>
        <span>Spese</span>
      </div>
      <button type="button" class="button secondary logout-button" @click="auth.logout()">Esci</button>
    </div>
  </header>

  <main class="workspace">
    <div class="page-heading">
      <h1>Registro spese</h1>
      <button
        ref="newButton"
        type="button"
        class="button primary new-expense"
        :disabled="store.loading || !store.loaded"
        @click="openExpense(null, $event)"
      >
        <span class="plus-icon" aria-hidden="true"></span> Nuova spesa
      </button>
    </div>

    <div v-if="store.error" class="storage-warning" role="alert">
      {{ store.error }} <button type="button" :disabled="store.loading || store.busyIds.length > 0 || !!dialog" @click="store.load()">Ricarica spese</button>
    </div>

    <section class="period-panel" aria-label="Periodo">
      <div class="period-controls">
        <div class="segments" role="group" aria-label="Tipo di periodo">
          <button
            v-for="option in periods"
            :key="option.id"
            type="button"
            :aria-pressed="period === option.id"
            @click="selectPeriod(option.id)"
          >
            {{ option.label }}
          </button>
        </div>

        <div v-if="period !== 'custom'" class="period-navigation">
          <button
            type="button"
            class="icon-button period-arrow"
            aria-label="Periodo precedente"
            @click="navigate(-1)"
          >
            <span class="chevron left" aria-hidden="true"></span>
          </button>
          <span class="period-label" role="status">{{ periodLabel }}</span>
          <button
            type="button"
            class="icon-button period-arrow"
            aria-label="Periodo successivo"
            @click="navigate(1)"
          >
            <span class="chevron right" aria-hidden="true"></span>
          </button>
        </div>
        <span v-else class="period-label custom-label" role="status">{{ periodLabel }}</span>
      </div>

      <Transition name="reveal">
        <form v-if="period === 'custom'" class="date-form" novalidate @submit.prevent="applyCustom">
          <label class="field"
            ><span>Dal</span><input v-model="customStart" type="date" required
          /></label>
          <label class="field"
            ><span>Al</span><input v-model="customEnd" type="date" required
          /></label>
          <button type="submit" class="button secondary">Applica</button>
          <p v-if="rangeError" class="form-error" role="alert">{{ rangeError }}</p>
        </form>
      </Transition>
    </section>

    <dl class="totals" aria-label="Totali del periodo">
      <div class="total-card spent-card">
        <dt>Speso <span aria-hidden="true">💸</span></dt>
        <dd :key="totals.spent" class="updated-value">{{ euro(totals.spent) }}</dd>
      </div>
      <div class="total-card pending-card">
        <dt>Da ricevere <span aria-hidden="true">🤝</span></dt>
        <dd :key="totals.pending" class="updated-value">{{ euro(totals.pending) }}</dd>
      </div>
      <div class="total-card avoidable-card" :class="{ 'has-avoidable': totals.avoidable > 0 }">
        <dt>Evitabili <span aria-hidden="true">🙈</span></dt>
        <dd>
          <span :key="totals.avoidable" class="updated-value">{{ euro(totals.avoidable) }}</span>
          <span v-if="totals.avoidable > 0" class="avoidable-comment"
            >Applausi: potevano essere ancora sul tuo conto.</span
          >
        </dd>
      </div>
    </dl>

    <section class="activity" aria-labelledby="activity-title">
      <div class="activity-header">
        <h2 id="activity-title">Movimenti</h2>
        <span v-if="visible.length" class="entry-count"
          >{{ visible.length }} {{ visible.length === 1 ? 'spesa' : 'spese' }}</span
        >
      </div>

      <div :key="rangeKey" class="activity-content">
        <div v-for="[date, expenses] in groups" :key="date" class="day-group">
          <h3 class="day-label">
            <time :datetime="date">{{ formatDate(date, { weekday: 'long', ...fullDate }) }}</time>
          </h3>
          <div class="day-entries">
            <ExpenseEntry
              v-for="expense in expenses"
              :key="expense.id"
              :expense="expense"
              :busy="store.loading || store.busyIds.includes(expense.id)"
              @edit="openExpense(expense, $event)"
              @refund="announce"
              @remove="removeExpense(expense.id)"
            />
          </div>
        </div>

        <p v-if="store.loading" role="status">Caricamento spese…</p>
        <div v-else-if="store.loaded && !visible.length" class="empty-state">
          <span class="empty-icon" aria-hidden="true"><span></span></span>
          <p>Nessuna spesa in questo periodo ✨</p>
        </div>
      </div>
    </section>
  </main>

  <div class="sr-only" role="status">{{ status }}</div>
  <ExpenseForm v-if="dialog" :expense="dialog.expense" @close="closeExpense" @saved="saved" />
</template>
