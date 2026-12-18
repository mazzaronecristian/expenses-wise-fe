<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { euro, expenseAmounts } from '../expenseMath'
import type { Expense, Share } from '../expenseMath'
import { useExpenses } from '../stores/expenses'

const props = defineProps<{ expense: Expense; busy: boolean }>()
const emit = defineEmits<{ edit: [event: MouseEvent]; refund: [message: string]; remove: [] }>()
const store = useExpenses()
const expanded = ref(false)
const confirmingDelete = ref(false)
const celebratedShare = ref<string | null>(null)
const celebrationKey = ref(0)
const deleteButton = ref<HTMLButtonElement>()
const keepButton = ref<HTMLButtonElement>()
const amounts = computed(() => expenseAmounts(props.expense))
const shared = computed(() => props.expense.shares.length > 0)

async function toggleDelete() {
  confirmingDelete.value = !confirmingDelete.value
  await nextTick()
  const target = confirmingDelete.value ? keepButton.value : deleteButton.value
  target?.focus()
}

async function toggleRefund(share: Share, name: string) {
  const wasReceived = share.received
  try {
  await store.toggleRefund(props.expense.id, share.id)
  celebratedShare.value = wasReceived ? null : share.id
  if (!wasReceived) celebrationKey.value++
  const action = wasReceived ? 'Rimborso annullato' : 'Rimborso ricevuto'
  const result = amounts.value.pending === 0 ? ' Spesa pareggiata.' : ''
  emit('refund', `${action}. ${name}, ${euro(share.amount)}.${result}`)
  } catch (cause) {
    store.error = cause instanceof Error ? cause.message : 'Impossibile aggiornare il rimborso.'
  }
}
</script>

<template>
  <article class="expense-entry">
    <div class="expense-row">
      <div class="entry-description">
        <h4>{{ expense.description }}</h4>
        <div class="entry-meta">
          <span>{{ expense.category }}</span>
          <span v-if="expense.avoidable" class="avoidable-label">Evitabile</span>
        </div>
      </div>
      <div class="entry-amount">
        <strong :key="amounts.spent" class="updated-value">{{ euro(amounts.spent) }}</strong>
        <button
          v-if="shared"
          class="refund-trigger"
          type="button"
          :aria-expanded="expanded"
          :aria-controls="'refund-' + expense.id"
          :aria-label="
            'Rimborsi per ' +
            expense.description +
            ', ' +
            (amounts.pending ? euro(amounts.pending) + ' da ricevere' : 'pareggiata')
          "
          @click="expanded = !expanded"
        >
          {{ amounts.pending ? euro(amounts.pending) + ' da ricevere' : 'Pareggiata 🎉' }}
          <span class="chevron down" :class="{ flipped: expanded }" aria-hidden="true"></span>
        </button>
      </div>
      <div class="entry-actions">
        <button
          class="icon-button entry-edit"
          type="button"
          :aria-label="'Modifica ' + expense.description"
          title="Modifica"
          :disabled="busy"
          @click="emit('edit', $event)"
        >
          <span class="pencil-icon" aria-hidden="true"></span>
        </button>
        <button
          :id="'delete-expense-' + expense.id"
          ref="deleteButton"
          class="icon-button entry-delete"
          type="button"
          :aria-label="'Elimina ' + expense.description"
          :aria-expanded="confirmingDelete"
          :aria-controls="'delete-confirmation-' + expense.id"
          title="Elimina"
          :disabled="busy"
          @click="toggleDelete"
        >
          <span class="trash-icon" aria-hidden="true"></span>
        </button>
      </div>
    </div>

    <Transition name="reveal">
      <div
        v-show="confirmingDelete"
        :id="'delete-confirmation-' + expense.id"
        class="delete-confirmation"
        role="group"
        :aria-labelledby="'delete-title-' + expense.id"
        @keydown.esc.stop="toggleDelete"
      >
        <p :id="'delete-title-' + expense.id">
          {{ shared ? 'Eliminare questa spesa e i suoi rimborsi?' : 'Eliminare questa spesa?' }}
        </p>
        <div class="confirmation-actions">
          <button ref="keepButton" class="button secondary" type="button" @click="toggleDelete">
            Mantieni
          </button>
          <button class="button danger" type="button" :disabled="busy" @click="emit('remove')">Elimina spesa</button>
        </div>
      </div>
    </Transition>

    <Transition name="reveal">
      <div v-if="shared" v-show="expanded" :id="'refund-' + expense.id" class="refund-details">
        <div class="split-tree has-branches refund-tree">
          <dl class="split-total refund-total">
            <dt>Anticipo</dt>
            <dd>{{ euro(expense.amount) }}</dd>
          </dl>
          <ul class="split-nodes refund-list" aria-label="Quote dei partecipanti">
            <li
              v-for="(share, index) in expense.shares"
              :key="share.id"
              class="split-person refund-node"
              :data-first="index === 0 || undefined"
              :data-last="index === expense.shares.length - 1 || undefined"
              :data-received="share.received || undefined"
            >
              <div class="split-card refund-card">
                <div class="refund-person">
                  <strong>{{ share.name || 'Persona ' + (index + 1) }}</strong>
                  <span>{{ share.received ? 'Ricevuto ✨' : 'In attesa' }}</span>
                </div>
                <strong class="refund-amount">{{ euro(share.amount) }}</strong>
                <button
                  type="button"
                  class="button secondary refund-action"
                  :disabled="busy"
                  :aria-label="
                    (share.received ? 'Annulla rimborso' : 'Segna ricevuto') +
                    ', ' +
                    (share.name || 'Persona ' + (index + 1))
                  "
                  @click="toggleRefund(share, share.name || 'Persona ' + (index + 1))"
                >
                  <span v-if="share.received && celebratedShare === share.id" :key="celebrationKey" class="refund-firework" aria-hidden="true">
                    <span v-for="n in 16" :key="n" class="firework-particle" :style="{ '--i': n }"></span>
                    <span class="firework-ring"></span>
                    <span class="firework-ring firework-ring-late"></span>
                  </span>
                  {{ share.received ? 'Annulla rimborso' : 'Segna ricevuto' }}
                </button>
              </div>
            </li>
          </ul>
        </div>
        <dl class="refund-summary">
          <div>
            <dt>La tua quota</dt>
            <dd>{{ euro(amounts.own) }}</dd>
          </div>
          <div>
            <dt>Da ricevere</dt>
            <dd :key="amounts.pending" class="updated-value">{{ euro(amounts.pending) }}</dd>
          </div>
        </dl>
      </div>
    </Transition>
  </article>
</template>
