import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Expense } from '../expenseMath'
import { ApiError, expensesApi } from '../services/expensesApi'
import type { ExpenseInput } from '../services/expensesApi'

export const defaultCategory = 'Altro'
export class ExpenseConflictError extends Error {}
export function categoryKey(name: string) {
  return name.trim().normalize('NFC').toLocaleLowerCase('it-IT')
}

export const useExpenses = defineStore('expenses', () => {
  const expenses = ref<Expense[]>([])
  const sessionCategories = ref<string[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref('')
  const busyIds = ref<string[]>([])
  let generation = 0
  function reset() {
    generation++
    expenses.value = []
    sessionCategories.value = []
    loading.value = false
    loaded.value = false
    error.value = ''
    busyIds.value = []
  }
  const categories = computed(() => {
    const result = [defaultCategory]
    for (const name of [...expenses.value.map((expense) => expense.category), ...sessionCategories.value]) {
      if (name && !result.some((category) => categoryKey(category) === categoryKey(name))) result.push(name)
    }
    return result
  })

  function addCategory(input: string) {
    const name = input.trim()
    if (!name) return 'Inserisci un nome per la categoria.'
    if (categories.value.some((category) => categoryKey(category) === categoryKey(name))) return 'Esiste già una categoria con questo nome.'
    sessionCategories.value.push(name)
  }

  function replace(expense: Expense) {
    const index = expenses.value.findIndex(({ id }) => id === expense.id)
    if (index < 0) expenses.value.push(expense)
    else expenses.value.splice(index, 1, expense)
  }

  async function load() {
    if (loading.value || busyIds.value.length) return
    const current = generation
    loading.value = true
    error.value = ''
    try {
      const result = await expensesApi.list()
      if (current !== generation) return
      expenses.value = result
      loaded.value = true
    } catch (cause) {
      if (current === generation) error.value = cause instanceof Error ? cause.message : 'Impossibile caricare le spese.'
    } finally { if (current === generation) loading.value = false }
  }

  async function refresh(id: string) {
    const current = generation
    try { const expense = await expensesApi.get(id); if (current === generation) replace(expense) }
    catch (cause) {
      if (current !== generation) throw cause
      if (cause instanceof ApiError && cause.status === 404) expenses.value = expenses.value.filter((expense) => expense.id !== id)
      else throw cause
    }
  }

  async function run<T>(id: string, operation: () => Promise<T>): Promise<T> {
    const current = generation
    if (busyIds.value.includes(id)) throw new Error('Operazione già in corso.')
    error.value = ''
    busyIds.value.push(id)
    try { return await operation() }
    catch (cause) {
      if (current === generation && cause instanceof ApiError && cause.status === 409) {
        try { await refresh(id) } catch { throw new ExpenseConflictError('La spesa è stata modificata. Impossibile ricaricarla: chiudi la finestra e ricarica le spese.') }
        throw new ExpenseConflictError('La spesa è stata modificata. Chiudi e riapri la spesa per riprovare con i dati aggiornati.')
      }
      throw cause
    } finally { if (current === generation) busyIds.value = busyIds.value.filter((busyId) => busyId !== id) }
  }

  async function saveExpense(input: ExpenseInput, id?: string) {
    const current = generation
    return run(id ?? 'new', async () => {
      const saved = id ? await expensesApi.update(id, input) : await expensesApi.create(input)
      if (current === generation) replace(saved)
      return saved
    })
  }
  async function removeExpense(id: string) {
    const current = generation
    await run(id, async () => {
      await expensesApi.remove(id)
      if (current === generation) expenses.value = expenses.value.filter((expense) => expense.id !== id)
    })
  }
  async function toggleRefund(expenseId: string, shareId: string) {
    const current = generation
    await run(expenseId, async () => {
      const share = expenses.value.find(({ id }) => id === expenseId)?.shares.find(({ id }) => id === shareId)
      if (!share) throw new Error('Quota non trovata. Ricarica le spese e riprova.')
      const received = !share.received
      await expensesApi.setRefund(expenseId, shareId, received)
      if (current === generation) share.received = received
    })
  }
  return { categories, expenses, loading, loaded, error, busyIds, addCategory, load, saveExpense, removeExpense, toggleRefund, reset }
})
