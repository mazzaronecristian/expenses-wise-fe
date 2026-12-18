<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { categoryKey, useExpenses } from '../stores/expenses'

const selection = defineModel<string>({ required: true })
const store = useExpenses()
const input = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const query = ref(selection.value)
const searching = ref(false)
const open = ref(false)
const active = ref(-1)

const exactMatch = computed(() =>
  store.categories.find((name) => categoryKey(name) === categoryKey(query.value)),
)

const options = computed(() => {
  const key = searching.value ? categoryKey(query.value) : ''
  const matches = store.categories
    .filter((name) => categoryKey(name).includes(key))
    .map((name) => ({ name, create: false }))

  if (key && !exactMatch.value) matches.push({ name: query.value.trim(), create: true })
  return matches
})

const listId = 'expense-category-options'
const optionId = (index: number) => `${listId}-${index}`

function show() {
  open.value = true
  if (!searching.value) input.value?.select()
}

function search(event: Event) {
  query.value = (event.target as HTMLInputElement).value
  searching.value = true
  active.value = -1
  open.value = true
  if (list.value) list.value.scrollTop = 0
}

function close(name = selection.value) {
  open.value = false
  searching.value = false
  active.value = -1
  query.value = name
}

function commit(name: string) {
  selection.value = name
  close(name)
}

function blur() {
  if (searching.value && exactMatch.value) commit(exactMatch.value)
  else close()
}

function choose(option: { name: string; create: boolean }) {
  if (option.create) {
    const error = store.addCategory(option.name)
    if (error) {
      if (exactMatch.value) commit(exactMatch.value)
      return
    }
  }

  commit(option.name)
}

async function move(step: number) {
  if (!open.value) show()
  if (!options.value.length) return

  if (active.value === -1) active.value = step > 0 ? 0 : options.value.length - 1
  else active.value = (active.value + step + options.value.length) % options.value.length
  await nextTick()
  document.getElementById(optionId(active.value))?.scrollIntoView({ block: 'nearest' })
}

function enter(event: KeyboardEvent) {
  if (!open.value) return
  event.preventDefault()
  const option = options.value[active.value]
  if (option) choose(option)
  else if (searching.value && exactMatch.value) choose({ name: exactMatch.value, create: false })
  else if (searching.value && options.value.length === 1 && options.value[0])
    choose(options.value[0])
}

function escape(event: KeyboardEvent) {
  if (!open.value) return
  event.preventDefault()
  event.stopPropagation()
  close()
}
</script>

<template>
  <div class="category-picker">
    <label class="field">
      <span>Categoria</span>
      <input
        ref="input"
        :value="query"
        type="text"
        role="combobox"
        :aria-expanded="open"
        :aria-controls="listId"
        :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
        aria-autocomplete="list"
        autocomplete="off"
        placeholder="Cerca categoria"
        maxlength="50"
        @focus="show"
        @click="show"
        @input="search"
        @blur="blur"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter="enter"
        @keydown.esc="escape"
      />
    </label>
    <ul
      v-show="open"
      :id="listId"
      ref="list"
      class="category-options"
      role="listbox"
      aria-label="Categorie"
    >
      <li
        v-for="(option, index) in options"
        :id="optionId(index)"
        :key="option.name"
        role="option"
        :aria-selected="index === active"
        :class="{ 'create-option': option.create }"
        @pointerdown.prevent
        @click="choose(option)"
      >
        {{ option.create ? `Crea «${option.name}»` : option.name }}
      </li>
    </ul>
  </div>
</template>
