import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Expense } from '../expenseMath'

const archiveKey = 'expenses-wise-v2'
export const defaultCategory = 'Altro'

interface Archive {
  categories: string[]
  expenses: Expense[]
}

export function categoryKey(name: string) {
  return name.trim().normalize('NFC').toLocaleLowerCase('it-IT')
}

export const useExpenses = defineStore('expenses', () => {
  const initial: Archive = { categories: [defaultCategory], expenses: [] }
  const storageError = ref('')
  let archiveUnreadable = false

  try {
    const saved = localStorage.getItem(archiveKey)
    if (saved !== null) {
      const archive = JSON.parse(saved) as Archive
      if (
        !Array.isArray(archive.categories) ||
        !archive.categories.includes(defaultCategory) ||
        !Array.isArray(archive.expenses)
      ) {
        throw new Error('Invalid archive')
      }
      Object.assign(initial, archive)
    }
  } catch {
    archiveUnreadable = true
    storageError.value = 'Impossibile leggere l’archivio. Le modifiche resteranno in questa scheda.'
  }

  const categories = ref(initial.categories)
  const expenses = ref(initial.expenses)

  function persist() {
    if (archiveUnreadable) return

    try {
      localStorage.setItem(
        archiveKey,
        JSON.stringify({
          categories: categories.value,
          expenses: expenses.value,
        }),
      )
      storageError.value = ''
    } catch {
      storageError.value = 'Salvataggio non riuscito. Le modifiche resteranno in questa scheda.'
    }
  }

  function addCategory(input: string) {
    const name = input.trim()
    if (!name) return 'Inserisci un nome per la categoria.'
    if (categories.value.some((category) => categoryKey(category) === categoryKey(name))) {
      return 'Esiste già una categoria con questo nome.'
    }

    categories.value.push(name)
    persist()
  }

  function saveExpense(expense: Expense) {
    const index = expenses.value.findIndex(({ id }) => id === expense.id)
    if (index === -1) expenses.value.unshift(expense)
    else expenses.value.splice(index, 1, expense)
    persist()
  }

  function removeExpense(id: string) {
    expenses.value = expenses.value.filter((expense) => expense.id !== id)
    persist()
  }

  function toggleRefund(expenseId: string, shareId: string) {
    const expense = expenses.value.find(({ id }) => id === expenseId)
    const share = expense?.shares.find(({ id }) => id === shareId)
    if (!share) return

    share.received = !share.received
    persist()
  }

  return {
    categories,
    expenses,
    storageError,
    addCategory,
    saveExpense,
    removeExpense,
    toggleRefund,
  }
})
