import { useMemo, useState } from 'react'
import { expenseWithVat, inPeriod, sumExpenses, VAT_PERCENT } from '../calc'
import {
  currentPeriod,
  dateRu,
  expenseCategories,
  expenseCategoryLabel,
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
  const { state, saveExpense, deleteExpense } = useData()
  const { can } = useAuth()
  const allowed = can('expenses')
  const [period, setPeriod] = useState(currentPeriod())
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all')
  const [vehicleId, setVehicleId] = useState('all')
  const [query,setQuery]=useState('')
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const [editor, setEditor] = useState<
    | { mode: 'vehicle'; expense?: TripExpense }
    | { mode: 'shared'; category: SharedExpenseCategory; expense?: TripExpense }
    | { mode: 'general'; expense?: TripExpense }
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
    .filter(e=>`${expenseCategoryLabel[e.category]} ${e.comment} ${state.vehicles.find(v=>v.id===e.vehicleId)?.plate??''}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date))
  const selected=rows.find(e=>e.id===selectedId)??rows[0]

  function openExpense(expense: TripExpense) {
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
              <span>{expenseCategoryLabel[item]}</span>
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
              (generalExpenseCategories as readonly string[]).includes(expense.category),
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
          {expenseCategories.map((item) => (
            <option key={item} value={item}>
              {expenseCategoryLabel[item]}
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
                      <td><button type="button" className="linkish" onClick={()=>setSelectedId(expense.id)}>{expenseCategoryLabel[expense.category]}</button></td>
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
      </section><aside className="card detail-pane"><div className="section-head"><h2>Детали операции</h2></div>{selected ? <><h2 className="num">{money(expenseWithVat(selected.category,selected.amount,selected.vat))}</h2><p className="muted">{expenseCategoryLabel[selected.category]} · {dateRu(selected.date)}</p><dl className="trip-facts"><div><dt>Машина</dt><dd>{state.vehicles.find(v=>v.id===selected.vehicleId)?.plate??'Без машины'}</dd></div><div><dt>Рейс</dt><dd>{state.trips.find(t=>t.id===selected.tripId)?.number??'Без привязки'}</dd></div><div><dt>Комментарий</dt><dd>{selected.comment||'—'}</dd></div></dl>{allowed?<button type="button" className="btn primary" onClick={()=>openExpense(selected)}>Изменить расход</button>:null}</>:<Empty title="Выберите расход"/>}<p className="hint">Импорт отчётов и автоматическая сверка будут подключаться отдельным этапом. Сейчас доступен ручной учёт.</p></aside></div>
      {editor ? (
        <Drawer
          title={
            editor.expense
              ? 'Изменить расход'
              : editor.mode === 'shared'
                ? expenseCategoryLabel[editor.category]
                : editor.mode === 'general'
                  ? 'Общие'
                  : 'Расход по машине'
          }
          onClose={() => setEditor(null)}
        >
          {editor.mode === 'shared' || editor.mode === 'general' ? (
            <SharedExpenseForm
              category={editor.mode === 'general' ? (editor.expense?.category ?? 'other') : editor.category}
              categories={editor.mode === 'general' ? generalExpenseCategories : sharedExpenseCategories}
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
