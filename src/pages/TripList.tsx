import { useMemo, useState } from 'react'
import { debtOf, isOverdue, payMark, sumAmounts } from '../calc'
import {
  currentPeriod, dateRu, periodTitle,
  money,
  todayIso,
  tripStatusLabel,
  tripStatuses,
  tripTone,
} from '../format'
import { CopyTripDrawer, TripForm } from '../forms'
import { useAuth } from '../auth'
import { federalLabel, legKey } from '../roads'
import { tripRoadPairs, tripRouteLabel, tripRouteSearchText } from '../tripRoute.ts'
import { tripRouteDetail, tripRouteDistance } from '../tripRouteRoad.ts'
import { useData } from '../store'
import { useRoadRoutes } from '../useRoutes'
import type { Trip, TripStatus } from '../types'
import { Badge, Drawer, Empty } from '../ui'

export function TripList({ onOpen }: { onOpen: (id: string) => void }) {
  const { state, saveTrip } = useData()
  const { can } = useAuth()
  const allowed = can('trips')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<TripStatus | 'all'>('all')
  const [view, setView] = useState<'all' | 'active' | 'debt' | 'overdue' | 'closed'>('all')
  const [period, setPeriod] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [columns, setColumns] = useState(false)
  const [creating, setCreating] = useState(false)
  const [copySource, setCopySource] = useState<Trip | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const today = todayIso()

  function beginCopy(trip: Trip) {
    setCreating(false)
    setCopySource(trip)
  }
  const routePairs = useMemo(() => state.trips.flatMap((trip) => tripRoadPairs(trip)), [state.trips])
  const { routes, ready } = useRoadRoutes(routePairs)

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return [...state.trips]
      .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number))
      .map((trip) => {
        const vehicle = state.vehicles.find((item) => item.id === trip.vehicleId)
        const driver = state.drivers.find((item) => item.id === trip.driverId)
        const payments = state.payments.filter((payment) => payment.tripId === trip.id)
        const paid = sumAmounts(payments)
        const debt = debtOf(trip, paid)
        const paidOn = payments.reduce((latest, payment) => (payment.date > latest ? payment.date : latest), '')
        return {
          trip,
          vehicle,
          driver,
          paid,
          debt,
          paidOn,
          overdue: isOverdue(trip, debt, today),
        }
      })
      .filter((row) => period === 'all' || row.trip.date.startsWith(period))
      .filter((row) => vehicleFilter === 'all' || row.trip.vehicleId === vehicleFilter)
      .filter((row) => view === 'all' || (view === 'active' && ['planned', 'loading', 'in_transit'].includes(row.trip.status)) || (view === 'debt' && row.debt > 0) || (view === 'overdue' && row.overdue) || (view === 'closed' && row.trip.status === 'closed'))
      .filter((row) => (status === 'all' ? true : row.trip.status === status))
      .filter((row) => {
        if (!needle) return true
        const haystack = [
          row.trip.number,
          tripRouteSearchText(row.trip),
          row.trip.customer,
          row.trip.cargo,
          row.driver?.name ?? '',
          row.vehicle?.plate ?? '',
          row.vehicle?.model ?? '',
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(needle)
      })
  }, [query, state, status, today, view, period, vehicleFilter])

  const allRows = state.trips.map(trip => {
    const debt = debtOf(trip, sumAmounts(state.payments.filter(p => p.tripId === trip.id)))
    return { trip, debt, overdue: isOverdue(trip, debt, today) }
  })
  const activeCount = allRows.filter(r => ['planned', 'loading', 'in_transit'].includes(r.trip.status)).length
  const totalDebt = sumAmounts(allRows.map(r => ({amount:r.debt})))
  const overdueRows = allRows.filter(r => r.overdue)
  const periods = [...new Set([currentPeriod(), ...state.trips.map(t => t.date.slice(0,7))])].sort().reverse()
  const filters = [ ['all', 'Все', allRows.length], ['active', 'В работе', activeCount], ['debt', 'К оплате', allRows.filter(r => r.debt > 0).length], ['overdue', 'Просрочены', overdueRows.length], ['closed', 'Закрытые', allRows.filter(r => r.trip.status === 'closed').length] ] as const
  const selected =
    selectedId === '' ? null : (rows.find((row) => row.trip.id === selectedId) ?? rows[0] ?? null)

  return (
    <div className="stack">
      <section className="kpi-grid" aria-label="Рейсы и оплаты">
        <article className="kpi"><span>Всего рейсов</span><strong className="num">{allRows.length}</strong><em>За всё время</em></article>
        <article className="kpi"><span>В работе</span><strong className="num">{activeCount}</strong><em>План, погрузка и путь</em></article>
        <article className="kpi"><span>К получению</span><strong className="num">{money(totalDebt)}</strong><em>{allRows.filter(r=>r.debt>0).length} неоплаченных рейсов</em></article>
        <article className="kpi"><span>Просрочено</span><strong className="num neg">{money(sumAmounts(overdueRows.map(r=>({amount:r.debt}))))}</strong><em>{overdueRows.length} рейсов требуют внимания</em></article>
      </section>
      <div className="chips" aria-label="Быстрые фильтры">{filters.map(([id,label,count]) => <button key={id} type="button" className="chip" aria-pressed={view===id} onClick={()=>{setView(id);setStatus('all')}}>{label} · {count}</button>)}</div>
      <div className="toolbar">
        <input
          className="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Номер, город, заказчик, машина"
          aria-label="Поиск рейсов"
        />
        <select
          className="toolbar-select"
          aria-label="Состояние рейса"
          value={status}
          onChange={(event) => setStatus(event.target.value as TripStatus | 'all')}
        >
          <option value="all">Все рейсы</option>
          {tripStatuses.map((item) => (
            <option key={item} value={item}>
              {tripStatusLabel[item]}
            </option>
          ))}
        </select>
        <select aria-label="Месяц" value={period} onChange={e=>setPeriod(e.target.value)}><option value="all">Все даты</option>{periods.map(p=><option key={p} value={p}>{periodTitle(p)}</option>)}</select>
        <select aria-label="Машина" value={vehicleFilter} onChange={e=>setVehicleFilter(e.target.value)}><option value="all">Все машины</option>{state.vehicles.map(v=><option key={v.id} value={v.id}>{v.plate}</option>)}</select>
        <button type="button" className="btn ghost" aria-pressed={columns} onClick={()=>setColumns(v=>!v)}>{columns ? 'Компактно' : 'Все столбцы'}</button>
        {allowed && selected ? (
          <button type="button" className="btn ghost" onClick={() => beginCopy(selected.trip)}>
            Копировать
          </button>
        ) : null}
        {allowed ? (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setCopySource(null)
              setCreating(true)
            }}
          >
            Новый рейс
          </button>
        ) : null}
      </div>
      {allowed ? null : <p className="hint">Просмотр. Менять рейсы может тот, у кого есть это право.</p>}
      <p className="muted">
        Показано {rows.length} из {state.trips.length}
      </p>
      {rows.length === 0 ? (
        <Empty title="Рейсов не найдено" text="Измените фильтр или создайте новый рейс." />
      ) : (
        <div className="trip-board">
          <section className="card">
            <div className="section-head"><h2>Журнал рейсов</h2><span className="muted">{rows.length} записей</span></div>
            <div className="table-wrap">
              <table className="trip-sheet">
                <thead>
                  <tr>
                    <th>Рейс / дата</th><th>Маршрут / заказчик</th><th>Машина / водитель</th>
                    <th>Статус</th><th className="num">Ставка</th><th className="num">К оплате</th>
                    {columns ? <><th className="num">Км</th><th className="num">Получено</th><th className="num">% оплаты</th><th>Дата оплаты</th><th>Срок</th></> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const active = selected?.trip.id === row.trip.id
                    return (
                      <tr
                        key={row.trip.id}
                        className={row.trip.status === 'cancelled' ? 'is-cancelled' : undefined}
                        aria-selected={active}
                        onClick={() => setSelectedId(row.trip.id)}
                        onDoubleClick={() => onOpen(row.trip.id)}
                      >
                        <td><button type="button" className="linkish trip-no" onClick={event=>{event.stopPropagation();onOpen(row.trip.id)}}>{row.trip.number}</button><small className="muted">{dateRu(row.trip.date)}</small></td>
                        <td title={tripRouteLabel(row.trip)}><span className="cell-primary">{tripRouteLabel(row.trip)}</span><small className="muted">{row.trip.customer}</small></td>
                        <td><span className="cell-primary">{row.vehicle?.plate || '—'}</span><small className="muted">{row.driver?.name || '—'}</small></td>
                        <td><Badge tone={tripTone(row.trip.status)}>{tripStatusLabel[row.trip.status]}</Badge></td>
                        <td className="num">{money(row.trip.rate)}</td>
                        <td className={row.overdue ? 'num is-overdue' : 'num'}><PayDot status={row.trip.status} rate={row.trip.rate} paid={row.paid} /> {money(row.debt)}{row.overdue ? <small>Просрочено</small> : null}</td>
                        {columns ? <><td className="num">{tripRouteDistance(routes,ready,row.trip)}</td><td className="num">{money(row.paid)}</td><td className="num">{payPercent(row.trip.rate,row.paid)}</td><td>{row.paidOn ? dateRu(row.paidOn) : '—'}</td><td>{row.trip.payDue ? dateRu(row.trip.payDue) : '—'}</td></> : null}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <aside className="card trip-side" aria-label="Карточка рейса">
            {selected ? (
              <>
                <TripCard
                  number={selected.trip.number}
                  customer={selected.trip.customer}
                  route={tripRouteLabel(selected.trip)}
                  distance={tripRouteDetail(routes, ready, selected.trip)}
                  federal={federalLabel(routes[legKey(selected.trip.from, selected.trip.to)]?.federalKm)}
                  cargo={selected.trip.cargo}
                  vehicle={
                    selected.vehicle ? `${selected.vehicle.model} · ${selected.vehicle.plate}` : 'Машина не указана'
                  }
                  driver={selected.driver?.name ?? 'Водитель не указан'}
                  phone={selected.driver?.phone || 'Телефон не указан'}
                  rate={selected.trip.rate}
                  paid={selected.paid}
                  debt={selected.debt}
                  status={selected.trip.status}
                  onOpen={() => onOpen(selected.trip.id)}
                  onCopy={allowed ? () => beginCopy(selected.trip) : undefined}
                />
              </>
            ) : (
              <p className="muted">Выберите рейс в списке.</p>
            )}
          </aside>
        </div>
      )}
      {creating ? (
        <Drawer title="Новый рейс" onClose={() => setCreating(false)}>
          <TripForm
            onCancel={() => setCreating(false)}
            onSubmit={async (trip) => {
              if (await saveTrip(trip)) {
                setSelectedId(trip.id)
                setCreating(false)
              }
            }}
          />
        </Drawer>
      ) : null}
      {copySource ? (
        <CopyTripDrawer
          source={copySource}
          onClose={() => setCopySource(null)}
          onSaved={(trip) => {
            setSelectedId(trip.id)
            setCopySource(null)
          }}
        />
      ) : null}
    </div>
  )
}

function TripCard({
  number,
  customer,
  route,
  distance,
  federal,
  cargo,
  vehicle,
  driver,
  phone,
  rate,
  paid,
  debt,
  status,
  onOpen,
  onCopy,
}: {
  number: string
  customer: string
  route: string
  distance: string
  federal: string
  cargo: string
  vehicle: string
  driver: string
  phone: string
  rate: number
  paid: number
  debt: number
  status: TripStatus
  onOpen: () => void
  onCopy?: () => void
}) {
  return (
    <>
      <div className="section-head">
        <h2>{number}</h2>
        <Badge tone={tripTone(status)}>{tripStatusLabel[status]}</Badge>
      </div>
      <dl className="trip-facts">
        <div>
          <dt>Заказчик</dt>
          <dd>{customer}</dd>
        </div>
        <div>
          <dt>Маршрут</dt>
          <dd>{route}</dd>
        </div>
        <div>
          <dt>Расстояние</dt>
          <dd>
            {distance}
            {federal ? <small className="muted">{federal}</small> : null}
          </dd>
        </div>
        {/* Подробную карту всех плеч открываем в карточке рейса. */}
        <div>
          <dt>Груз</dt>
          <dd>{cargo}</dd>
        </div>
        <div>
          <dt>Машина</dt>
          <dd>{vehicle}</dd>
        </div>
        <div>
          <dt>Водитель</dt>
          <dd>{driver}</dd>
        </div>
        <div>
          <dt>Телефон</dt>
          <dd>{phone}</dd>
        </div>
      </dl>
      <ul className="trip-sums">
        <li>
          <span>Сумма</span>
          <strong className="num">{money(rate)}</strong>
        </li>
        <li>
          <span>Оплачено</span>
          <strong className="num">{money(paid)}</strong>
        </li>
        <li>
          <span>К оплате</span>
          <strong className="num">{money(debt)}</strong>
        </li>
      </ul>
      <div className="trip-pay-track" aria-label="Доля оплаченной ставки"><span style={{width: `${rate>0 ? Math.min(100, Math.max(0, paid/rate*100)):0}%`}}/></div>
      <div className="trip-actions">
        <button type="button" className="btn small primary" onClick={onOpen}>
          Открыть рейс
        </button>
        {onCopy ? (
          <button type="button" className="btn small" onClick={onCopy}>
            Копировать
          </button>
        ) : null}
      </div>
    </>
  )
}

const payDotLabel = {
  paid: 'Оплачен',
  partial: 'Оплачен частично',
  unpaid: 'Не оплачен',
  cancelled: 'Отменён',
} as const

function PayDot({ status, rate, paid }: { status: TripStatus; rate: number; paid: number }) {
  const mark = payMark(status, rate, paid)
  const label = payDotLabel[mark]
  return <span className={`pay-dot pay-dot-${mark}`} title={label} aria-label={label} />
}

function payPercent(rate: number, paid: number) {
  if (rate <= 0) return '—'
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format((paid / rate) * 100)
}
