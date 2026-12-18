<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { equalShares, euro, parseCents, today, uid, validDate } from '../expenseMath'
import type { Expense, Share, SplitMode } from '../expenseMath'
import { defaultCategory, ExpenseConflictError, useExpenses } from '../stores/expenses'
import CategoryPicker from './CategoryPicker.vue'

const props = defineProps<{ expense: Expense | null }>()
const emit = defineEmits<{ close: []; saved: [date: string] }>()

const store = useExpenses()
const original = props.expense
const formatInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
const description = ref(original?.description ?? '')
const amount = ref(original ? formatInput(original.amount) : '')
const date = ref(original?.date ?? today())
const category = ref(original?.category ?? defaultCategory)
const avoidable = ref(original?.avoidable ?? false)
const shared = ref(Boolean(original?.splitMode))
const mode = ref<SplitMode>(original?.splitMode ?? 'equal')
const locked = Boolean(original?.shares.some(({ received }) => received))
const maxPeople = 99
const newParticipant = () => ({ id: uid(), name: '', amount: '' })
const participants = ref(
  original?.shares.length
    ? original.shares.map((share) => ({
        id: share.id,
        name: share.name,
        amount: formatInput(share.amount),
      }))
    : [newParticipant()],
)
const total = computed(() => parseCents(amount.value))
const equal = computed(() => equalShares(total.value ?? 0, participants.value.length + 1))
const otherAmounts = computed(() =>
  participants.value.map((participant, index) =>
    mode.value === 'equal' ? equal.value[index + 1] : parseCents(participant.amount),
  ),
)
const otherTotal = computed(() =>
  otherAmounts.value.reduce<number>((sum, cents) => sum + (cents ?? 0), 0),
)
const validShares = computed(
  () =>
    participants.value.length > 0 &&
    otherAmounts.value.every((cents) => cents !== undefined && cents > 0) &&
    total.value !== undefined &&
    otherTotal.value <= total.value,
)

function equalInput(index: number) {
  return total.value === undefined ? '' : formatInput(equal.value[index + 1] ?? 0)
}

function useExactShares() {
  if (mode.value === 'exact') return

  participants.value.forEach((participant, index) => {
    participant.amount = equalInput(index)
  })
  mode.value = 'exact'
}

function toggleEqual(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.checked) mode.value = 'equal'
  else useExactShares()
}

function editShare(index: number, event: Event) {
  const participant = participants.value[index]
  if (!participant) return

  useExactShares()
  participant.amount = (event.target as HTMLInputElement).value
}

const dialog = ref<HTMLDialogElement>()
const splitTotal = ref<HTMLElement>()
const peopleInput = ref<HTMLInputElement>()
const descriptionInput = ref<HTMLInputElement>()
const errorText = ref<HTMLElement>()
const error = ref('')
const saving = ref(false)
const conflicted = ref(false)
let nodePositions = new Map<Element, number>()
const layoutMotions = new WeakMap<HTMLElement, Animation>()
const arrivalEase = 'cubic-bezier(.16, 1, .3, 1)'

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function rememberSplitLayout() {
  const modal = dialog.value
  const origin = splitTotal.value
  const list = modal?.querySelector('.split-nodes')
  const content = modal?.querySelector<HTMLElement>('.form-content')
  const controls = modal?.querySelector('.split-controls')
  const heading = modal?.querySelector('.dialog-heading')
  const own = modal?.querySelector('.own-share')
  const footer = modal?.querySelector('.form-actions')
  if (!modal || !origin || !list || !content || !controls || !heading || !own || !footer) return

  const modalTop = modal.getBoundingClientRect().top
  const contentTop = content.getBoundingClientRect().top
  const originTop = origin.getBoundingClientRect().top - contentTop
  const listTop = list.getBoundingClientRect().top
  const rows = new Map<Element, number>()
  for (const node of list.querySelectorAll<HTMLElement>('.split-person:not([inert])')) {
    rows.set(node, node.getBoundingClientRect().top - listTop)
  }
  nodePositions = rows
  const shareWasVisible =
    own.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top + 1

  return {
    modal,
    origin,
    content,
    controls,
    heading,
    own,
    footer,
    list,
    rows,
    modalTop,
    contentTop: contentTop - modalTop,
    originTop,
    shareWasVisible,
  }
}

function glideToLayout(element: HTMLElement, previousTop: number, containerTop = 0) {
  layoutMotions.get(element)?.cancel()
  const offset = previousTop - (element.getBoundingClientRect().top - containerTop)
  if (Math.abs(offset) < 0.5) return

  const motion = element.animate([{ translate: `0 ${offset}px` }, { translate: 'none' }], {
    duration: 260,
    easing: arrivalEase,
    fill: 'backwards',
  })
  layoutMotions.set(element, motion)
}

async function settleSplitLayout(layout: ReturnType<typeof rememberSplitLayout>, adding = false) {
  if (!layout) return
  await nextTick()
  const { modal, origin, content, controls, heading, own, footer, list, rows } = layout
  if (!origin.isConnected) return

  layoutMotions.get(modal)?.cancel()
  layoutMotions.get(content)?.cancel()

  // Keep the updated share above the sticky footer when both it and the controls fit.
  if (adding && layout.shareWasVisible) {
    const needed = own.getBoundingClientRect().bottom - footer.getBoundingClientRect().top + 8
    const available =
      controls.getBoundingClientRect().top - heading.getBoundingClientRect().bottom - 8
    if (needed > 0 && needed <= available) modal.scrollTop += needed
  }

  if (reducedMotion()) return

  // Compose dialog and scroll corrections before moving objects within the graph.
  glideToLayout(modal, layout.modalTop)
  glideToLayout(content, layout.contentTop, modal.getBoundingClientRect().top)
  glideToLayout(origin, layout.originTop, content.getBoundingClientRect().top)
  const listTop = list.getBoundingClientRect().top
  for (const [node, top] of rows) {
    if (node instanceof HTMLElement && node.isConnected && !node.inert) {
      glideToLayout(node, top, listTop)
    }
  }
}

function changePeople(count: number) {
  if (count === participants.value.length) return

  const adding = count > participants.value.length
  const layout = rememberSplitLayout()
  if (count < participants.value.length) {
    participants.value.splice(count)
  } else {
    while (participants.value.length < count) participants.value.push(newParticipant())
  }
  void settleSplitLayout(layout, adding)
}

function setPeople(event: Event) {
  const input = event.target as HTMLInputElement
  const count = input.valueAsNumber
  if (!Number.isInteger(count) || count < 0 || count > maxPeople) {
    input.value = String(participants.value.length)
    return
  }

  changePeople(count)
}

function stepPeople(step: number) {
  const input = peopleInput.value
  if (!input) return

  const draft = input.valueAsNumber
  const count =
    Number.isInteger(draft) && draft >= 0 && draft <= maxPeople ? draft : participants.value.length
  const next = Math.min(maxPeople, Math.max(0, count + step))
  changePeople(next)
  input.value = String(next)
}

function removePerson(index: number) {
  const trigger = document.activeElement
  const layout = rememberSplitLayout()
  participants.value.splice(index, 1)
  void settleSplitLayout(layout)
  void nextTick(() => {
    if (trigger instanceof HTMLElement && trigger.closest('[inert]')) {
      peopleInput.value?.focus({ preventScroll: true })
    }
  })
}

function freezeNode(element: Element) {
  if (!(element instanceof HTMLElement)) return
  element.style.top = `${nodePositions.get(element) ?? element.offsetTop}px`
  layoutMotions.get(element)?.cancel()
  element.style.position = 'absolute'
  element.style.insetInline = '0'
  element.inert = true
}

async function animateNode(element: Element, entering: boolean, done: () => void) {
  await nextTick()
  const card = element.querySelector<HTMLElement>('.split-card')
  const origin = splitTotal.value
  const source = origin?.getBoundingClientRect()
  if (!card || !origin || !source?.width || !element.isConnected || reducedMotion()) {
    done()
    return
  }

  const { transform, opacity } = getComputedStyle(card)
  for (const animation of card.getAnimations()) animation.cancel()
  const target = card.getBoundingClientRect()
  const originTop = entering
    ? source.top
    : (origin.offsetParent?.getBoundingClientRect().top ?? source.top) + origin.offsetTop
  const x = source.left + source.width / 2 - target.left - target.width / 2
  const y = originTop + source.height / 2 - target.top - target.height / 2
  const collapsed = { transform: `translate(${x}px, ${y}px) scale(.34)`, opacity: 0 }
  const frames = entering
    ? [collapsed, { opacity: 1, offset: 0.42 }, { transform: 'none', opacity: 1 }]
    : [{ transform, opacity }, { opacity: Number(opacity) * 0.5, offset: 0.36 }, collapsed]

  if (entering) element.classList.add('split-person-arriving')
  const animation = card.animate(frames, {
    duration: entering ? 290 : 220,
    easing: entering ? arrivalEase : 'cubic-bezier(.48, 0, .75, .58)',
    fill: 'backwards',
  })
  const finish = () => {
    if (entering) element.classList.remove('split-person-arriving')
    done()
  }
  animation.finished.then(finish, finish)
}

onMounted(() => {
  dialog.value?.showModal()
  descriptionInput.value?.focus()
})

function close() {
  if (saving.value) return
  dialog.value?.close()
  emit('close')
}

async function fail(message: string) {
  error.value = message
  await nextTick()
  errorText.value?.focus()
}

async function save() {
  if (saving.value || conflicted.value) return
  error.value = ''
  const expenseAmount = total.value
  if (!description.value.trim()) return fail('Inserisci una descrizione.')
  if (expenseAmount === undefined || expenseAmount <= 0) {
    return fail('Inserisci un importo maggiore di zero con al massimo due decimali.')
  }
  if (!validDate(date.value)) return fail('Inserisci una data valida.')

  let shares: Share[] = []
  if (locked && original) {
    shares = original.shares
  } else if (shared.value) {
    if (!participants.value.length)
      return fail('Aggiungi almeno una persona per dividere la spesa.')
    if (!validShares.value) {
      return fail('Ogni quota altrui deve essere positiva. La somma non può superare l’anticipo.')
    }

    shares = participants.value.map(({ id, name }, index) => ({
      id,
      name: name.trim(),
      amount: otherAmounts.value[index] ?? 0,
      received: false,
    }))
  }

  saving.value = true
  try {
    await store.saveExpense({
    description: description.value.trim(),
    amount: locked && original ? original.amount : expenseAmount,
    date: date.value,
    category: category.value,
    avoidable: avoidable.value,
    splitMode: shared.value ? mode.value : null,
    shares,
    }, original?.id)

    dialog.value?.close()
    emit('saved', date.value)
  } catch (cause) {
    conflicted.value = cause instanceof ExpenseConflictError
    await fail(cause instanceof Error ? cause.message : 'Impossibile salvare la spesa.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="expense-dialog"
    aria-labelledby="expense-form-title"
    @cancel.prevent="close"
  >
    <div class="dialog-panel">
      <header class="dialog-heading">
        <h2 id="expense-form-title">{{ original ? 'Modifica spesa' : 'Nuova spesa' }}</h2>
        <button type="button" class="icon-button close-button" aria-label="Chiudi" @click="close">
          ×
        </button>
      </header>

      <form class="expense-form" novalidate @submit.prevent="save">
        <div class="form-content">
          <div class="form-grid">
            <label class="field full">
              <span>Descrizione</span>
              <input
                ref="descriptionInput"
                v-model="description"
                placeholder="Es. Pranzo con amici"
                maxlength="200"
                required
              />
            </label>
            <label class="field">
              <span>Importo in euro</span>
              <input
                v-model="amount"
                inputmode="decimal"
                placeholder="0,00"
                :disabled="locked"
                required
              />
            </label>
            <label class="field">
              <span>Data</span>
              <input v-model="date" type="date" required />
            </label>
            <CategoryPicker v-model="category" class="full" />
          </div>

          <div class="flags">
            <label class="check-option">
              <input v-model="avoidable" type="checkbox" />
              <span>Evitabile</span>
            </label>
            <label class="check-option">
              <input v-model="shared" type="checkbox" :disabled="locked" />
              <span>Da dividere</span>
            </label>
          </div>

          <Transition name="reveal">
            <fieldset v-if="shared" class="split-form" :disabled="locked">
              <legend>Ripartizione</legend>
              <p v-if="locked" class="form-hint locked-note">
                Per cambiare l’anticipo o le quote, annulla prima i rimborsi ricevuti nel dettaglio
                della spesa.
              </p>
              <div class="split-controls">
                <div class="field split-count">
                  <label for="expense-people-count">Altre persone</label>
                  <div class="split-stepper">
                    <input
                      id="expense-people-count"
                      ref="peopleInput"
                      :value="participants.length"
                      type="number"
                      min="0"
                      :max="maxPeople"
                      step="1"
                      inputmode="numeric"
                      @change="setPeople"
                      @keydown.enter.prevent="setPeople"
                    />
                    <button
                      type="button"
                      aria-label="Diminuisci il numero di persone"
                      :disabled="participants.length === 0"
                      @mousedown.prevent
                      @click="stepPeople(-1)"
                    >
                      <span class="chevron down" aria-hidden="true"></span>
                    </button>
                    <button
                      type="button"
                      aria-label="Aumenta il numero di persone"
                      :disabled="participants.length === maxPeople"
                      @mousedown.prevent
                      @click="stepPeople(1)"
                    >
                      <span class="chevron down flipped" aria-hidden="true"></span>
                    </button>
                  </div>
                </div>
                <label class="check-option equal-option">
                  <input type="checkbox" :checked="mode === 'equal'" @change="toggleEqual" />
                  <span>Quote uguali</span>
                </label>
              </div>

              <div class="split-tree" :class="{ 'has-branches': participants.length > 0 }">
                <div ref="splitTotal" class="split-total">
                  <span>Totale</span>
                  <strong>{{ total === undefined ? '—' : euro(total) }}</strong>
                </div>
                <TransitionGroup
                  tag="ul"
                  class="split-nodes"
                  appear
                  :css="false"
                  @enter="(element, done) => animateNode(element, true, done)"
                  @leave="(element, done) => animateNode(element, false, done)"
                  @before-leave="freezeNode"
                >
                  <li
                    v-for="(participant, index) in participants"
                    :key="participant.id"
                    class="split-person"
                    :data-first="index === 0 || undefined"
                    :data-last="index === participants.length - 1 || undefined"
                  >
                    <div class="split-card">
                      <div class="split-card-fields">
                        <label class="field split-name">
                          <span class="sr-only">Nome, persona {{ index + 1 }}</span>
                          <input v-model="participant.name" placeholder="Nome" maxlength="80" />
                        </label>
                        <label class="field split-due">
                          <span class="sr-only">Quota in euro, persona {{ index + 1 }}</span>
                          <input
                            :value="mode === 'equal' ? equalInput(index) : participant.amount"
                            inputmode="decimal"
                            placeholder="0,00"
                            @input="editShare(index, $event)"
                          />
                          <span aria-hidden="true">€</span>
                        </label>
                      </div>
                      <button
                        class="icon-button split-remove"
                        type="button"
                        :aria-label="
                          'Rimuovi ' + (participant.name.trim() || 'persona ' + (index + 1))
                        "
                        title="Rimuovi persona"
                        @click="removePerson(index)"
                      ></button>
                    </div>
                  </li>
                </TransitionGroup>
              </div>

              <div class="own-share">
                <span>La tua quota</span>
                <strong>{{ validShares ? euro((total ?? 0) - otherTotal) : '—' }}</strong>
              </div>
            </fieldset>
          </Transition>

          <p v-if="error" ref="errorText" class="form-error" tabindex="-1" role="alert">
            {{ error }}
          </p>
        </div>

        <footer class="form-actions">
          <button type="button" class="button secondary cancel-action" @click="close">
            Annulla
          </button>
          <button type="submit" class="button primary" :disabled="saving || conflicted">{{ saving ? 'Salvataggio…' : 'Salva spesa' }}</button>
        </footer>
      </form>
    </div>
  </dialog>
</template>
