import { allExpenseCategories, expenseLabel } from '../expenseCatalog'
import { useMemo, useState } from 'react'
import { debtOf, inPeriod, isOverdue, repairCost, sumAmounts, sumExpenses, VAT_PERCENT } from '../calc'
import {
  currentPeriod,
  dateRu,
  money,
  periodTitle,
  repairKinds,
  repairKindLabel,
  todayIso,
  tripStatusLabel,
  tripTone,
  tripsAwaitingPayment,
} from '../format'
import { useData } from '../store'
import { vehicleDuty } from '../fleetStatus'
import { tripRouteLabel } from '../tripRoute.ts'
import { Badge, Empty } from '../ui'

export function Dashboard({ onOpenTrip }: { onOpenTrip: (id: string) => void }) {
  const { state } = useData()
  const [period, setPeriod] = useState(currentPeriod())
  const today = todayIso()

  const periods = useMemo(() => {
    const keys = new Set<string>([currentPeriod()])
    for (const trip of state.trips) keys.add(trip.date.slice(0, 7))
    for (const expense of state.expenses) keys.add(expense.date.slice(0, 7))
    for (const job of state.repairs) keys.add(job.date.slice(0, 7))
    for (const payment of state.payments) keys.add(payment.date.slice(0, 7))
    return [...keys].sort().reverse()
  }, [state])

  const rows = state.trips.map((trip) => {
    const paid = sumAmounts(state.payments.filter((payment) => payment.tripId === trip.id))
    const debt = debtOf(trip, paid)
    return { trip, debt, overdue: isOverdue(trip, debt, today) }
  })

  const debtNow = sumAmounts(rows.map((row) => ({ amount: row.debt })))
  const debtTrips = rows.filter((row) => row.debt > 0).length
  const onRoad = state.trips.filter((trip) => trip.status === 'in_transit' || trip.status === 'loading').length
  const tripSpend = sumExpenses(state.expenses.filter((expense) => inPeriod(expense.date, period)))
  const workshop = sumAmounts(
    state.repairs.filter((job) => inPeriod(job.date, period)).map((job) => ({ amount: repairCost(job) })),
  )
  const received = sumAmounts(state.payments.filter((payment) => inPeriod(payment.date, period)))
  const result = received - tripSpend - workshop
  const overdueRows = rows.filter(r => r.overdue).sort((a,b)=>a.trip.payDue.localeCompare(b.trip.payDue))
  const overdueTotal = sumAmounts(overdueRows.map(r=>({amount:r.debt})))
  const fleet = state.vehicles.map(vehicle=>vehicleDuty(vehicle.status,state.trips,vehicle.id))
  const fleetGroups = [{id:'on_trip',label:'В рейсе',color:'var(--info)'},{id:'loading',label:'На погрузке',color:'var(--warn)'},{id:'available',label:'Свободны',color:'var(--good)'},{id:'repair',label:'В ремонте',color:'var(--bad)'},{id:'downtime',label:'Простой',color:'var(--muted)'}] as const
  const activityChart=useMemo(()=>{
    const dates=[...state.payments.map(p=>p.date),...state.expenses.map(e=>e.date),...state.repairs.map(j=>j.date)]
    const monthKeys=[...new Set(dates.map(d=>d.slice(0,7)))].sort().slice(-12)
    const weeks=[{label:'1–7',min:1,max:7},{label:'8–14',min:8,max:14},{label:'15–21',min:15,max:21},{label:'22–31',min:22,max:31}]
    const make=(label:string,match:(d:string)=>boolean)=>({label,received:sumAmounts(state.payments.filter(p=>match(p.date))),spent:sumExpenses(state.expenses.filter(e=>match(e.date)))+sumAmounts(state.repairs.filter(j=>match(j.date)).map(j=>({amount:repairCost(j)})))})
    return period==='all'?monthKeys.map(m=>make(m,d=>d.startsWith(m))):weeks.map(w=>make(w.label,d=>d.startsWith(period)&&Number(d.slice(8,10))>=w.min&&Number(d.slice(8,10))<=w.max))
  },[state,period])
  const chartMax=Math.max(1,...activityChart.flatMap(row=>[row.received,row.spent]))

  const active = rows
    .filter((row) => row.trip.status === 'planned' || row.trip.status === 'loading' || row.trip.status === 'in_transit')
    .sort((a, b) => a.trip.date.localeCompare(b.trip.date))

  const byCustomer = new Map<string, number>()
  for (const row of rows) {
    if (row.debt <= 0) continue
    byCustomer.set(row.trip.customer, (byCustomer.get(row.trip.customer) ?? 0) + row.debt)
  }
  const customers = [...byCustomer.entries()].sort((a, b) => b[1] - a[1])

  const byCategory = allExpenseCategories(state.customExpenseCategories)
    .map((category) => ({
      category,
      amount: sumExpenses(
        state.expenses.filter((expense) => expense.category === category && inPeriod(expense.date, period)),
      ),
    }))
    .filter((row) => row.amount > 0)
  const categoryMax = Math.max(1, ...byCategory.map((row) => row.amount))

  const byRepair = repairKinds
    .map((kind) => ({
      kind,
      amount: sumAmounts(
        state.repairs
          .filter((job) => job.kind === kind && inPeriod(job.date, period))
          .map((job) => ({ amount: repairCost(job) })),
      ),
    }))
    .filter((row) => row.amount > 0)

  const recentPayments = [...state.payments]
    .filter((payment) => inPeriod(payment.date, period))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted toolbar-note">
          Долг считается по всем незакрытым суммам. Остальные карточки — {period === 'all' ? 'за всё время' : `за ${periodTitle(period).toLowerCase()}`}.
        </p>
        <select aria-label="Период" value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="all">Всё время</option>
          {periods.map((item) => (
            <option key={item} value={item}>
              {periodTitle(item)}
            </option>
          ))}
        </select>
      </div>

      <section className="kpi-grid">
        <article className="kpi"><span>Получено за период</span><strong className="num pos">{money(received)}</strong><em>Оплаты за рейсы</em></article>
        <article className="kpi"><span>Расходы за период</span><strong className="num">{money(tripSpend+workshop)}</strong><em>Расходы {money(tripSpend)} · ремзона {money(workshop)}</em></article>
        <article className="kpi"><span>Денежный результат</span><strong className={result<0?'num neg':'num pos'}>{money(result)}</strong><em>Поступления минус расходы</em></article>
        <article className="kpi"><span>Долг заказчиков сейчас</span><strong className="num">{money(debtNow)}</strong><em>{debtTrips===0?'Все рейсы оплачены':tripsAwaitingPayment(debtTrips)}{overdueTotal>0?` · просрочено ${money(overdueTotal)}`:''}</em></article>
      </section>
      <div className="dash-grid">
        <section className="card"><div className="section-head"><h2>Динамика денег</h2><span className="muted">{period==='all'?'Последние 12 месяцев с данными':'По неделям месяца'}</span></div><div className="chart-legend"><span><i className="chart-dot income"/>Поступления</span><span><i className="chart-dot spend"/>Расходы и ремзона</span></div>{activityChart.length?<div className="cash-chart" role="img" aria-label="Поступления и расходы по периодам">{activityChart.map(group=><div className="chart-group" key={group.label}><div className="chart-bars"><div className="chart-bar income" style={{height:`${group.received/chartMax*100}%`}} title={money(group.received)} aria-label={`Получено ${money(group.received)}`}/><div className="chart-bar spend" style={{height:`${group.spent/chartMax*100}%`}} title={money(group.spent)} aria-label={`Расходы ${money(group.spent)}`}/></div><small>{group.label}</small></div>)}</div>:<Empty title="Нет данных о поступлениях и расходах"/>}</section>
        <section className="card"><div className="section-head"><h2>Требуют внимания</h2><span className="muted">{overdueRows.length} просрочено</span></div>{overdueRows.length?overdueRows.slice(0,5).map(row=><button type="button" className="mini attention-row" key={row.trip.id} onClick={()=>onOpenTrip(row.trip.id)}><div className="card-top"><strong>{row.trip.number} · {row.trip.customer}</strong><strong className="num neg">{money(row.debt)}</strong></div><small className="muted">Срок {dateRu(row.trip.payDue)} · {tripRouteLabel(row.trip)}</small><Badge tone="bad">Просрочено</Badge></button>):<Empty title="Просроченных оплат нет"/>}<p className="muted">В пути или на погрузке: {onRoad}</p></section>
      </div>
      <div className="dash-grid"><section className="card"><div className="section-head"><h2>Загрузка парка</h2><span className="muted">{fleet.length} машин</span></div>{fleet.length?<><div className="fleet-meter">{fleetGroups.map(g=>{const n=fleet.filter(s=>s===g.id).length;return n?<span key={g.id} style={{width:`${n/fleet.length*100}%`,background:g.color}} title={`${g.label}: ${n}`}/>:null})}</div><div className="fleet-legend">{fleetGroups.map(g=><div key={g.id}><i style={{background:g.color}}/>{g.label}<strong>{fleet.filter(s=>s===g.id).length}</strong></div>)}</div></>:<Empty title="Автопарк пуст"/>}</section><section className="card"><div className="section-head"><h2>Кто должен</h2><span className="muted">{customers.length} заказчиков</span></div>{customers.length?customers.map(([customer,amount])=><div key={customer} className="bar-row"><span>{customer}</span><div className="bar-track"><div className="bar-fill" style={{width:`${amount/Math.max(1,customers[0][1])*100}%`}}/></div><strong className="num">{money(amount)}</strong></div>):<Empty title="Долгов нет"/>}</section></div>

      <div className="dash-grid">
        <section className="card">
          <div className="section-head">
            <h2>Активные рейсы</h2>
          </div>
          {active.length === 0 ? (
            <Empty title="Нет рейсов в работе" text="Запланированные, на погрузке и в пути появятся здесь." />
          ) : (
            active.map((row) => (
              <button key={row.trip.id} type="button" className="mini" onClick={() => onOpenTrip(row.trip.id)}>
                <div className="card-top">
                  <strong>{row.trip.number}</strong>
                  <Badge tone={tripTone(row.trip.status)}>{tripStatusLabel[row.trip.status]}</Badge>
                </div>
                <div>
                  {tripRouteLabel(row.trip)}
                </div>
                <div className="muted">
                  {dateRu(row.trip.date)} · {row.trip.customer} · долг {money(row.debt)}
                  {row.overdue ? ' · просрочено' : ''}
                </div>
              </button>
            ))
          )}
        </section>

        <div className="stack">
          <section className="card">
            <div className="section-head">
              <h2>Расходы</h2>
              <span className="muted">кроме топлива, с НДС {VAT_PERCENT}%</span>
            </div>
            {byCategory.length === 0 ? (
              <Empty title="За период расходов нет" />
            ) : (
              byCategory.map((row) => (
                <div key={row.category} className="bar-row">
                  <span>{expenseLabel(row.category,state.customExpenseCategories)}</span>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${(row.amount / categoryMax) * 100}%` }} />
                  </div>
                  <strong className="num">{money(row.amount)}</strong>
                </div>
              ))
            )}
          </section>
        </div>
      </div>

      <div className="dash-grid">
        <section className="card">
          <div className="section-head">
            <h2>Последние оплаты</h2>
          </div>
          {recentPayments.length === 0 ? (
            <Empty title="Оплат за период нет" />
          ) : (
            recentPayments.map((payment) => {
              const trip = state.trips.find((item) => item.id === payment.tripId)
              return (
                <button key={payment.id} type="button" className="mini" onClick={() => trip && onOpenTrip(trip.id)}>
                  <div className="card-top">
                    <strong>{trip?.number ?? 'Рейс удалён'}</strong>
                    <span className="num">{money(payment.amount)}</span>
                  </div>
                  <div className="muted">
                    {dateRu(payment.date)} · {payment.counterparty}
                  </div>
                </button>
              )
            })
          )}
        </section>
        <section className="card">
          <div className="section-head">
            <h2>Ремзона по видам</h2>
          </div>
          {byRepair.length === 0 ? (
            <Empty title="Заявок за период нет" />
          ) : (
            byRepair.map((row) => (
              <div key={row.kind} className="bar-row">
                <span>{repairKindLabel[row.kind]}</span>
                <strong className="num">{money(row.amount)}</strong>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  )
}
