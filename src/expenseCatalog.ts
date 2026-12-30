import type { BuiltinExpenseCategory, CustomExpenseCategory, CustomExpenseCategoryId, ExpenseCategory } from './types.ts'

export const builtinExpenseLabels: Record<BuiltinExpenseCategory,string> = {
  fuel:'Топливо', toll:'Платные дороги', platon:'Платон', workshop:'Ремзона',
  driver:'Суточные водителя', salary:'Зарплата', loading:'Погрузка и разгрузка', parking:'Стоянка', other:'Прочее',
}
export function isCustomExpenseCategory(value: unknown): value is CustomExpenseCategoryId {
  return typeof value==='string' && /^custom_[a-f0-9]{32}$/.test(value)
}
export function normalizeExpenseCategoryName(value: unknown) {
  if(typeof value!=='string') return null
  const name=value.normalize('NFC').trim().replace(/\s+/gu,' ')
  return name.length>0 && name.length<=80 && !/[\u0000-\u001f\u007f]/u.test(name)?name:null
}
export function expenseCategoryKey(name:string) { return name.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ru-RU') }
export function expenseLabel(category:ExpenseCategory, custom:readonly CustomExpenseCategory[] = []) {
  if(isCustomExpenseCategory(category)) return custom.find(item=>item.id===category)?.name??'Пользовательская категория'
  return builtinExpenseLabels[category as BuiltinExpenseCategory]??category
}
export function allExpenseCategories(custom:readonly CustomExpenseCategory[] = []): ExpenseCategory[] {
  return [...Object.keys(builtinExpenseLabels) as BuiltinExpenseCategory[],...custom.map(item=>item.id)]
}
