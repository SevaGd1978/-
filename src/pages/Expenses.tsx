import { allExpenseCategories, expenseLabel, isCustomExpenseCategory, normalizeExpenseCategoryName } from '../expenseCatalog'
import { useMemo, useState } from 'react'
import { expenseWithVat, inPeriod, sumExpenses, VAT_PERCENT } from '../calc'
import {
  currentPeriod,
  dateRu,
  expenseAllowsEmptyVehicle,
  expenseSkipsVehicle,
  generalExpenseCategories,
  money,
  periodTitle,
  sharedExpenseCategories,
  type SharedExpenseCategory,
} from '../format'
import { ExpenseForm, SharedExpenseForm } from '../forms'
import { useAuth } from '../auth'
import { useData } from '../store'
import type { ExpenseCategory, TripExpense } from '../types'
import { ConfirmDialog, Drawer, Empty, ExpenseAmount } from '../ui'

export function ExpensesPage() {
  const { state, saveExpense, deleteExpense, createExpenseCategory } = useData()
  const { can } = useAuth()
  const allowed = can('expenses')
  const admin = can('users')
  const customCategories=state.customExpenseCategories??[]
  const categories=allExpenseCategories(customCategories)
  const generalCategories:ExpenseCategory[]=[...generalExpenseCategories,...customCategories.map(c=>c.id)]
  const label=(id:ExpenseCategory)=>expenseLabel(id,customCategories)
  const [categoryEditor,setCategoryEditor]=useState(false)
  const [categoryName,setCategoryName]=useState('')
  const [savingCategory,setSavingCategory]=useState(false)
  const [period, setPeriod] = useState(currentPeriod())
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all')
  const [vehicleId, setVehicleId] = useState('all')
  const [query,setQuery]=useState('')
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const [editor, setEditor] = useState<
    | { mode: 'vehicle'; expense?: TripExpense }
    | { mode: 'shared'; category: SharedExpenseCategory; expense?: TripExpense }
    | { mode: 'general'; category?: ExpenseCategory; expense?: TripExpense }
    | null
  >(null)
  const [confirm, setConfirm] = useState<{ text: string; run: () => void } | null>(null)

  const periods = useMemo(() => {
    const keys = new Set<string>([currentPeriod()])
    for (const expense of state.expenses) keys.add(expense.date.slice(0, 7))
    return [...keys].sort().reverse()
  }, [state.expenses])

  const vehicles = [...state.vehicles].sort((a, b) => a.plate.localeCompare(b.plate, 'ru'))

  const rows = [...state.expenses]
    .filter((expense) => inPeriod(expense.date, period))
    .filter((expense) => (category === 'all' ? true : expense.category === category))
    .filter((expense) =>
      vehicleId === 'all' ? true : vehicleId === 'none' ? expense.vehicleId === '' : expense.vehicleId === vehicleId,
    )
    .filter(e=>`${label(e.category)} ${e.comment} ${state.vehicles.find(v=>v.id===e.vehicleId)?.plate??''}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date))
  const selected=rows.find(e=>e.id===selectedId)??rows[0]

  function openExpense(expense: TripExpense) {
    if (isCustomExpenseCategory(expense.category)) {
      setEditor({mode:'general',category:expense.category,expense})
      return
    }
    if (expenseSkipsVehicle(expense.category)) {
      setEditor({ mode: 'shared', category: expense.category as SharedExpenseCategory, expense })
      return
    }
    if (!expense.vehicleId && expenseAllowsEmptyVehicle(expense.category)) {
      setEditor({ mode: 'general', expense })
      return
    }
    setEditor({ mode: 'vehicle', expense })
  }

  return (
    <div className="stack">
      <section className="kpi-grid" aria-label="Расходы без машины">
        <article className="kpi"><span>Всего по периоду</span><strong className="num">{money(sumExpenses(state.expenses.filter(e=>inPeriod(e.date,period))))}</strong><em>Все категории</em></article>
        {sharedExpenseCategories.map((item) => {
          const matched = state.expenses.filter((expense) => inPeriod(expense.date, period) && expense.category === item)
          const card = (
            <>
              <span>{label(item)}</span>
              <strong className="num">{money(sumExpenses(matched))}</strong>
              <em>Дата, категория, сумма и НДС</em>
            </>
          )
          return allowed ? (
            <button key={item} type="button" className="kpi cost-card" onClick={() => setEditor({ mode: 'shared', category: item })}>
              {card}
            </button>
          ) : (
            <article key={item} className="kpi">
              {card}
            </article>
          )
        })}
        {(() => {
          const matched = state.expenses.filter(
            (expense) =>
              inPeriod(expense.date, period) &&
              expense.vehicleId === '' &&
              generalCategories.includes(expense.category),
          )
          const card = (
            <>
              <span>Общие</span>
              <strong className="num">{money(sumExpenses(matched))}</strong>
              <em>Без машины: дата, статья, сумма и НДС</em>
            </>
          )
          return allowed ? (
            <button type="button" className="kpi cost-card" onClick={() => setEditor({ mode: 'general' })}>
              {card}
            </button>
          ) : (
            <article className="kpi">{card}</article>
          )
        })()}
      </section>
      <section className="card custom-expenses"><div className="section-head"><div><h2>Пользовательские категории общих расходов</h2><p className="muted">Без привязки к машине или рейсу</p></div>{admin?<button className="btn primary" type="button" onClick={()=>setCategoryEditor(true)}>+ Создать категорию</button>:null}</div>
      {customCategories.length?<div className="custom-category-list">{customCategories.map(item=><div className="custom-category" key={item.id}><button className="linkish" type="button" onClick={()=>setCategory(item.id)}>{item.name}</button><strong className="num">{money(sumExpenses(state.expenses.filter(e=>e.category===item.id&&inPeriod(e.date,period))))}</strong>{allowed?<button className="btn small ghost" type="button" onClick={()=>setEditor({mode:'general',category:item.id})}>+ Расход</button>:null}</div>)}</div>:<p className="hint">{admin?'Создайте категорию, например «Аренда офиса» или «Связь».':'Администратор может добавить категории для общих расходов.'}</p>}
      {allowed?<button className="btn ghost" type="button" onClick={()=>setEditor({mode:'general'})}>+ Общий расход</button>:null}</section>
      <div className="toolbar">
        <input className="search" aria-label="Поиск расходов" placeholder="Статья, комментарий, машина" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Период" value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="all">Всё время</option>
          {periods.map((item) => (
            <option key={item} value={item}>
              {periodTitle(item)}
            </option>
          ))}
        </select>
        <select aria-label="Категория" value={category} onChange={(event) => setCategory(event.target.value as ExpenseCategory | 'all')}>
          <option value="all">Все статьи</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {label(item)}
            </option>
          ))}
        </select>
        <select aria-label="Машина" value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
          <option value="all">Все машины</option>
          <option value="none">Без машины</option>
          {vehicles.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>
              {vehicle.plate} · {vehicle.model}
            </option>
          ))}
        </select>
        {allowed ? (
          <button type="button" className="btn primary" onClick={() => setEditor({ mode: 'vehicle' })}>
            Добавить расход
          </button>
        ) : null}
      </div>
      {allowed ? null : <p className="hint">Просмотр. Менять расходы может тот, у кого есть это право.</p>}
      <p className="muted">
        Итого по фильтру: {money(sumExpenses(rows))}. Пустое поле НДС считает {VAT_PERCENT}% (на топливе ноль), вписанная сумма
        записывается как есть. Карточки «Топливо», «Платон», «Ремзона» и «Платные дороги» не спрашивают машину. «Общие» — суточные,
        зарплата, погрузка, стоянка и прочее, тоже без машины. Кнопка «Добавить расход» записывает такую статью на выбранный автомобиль.
      </p>
      <div className="two-col-board"><section className="card">
        <div className="section-head"><h2>Журнал расходов</h2><span className="muted">{rows.length} операций</span></div>
        {rows.length === 0 ? (
          <Empty title="Расходов нет" text="Топливо и общие расходы можно записать без машины. Суточные и зарплату можно привязать к автомобилю." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Машина</th>
                  <th>Статья</th>
                  <th>Комментарий</th>
                  <th className="num">Сумма</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((expense) => {
                  const vehicle = state.vehicles.find((item) => item.id === expense.vehicleId)
                  return (
                    <tr key={expense.id} aria-selected={selected?.id===expense.id} onClick={()=>setSelectedId(expense.id)} className="selectable-row">
                      <td>{dateRu(expense.date)}</td>
                      <td>{expense.vehicleId ? (vehicle ? vehicle.plate : '—') : 'Без машины'}</td>
                      <td><button type="button" className="linkish" onClick={()=>setSelectedId(expense.id)}>{label(expense.category)}</button></td>
                      <td>{expense.comment || '—'}</td>
                      <td className="num">
                        <ExpenseAmount category={expense.category} amount={expense.amount} vat={expense.vat} />
                      </td>
                      <td className="row-actions">
                        {allowed ? (
                          <>
                            <button type="button" className="text-btn" onClick={() => openExpense(expense)}>
                              Изменить
                            </button>
                            <button
                              type="button"
                              className="text-btn danger-text"
                              onClick={() =>
                                setConfirm({
                                  text: `Удалить расход ${money(expenseWithVat(expense.category, expense.amount, expense.vat))}?`,
                                  run: () => void deleteExpense(expense.id),
                                })
                              }
                            >
                              Удалить
                            </button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section><aside className="card detail-pane"><div className="section-head"><h2>Детали операции</h2></div>{selected ? <><h2 className="num">{money(expenseWithVat(selected.category,selected.amount,selected.vat))}</h2><p className="muted">{label(selected.category)} · {dateRu(selected.date)}</p><dl className="trip-facts"><div><dt>Машина</dt><dd>{state.vehicles.find(v=>v.id===selected.vehicleId)?.plate??'Без машины'}</dd></div><div><dt>Рейс</dt><dd>{state.trips.find(t=>t.id===selected.tripId)?.number??'Без привязки'}</dd></div><div><dt>Комментарий</dt><dd>{selected.comment||'—'}</dd></div></dl>{allowed?<button type="button" className="btn primary" onClick={()=>openExpense(selected)}>Изменить расход</button>:null}</>:<Empty title="Выберите расход"/>}<p className="hint">Импорт отчётов и автоматическая сверка будут подключаться отдельным этапом. Сейчас доступен ручной учёт.</p></aside></div>
      {editor ? (
        <Drawer
          title={
            editor.expense
              ? 'Изменить расход'
              : editor.mode === 'shared'
                ? label(editor.category)
                : editor.mode === 'general'
                  ? 'Общий расход'
                  : 'Расход по машине'
          }
          onClose={() => setEditor(null)}
        >
          {editor.mode === 'shared' || editor.mode === 'general' ? (
            <SharedExpenseForm
              category={editor.mode === 'general' ? (editor.category??editor.expense?.category ?? 'other') : editor.category}
              categories={editor.mode === 'general' ? generalCategories : sharedExpenseCategories}
              initial={editor.expense}
              onCancel={() => setEditor(null)}
              onSubmit={async (expense) => {
                if (await saveExpense(expense)) setEditor(null)
              }}
            />
          ) : (
            <ExpenseForm
              initial={editor.expense}
              onCancel={() => setEditor(null)}
              onSubmit={async (expense) => {
                if (await saveExpense(expense)) setEditor(null)
              }}
            />
          )}
        </Drawer>
      ) : null}
      {categoryEditor && admin ? <Drawer title="Новая категория общих расходов" onClose={()=>setCategoryEditor(false)}>
        <form className="form-grid" onSubmit={async event=>{event.preventDefault();const name=normalizeExpenseCategoryName(categoryName);if(!name||savingCategory)return;setSavingCategory(true);try{if(await createExpenseCategory(name)){setCategoryName('');setCategoryEditor(false)}}finally{setSavingCategory(false)}}}>
          <label className="field wide"><span>Название категории</span><input aria-label="Название категории" autoFocus required maxLength={80} value={categoryName} onChange={event=>setCategoryName(event.target.value)} placeholder="Например, аренда офиса"/></label>
          <p className="hint wide">Категория будет доступна всем пользователям с правом записи расходов. Машина и рейс не выбираются.</p>
          <div className="form-actions wide"><button type="button" className="btn ghost" onClick={()=>setCategoryEditor(false)}>Отмена</button><button type="submit" className="btn primary" disabled={!normalizeExpenseCategoryName(categoryName)||savingCategory}>{savingCategory?'Сохранение…':'Создать категорию'}</button></div>
        </form></Drawer>:null}
      {confirm ? (
        <ConfirmDialog
          text={confirm.text}
          confirmLabel="Удалить"
          onNo={() => setConfirm(null)}
          onYes={() => {
            confirm.run()
            setConfirm(null)
          }}
        />
      ) : null}
    </div>
  )
}
