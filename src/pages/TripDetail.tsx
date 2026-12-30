import { useMemo, useState } from 'react'
import { debtOf, isOverdue, sumAmounts } from '../calc'
import {
  dateRu,
  money,
  payMethodLabel,
  todayIso,
  tons,
  tripStatusLabel,
  tripStatuses,
  tripTone,
} from '../format'
import { CopyTripDrawer, PaymentForm, TripForm } from '../forms'
import { RoadMap } from '../RoadMap'
import { useAuth } from '../auth'
import { routePlan, planDistance } from '../routePlan'
import { formatOdometer, tripOdometerKm, tripRoadPairs, tripRouteKindLabel, tripRouteLabel } from '../tripRoute.ts'
import { tripRouteDetail } from '../tripRouteRoad.ts'
import { useData } from '../store'
import { useRoadRoutes } from '../useRoutes'
import type { Payment, Trip, TripStatus } from '../types'
import { Badge, ConfirmDialog, Drawer, Empty } from '../ui'

export function TripDetail({ id, onBack, onOpen }: { id: string; onBack: () => void; onOpen: (id: string) => void }) {
  const { state, saveTrip, deleteTrip, savePayment, deletePayment } = useData()
  const { can } = useAuth()
  const editTrip = can('trips')
  const editPayment = can('payments')
  const trip = state.trips.find((item) => item.id === id)
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [copying, setCopying] = useState(false)
  const [paymentEditor, setPaymentEditor] = useState<Payment | 'new' | null>(null)
  const [confirm, setConfirm] = useState<{ text: string; confirmLabel: string; run: () => void } | null>(null)
  const routePairs = useMemo(() => (trip ? tripRoadPairs(trip) : []), [trip])
  const { routes, ready } = useRoadRoutes(routePairs)

  if (!trip) {
    return (
      <Empty title="Рейс не найден" text="Возможно, его уже удалили." />
    )
  }

  const vehicle = state.vehicles.find((item) => item.id === trip.vehicleId)
  const driver = state.drivers.find((item) => item.id === trip.driverId)
  const payments = state.payments
    .filter((payment) => payment.tripId === trip.id)
    .sort((a, b) => b.date.localeCompare(a.date))
  const paid = sumAmounts(payments)
  const debt = debtOf(trip, paid)
  const overdue = isOverdue(trip, debt, todayIso())
  const legs = routePlan(trip, routes)
  const loaded = legs.filter(leg => leg.loaded)
  const empty = legs.filter(leg => !leg.loaded)
  const showKm = (value: number | null) => value == null ? (ready ? '—' : '…') : `${value.toLocaleString('ru-RU')} км`
  const hasMap = legs.some(leg => leg.road?.geometry?.coordinates.length)
  const missing = legs.filter(leg => leg.road?.km !== 0 && !leg.road?.geometry?.coordinates.length).length
  const odometerRun = trip.routeKind === 'round2' && trip.odometerUnload2 == null ? null : tripOdometerKm(trip)

  function changeStatus(status: TripStatus) {
    void saveTrip({ ...trip!, status })
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <button type="button" className="btn ghost" onClick={onBack}>
          К рейсам
        </button>
        {editTrip ? (
          <button type="button" className="btn ghost" onClick={() => setEditing(true)}>
            Редактировать
          </button>
        ) : null}
        {editTrip ? (
          <button type="button" className="btn ghost" onClick={() => setCopying(true)}>
            Копировать
          </button>
        ) : null}
        {editTrip ? (
          <button
          type="button"
          className="btn danger"
          onClick={() =>
            setConfirm({
              text: `Удалить рейс ${trip.number}? Вместе с ним исчезнут оплаты (${payments.length}). Расходы машины останутся.`,
              confirmLabel: 'Удалить',
              run: () => {
                void deleteTrip(trip.id).then((ok) => {
                  if (ok) onBack()
                })
              },
            })
          }
        >
          Удалить
        </button>
        ) : null}
      </div>

      <section className="kpi-grid" aria-label="Пробег рейса">
        <article className="kpi"><span>Расчётный пробег</span><strong className="num">{showKm(planDistance(legs))}</strong><em>Все участки маршрута</em></article>
        <article className="kpi"><span>С грузом</span><strong className="num">{showKm(planDistance(loaded))}</strong><em>Погрузка → выгрузка</em></article>
        <article className="kpi"><span>Порожний пробег</span><strong className="num">{showKm(planDistance(empty))}</strong><em>Выезд, переходы и возврат</em></article>
        <article className="kpi"><span>По одометру</span><strong className="num">{showKm(odometerRun)}</strong><em>{odometerRun == null ? 'Заполнить после выгрузки' : 'От первой погрузки до последней выгрузки'}</em></article>
      </section>
      <div className="route-detail-board">
        <div className="route-detail-main">
          <section className="card">
            <div className="section-head"><h2>Маршрут рейса</h2><Badge tone={tripTone(trip.status)}>{tripStatusLabel[trip.status]}</Badge></div>
            <div className="route route-hero route-hero-long">{tripRouteLabel(trip)}</div>
            <p className="muted">{tripRouteKindLabel(trip.routeKind ?? 'direct')} · {tripRouteDetail(routes,ready,trip)}</p>
            <div className="route-map-head"><span className="chip" aria-pressed="true">План маршрута</span><span className="chip" aria-disabled="true">GPS: нет данных</span>{hasMap ? <button type="button" className="btn ghost" onClick={()=>setExpanded(v=>!v)}>{expanded?'Свернуть карту':'Развернуть карту'}</button> : null}</div>
            {hasMap ? <RoadMap legs={legs} expanded={expanded}/> : <div className="route-missing">{ready ? 'Карта пока недоступна: нет данных маршрута по дорогам.' : 'Считаем маршрут по дорогам…'}</div>}
            <div className="route-legend"><span><i className="legend-line"/>С грузом</span><span><i className="legend-line empty-leg"/>Порожнее плечо</span><span className="road-note">{missing>0 && ready ? `Нет геометрии: ${missing} из ${legs.length} плеч. ` : ''}Плановый маршрут, не GPS-позиция.</span></div>
            <p className="road-note">Километраж по автодорогам OpenStreetMap; расчёт не учитывает все специальные ограничения для грузовиков.</p>
          </section>
          <section className="card"><div className="section-head"><h2>Плечи рейса</h2><span className="muted">Плановое расстояние</span></div>
            <ol className="route-leg-list">{legs.map(leg=><li key={leg.index} className={leg.loaded?'loaded':undefined}><span className="leg-index">{String(leg.index+1).padStart(2,'0')}</span><div className="leg-info"><strong>{leg.from} → {leg.to}</strong><small>{leg.loaded?'С грузом':'Порожний участок'}</small></div><span className="leg-distance">{showKm(leg.road?.km??null)}</span></li>)}</ol>
            <p className="road-note">Одометр: погрузка {formatOdometer(trip.odometerLoad1)}, выгрузка {formatOdometer(trip.odometerUnload1)}{(trip.routeKind??'direct')==='round2'?` · погрузка 2 ${formatOdometer(trip.odometerLoad2)}, выгрузка 2 ${formatOdometer(trip.odometerUnload2)}`:''}</p>
          </section>
        </div>
        <aside className="card route-detail-side route-side-summary" aria-label="Карточка рейса">
          <div className="section-head"><h2>Карточка рейса</h2></div>
          <h2>{trip.customer}</h2><p className="muted">{dateRu(trip.date)}</p>
          <dl className="trip-facts"><div><dt>Груз</dt><dd>{trip.cargo}{trip.weightTons ? ` · ${tons(trip.weightTons)}` : ''}</dd></div><div><dt>Машина / водитель</dt><dd>{vehicle ? `${vehicle.model} · ${vehicle.plate}` : 'Машина не найдена'}</dd><dd>{driver ? `${driver.name}${driver.phone ? ` · ${driver.phone}` : ''}` : 'Водитель не найден'}</dd></div></dl>
          <label className="status-line"><span>Статус рейса</span><select value={trip.status} disabled={!editTrip} onChange={event=>changeStatus(event.target.value as TripStatus)}>{tripStatuses.map(item=><option key={item} value={item}>{tripStatusLabel[item]}</option>)}</select></label>
          {trip.note ? <p className="note">{trip.note}</p> : null}
          {trip.status === 'cancelled' ? <p className="banner">Рейс отменён. Долг не начисляется.</p> : null}
          {overdue ? <p className="banner banner-bad">Просрочено с {dateRu(trip.payDue)}.</p> : null}
          <h3>Оплата</h3><ul className="trip-sums"><li><span>Ставка</span><strong className="num">{money(trip.rate)}</strong></li><li><span>Получено</span><strong className="num pos">{money(paid)}</strong></li><li><span>К оплате</span><strong className="num">{money(debt)}</strong></li></ul>
          <div className="trip-pay-track" aria-label="Доля оплаченной ставки"><span style={{width:`${trip.rate>0?Math.min(100,Math.max(0,paid/trip.rate*100)):0}%`}}/></div>
          <p className="muted">Срок оплаты: {trip.payDue ? dateRu(trip.payDue) : 'не задан'}</p>
          {editPayment && trip.status!=='cancelled' ? <button type="button" className="btn primary" onClick={()=>setPaymentEditor('new')}>+ Принять оплату</button>:null}
          {editTrip ? <button type="button" className="btn ghost" onClick={()=>setEditing(true)}>Редактировать рейс</button>:null}
          {editTrip ? <button type="button" className="btn ghost" onClick={()=>setCopying(true)}>Копировать рейс</button>:null}
        </aside>
      </div>
      <p className="muted">Топливо, Платон и платные дороги записываются отдельно, без машины. Суточные можно провести по машине или в общие расходы.</p>

      <section className="card">
          <div className="section-head">
            <h2>Оплаты</h2>
            {editPayment ? (
              <button type="button" className="btn small primary" onClick={() => setPaymentEditor('new')}>
                Принять оплату
              </button>
            ) : null}
          </div>
          {payments.length === 0 ? (
            <Empty title="Оплат пока нет" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Откуда</th>
                    <th className="num">Сумма</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{dateRu(payment.date)}</td>
                      <td>
                        {payment.counterparty}
                        <small className="muted">
                          {payMethodLabel[payment.method]}
                          {payment.comment ? ` · ${payment.comment}` : ''}
                        </small>
                      </td>
                      <td className="num">{money(payment.amount)}</td>
                      <td className="row-actions">
                        {editPayment ? (
                          <>
                            <button type="button" className="text-btn" onClick={() => setPaymentEditor(payment)}>
                              Изменить
                            </button>
                            <button
                              type="button"
                              className="text-btn danger-text"
                              onClick={() =>
                                setConfirm({
                                  text: `Удалить оплату ${money(payment.amount)}?`,
                                  confirmLabel: 'Удалить',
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>

      {copying ? (
        <CopyTripDrawer
          source={trip}
          onClose={() => setCopying(false)}
          onSaved={(next) => {
            setCopying(false)
            onOpen(next.id)
          }}
        />
      ) : null}

      {editing ? (
        <Drawer title={`Рейс ${trip.number}`} onClose={() => setEditing(false)}>
          <TripForm
            initial={trip}
            onCancel={() => setEditing(false)}
            onSubmit={async (next: Trip) => {
              if (await saveTrip(next)) setEditing(false)
            }}
            onDelete={() =>
              setConfirm({
                text: `Удалить рейс ${trip.number}? Вместе с ним исчезнут оплаты. Расходы машины останутся.`,
                confirmLabel: 'Удалить',
                run: () => {
                  void deleteTrip(trip.id).then((ok) => {
                    if (ok) onBack()
                  })
                },
              })
            }
          />
        </Drawer>
      ) : null}

      {paymentEditor ? (
        <Drawer title={paymentEditor === 'new' ? 'Оплата за рейс' : 'Изменить оплату'} onClose={() => setPaymentEditor(null)}>
          <PaymentForm
            fixedTripId={trip.id}
            initial={paymentEditor === 'new' ? undefined : paymentEditor}
            onCancel={() => setPaymentEditor(null)}
            onSubmit={async (payment) => {
              if (await savePayment(payment)) setPaymentEditor(null)
            }}
            onDelete={
              paymentEditor === 'new'
                ? undefined
                : () => {
                    const current = paymentEditor
                    setConfirm({
                      text: `Удалить оплату ${money(current.amount)}?`,
                      confirmLabel: 'Удалить',
                      run: () => {
                        void deletePayment(current.id).then((ok) => {
                          if (ok) setPaymentEditor(null)
                        })
                      },
                    })
                  }
            }
          />
        </Drawer>
      ) : null}

      {confirm ? (
        <ConfirmDialog
          text={confirm.text}
          confirmLabel={confirm.confirmLabel}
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
