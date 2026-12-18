import type { Expense } from '../expenseMath'
import { request } from './api'
export { ApiError } from './api'

export type ExpenseInput = Omit<Expense, 'id'>
const expensePath = (id: string) => `/expenses/${encodeURIComponent(id)}`
export const expensesApi = {
  list: () => request<Expense[]>('/expenses'),
  get: (id: string) => request<Expense>(expensePath(id)),
  create: (expense: ExpenseInput) => request<Expense>('/expenses', { method: 'POST', body: JSON.stringify(expense) }),
  update: (id: string, expense: ExpenseInput) => request<Expense>(expensePath(id), { method: 'PUT', body: JSON.stringify(expense) }),
  remove: (id: string) => request<void>(expensePath(id), { method: 'DELETE' }),
  setRefund: (id: string, shareId: string, received: boolean) => request<void>(`${expensePath(id)}/shares/${encodeURIComponent(shareId)}`, { method: 'PATCH', body: JSON.stringify({ received }) }),
}
