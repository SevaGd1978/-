import { useState } from 'react'
import { debtOf, isOverdue, sumAmounts } from '../calc'
import { dateRu, money, payMethodLabel, todayIso } from '../format'
import { PaymentForm } from '../forms'
import { useAuth } from '../auth'
import { useData } from '../store'
import { tripRouteLabel } from '../tripRoute.ts'
import type { Payment } from '../types'
import { Badge, ConfirmDialog, Drawer, Empty } from '../ui'

export function PaymentsPage({ onOpenTrip }: { onOpenTrip: (id: string) => void }) {
  const { state, savePayment, deletePayment } = useData()
  const { can } = useAuth()
  const allowed = can('payments')
  const [onlyDebt, setOnlyDebt] = useState(true)
  const [dueFilter,setDueFilter]=useState<'all'|'overdue'|'week'>('all')
  const [query,setQuery]=useState('')
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const [view,setView]=useState<'debts'|'journal'>('debts')
  const [editor, setEditor] = useState<{ payment?: Payment; tripId?: string } | null>(null)
  const [confirm, setConfirm] = useState<{ text: string; run: () => void } | null>(null)
  const today = todayIso()
  const weekDate=new Date();weekDate.setDate(weekDate.getDate()+7);const week= `${weekDate.getFullYear()}-${String(weekDate.getMonth()+1).padStart(2,'0')}-${String(weekDate.getDate()).padStart(2,'0')}`

  const allRows = [...state.trips]
    .map((trip) => {
      const paid = sumAmounts(state.payments.filter((payment) => payment.tripId === trip.id))
      const debt = debtOf(trip, paid)
      return { trip, paid, debt, overdue: isOverdue(trip, debt, today) }
    })
  const overdueRows=allRows.filter(r=>r.overdue)
  const dueWeek=allRows.filter(r=>r.debt>0 && r.trip.payDue>=today && r.trip.payDue<=week)
  const tripRows=allRows.filter(row=>!onlyDebt||row.debt>0).filter(row=>dueFilter==='all'||(dueFilter==='overdue'&&row.overdue)||(dueFilter==='week'&&row.debt>0&&row.trip.payDue>=today&&row.trip.payDue<=week)).filter(row=>`${row.trip.number} ${row.trip.customer} ${tripRouteLabel(row.trip)}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
      return (a.trip.payDue || '9999').localeCompare(b.trip.payDue || '9999')
    })

  const selected=tripRows.find(r=>r.trip.id===selectedId)??tripRows[0]
  const journal = [...state.payments].sort((a, b) => b.date.localeCompare(a.date))
  const debtTotal = sumAmounts(
    state.trips.map((trip) => ({
      amount: debtOf(
        trip,
        sumAmounts(state.payments.filter((payment) => payment.tripId === trip.id)),
      ),
    })),
  )

  return (
    <div className="stack">
      <section className="kpi-grid kpi-grid-compact">
        <article className="kpi kpi-accent">
          <span>К получению</span>
          <strong className="num">{money(debtTotal)}</strong>
          <em>По всем незакрытым рейсам</em>
        </article>
        <article className="kpi">
          <span>Просрочено</span><strong className="num neg">{money(sumAmounts(overdueRows.map(r=>({amount:r.debt}))))}</strong><em>{overdueRows.length} рейсов</em>
        </article>
        <article className="kpi"><span>Ближайшие 7 дней</span><strong className="num">{money(sumAmounts(dueWeek.map(r=>({amount:r.debt}))))}</strong><em>Ожидаемые платежи</em></article>
        <article className="kpi"><span>Получено за всё время</span><strong className="num pos">{money(sumAmounts(state.payments))}</strong><em>{state.payments.length} поступлений</em></article>
      </section>
      <div className="toolbar">
        <div className="chips">
          <button type="button" className="chip" aria-pressed={view==='debts'&&onlyDebt&&dueFilter==='all'} onClick={() => {setOnlyDebt(true);setDueFilter('all');setView('debts')}}>
            Только долги
          </button>
          <button type="button" className="chip" aria-pressed={view==='debts'&&!onlyDebt&&dueFilter==='all'} onClick={() => {setOnlyDebt(false);setDueFilter('all');setView('debts')}}>
            Все рейсы
          </button>
          <button type="button" className="chip" aria-pressed={view==='debts'&&dueFilter==='overdue'} onClick={()=>{setDueFilter('overdue');setView('debts')}}>Просрочка · {overdueRows.length}</button>
          <button type="button" className="chip" aria-pressed={view==='debts'&&dueFilter==='week'} onClick={()=>{setDueFilter('week');setView('debts')}}>7 дней · {dueWeek.length}</button>
          <button type="button" className="chip" aria-pressed={view==='journal'} onClick={()=>setView('journal')}>Журнал оплат</button>
        </div>
        {allowed ? (
          <button type="button" className="btn primary" onClick={() => setEditor({})}>
            Принять оплату
          </button>
        ) : null}
      </div>
      {allowed ? null : <p className="hint">Просмотр. Принимать оплату может тот, у кого есть это право.</p>}

      {view==='debts'?<div className="two-col-board"><section className="card">
        <div className="section-head"><h2>Оплата за рейсы</h2><input className="search" aria-label="Поиск оплаты" placeholder="Рейс или заказчик" value={query} onChange={e=>setQuery(e.target.value)}/>
        </div>
        {tripRows.length === 0 ? (
          <Empty title={onlyDebt ? 'Неоплаченных рейсов нет' : 'Рейсов нет'} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Рейс</th>
                  <th>Заказчик</th>
                  <th>Срок</th>
                  <th className="num">Ставка</th>
                  <th className="num">Оплачено</th>
                  <th className="num">Долг</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tripRows.map((row) => (
                  <tr key={row.trip.id} className="selectable-row" aria-selected={selected?.trip.id===row.trip.id} onClick={()=>setSelectedId(row.trip.id)}>
                    <td>
                      <button type="button" className="linkish" onClick={() => onOpenTrip(row.trip.id)}>
                        {row.trip.number}
                      </button>
                      <small className="muted">
                        {tripRouteLabel(row.trip)}
                      </small>
                    </td>
                    <td>{row.trip.customer}</td>
                    <td>
                      {row.trip.payDue ? dateRu(row.trip.payDue) : '—'}
                      {row.overdue ? <Badge tone="bad">Просрочено</Badge> : null}
                    </td>
                    <td className="num">{money(row.trip.rate)}</td>
                    <td className="num">{money(row.paid)}</td>
                    <td className="num">{money(row.debt)}</td>
                    <td className="row-actions">
                      {allowed && row.trip.status !== 'cancelled' ? (
                        <button type="button" className="text-btn" onClick={() => setEditor({ tripId: row.trip.id })}>
                          Принять
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section><aside className="card detail-pane"><div className="section-head"><h2>Платёж по рейсу</h2></div>{selected?<><h2>{selected.trip.number}</h2><p>{selected.trip.customer}</p><p className="muted">{tripRouteLabel(selected.trip)}</p>{selected.overdue?<Badge tone="bad">Просрочено</Badge>:null}<ul className="trip-sums"><li><span>Ставка</span><strong className="num">{money(selected.trip.rate)}</strong></li><li><span>Получено</span><strong className="num pos">{money(selected.paid)}</strong></li><li><span>К оплате</span><strong className="num">{money(selected.debt)}</strong></li></ul><div className="trip-pay-track"><span style={{width:`${selected.trip.rate>0?Math.min(100,selected.paid/selected.trip.rate*100):0}%`}}/></div><p className="muted">Срок: {selected.trip.payDue?dateRu(selected.trip.payDue):'не задан'}</p>{allowed&&selected.trip.status!=='cancelled'?<button className="btn primary" type="button" onClick={()=>setEditor({tripId:selected.trip.id})}>+ Принять оплату</button>:null}<button type="button" className="btn ghost" onClick={()=>onOpenTrip(selected.trip.id)}>Открыть рейс</button></>:<Empty title="Выберите рейс"/>}</aside></div>:null}

      {view==='journal'?<section className="card">
        <div className="section-head">
          <h2>Журнал оплат</h2>
        </div>
        {journal.length === 0 ? (
          <Empty title="Оплат ещё не было" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Рейс</th>
                  <th>Плательщик</th>
                  <th>Способ</th>
                  <th className="num">Сумма</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {journal.map((payment) => {
                  const trip = state.trips.find((item) => item.id === payment.tripId)
                  return (
                    <tr key={payment.id}>
                      <td>{dateRu(payment.date)}</td>
                      <td>
                        {trip ? (
                          <button type="button" className="linkish" onClick={() => onOpenTrip(trip.id)}>
                            {trip.number}
                          </button>
                        ) : (
                          '—'
                        )}
                        {payment.comment ? <small className="muted">{payment.comment}</small> : null}
                      </td>
                      <td>{payment.counterparty}</td>
                      <td>{payMethodLabel[payment.method]}</td>
                      <td className="num">{money(payment.amount)}</td>
                      <td className="row-actions">
                        {allowed ? (
                          <>
                            <button type="button" className="text-btn" onClick={() => setEditor({ payment })}>
                              Изменить
                            </button>
                            <button
                              type="button"
                              className="text-btn danger-text"
                              onClick={() =>
                                setConfirm({
                                  text: `Удалить оплату ${money(payment.amount)}?`,
                                  run: () => void deletePayment(payment.id),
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
      </section>:null}

      {editor ? (
        <Drawer title={editor.payment ? 'Изменить оплату' : 'Оплата за рейс'} onClose={() => setEditor(null)}>
          <PaymentForm
            initial={editor.payment}
            fixedTripId={editor.payment ? undefined : editor.tripId}
            onCancel={() => setEditor(null)}
            onSubmit={async (payment) => {
              if (await savePayment(payment)) setEditor(null)
            }}
          />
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
