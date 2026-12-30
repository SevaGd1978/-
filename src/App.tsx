import { useEffect, useState } from 'react'
import { debtOf, sumAmounts } from './calc'
import { longDate } from './format'
import { Dashboard } from './pages/Dashboard'
import { ExpensesPage } from './pages/Expenses'
import { FinesPage } from './pages/Fines'
import { FleetPage } from './pages/Fleet'
import { PaymentsPage } from './pages/Payments'
import { RepairPage } from './pages/Repair'
import { ReportsPage } from './pages/Reports'
import { TripDetail } from './pages/TripDetail'
import { LoginPage } from './pages/Login'
import { TripList } from './pages/TripList'
import { AccountsPage } from './pages/Accounts'
import { useAuth } from './auth'
import { useData } from './store'
import { ConfirmDialog } from './ui'

type Screen =
  | { name: 'dashboard' | 'trips' | 'expenses' | 'repair' | 'payments' | 'reports' | 'fines' | 'fleet' | 'accounts' }
  | { name: 'trip'; id: string }

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, string> = { dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', trips: 'M4 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M16 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M8 6l8 12', expenses: 'M3 6h18v13H3z M3 10h18', repair: 'M4 20l8-8 M11 7l5 5 M15 3a6 6 0 0 0 6 8l-5 5-7-7z', payments: 'M3 6h18v12H3z M3 10h18 M15 15h3', fines: 'M12 3l10 18H2z M12 9v5 M12 17v1', reports: 'M5 3h10l4 4v14H5z M8 10h8 M8 14h8 M8 18h5', fleet: 'M2 5h12v12H2z M14 9h4l4 4v4h-8 M5 17a2 2 0 1 0 4 0 M16 17a2 2 0 1 0 4 0', accounts: 'M4 4h16v16H4z M9 9h6 M9 13h6 M9 17h4' }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.dashboard} /></svg>
}

const NAV: { name: Exclude<Screen['name'], 'trip'>; label: string }[] = [
  { name: 'dashboard', label: 'Сводка' },
  { name: 'trips', label: 'Рейсы' },
  { name: 'expenses', label: 'Расходы' },
  { name: 'repair', label: 'Ремзона' },
  { name: 'payments', label: 'Оплаты' },
  { name: 'fines', label: 'Штрафы' },
  { name: 'reports', label: 'Отчёты' },
  { name: 'fleet', label: 'Парк' },
]

const KICKER: Record<Screen['name'], string> = {
  dashboard: 'Диспетчерская',
  trips: 'Маршруты',
  trip: 'Маршруты',
  expenses: 'Затраты',
  repair: 'Мастерская',
  payments: 'Деньги заказчиков',
  fines: 'Госавтоинспекция',
  reports: 'Документы',
  fleet: 'Справочник',
  accounts: 'Люди',
}

export function App() {
  const { user, ready: authReady, needsSetup, can, logout } = useAuth()
  const { state, ready, offline, reload, resetDemo } = useData()
  const [screen, setScreen] = useState<Screen>({ name: 'dashboard' })
  const [menuOpen, setMenuOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    if (screen.name === 'reports' && !can('reports')) setScreen({ name: 'dashboard' })
    if (screen.name === 'accounts' && !can('users')) setScreen({ name: 'dashboard' })
  }, [screen.name, can])

  const trip = screen.name === 'trip' ? state.trips.find((item) => item.id === screen.id) : undefined
  const heading =
    screen.name === 'trip'
      ? (trip?.number ?? 'Рейс')
      : screen.name === 'accounts'
        ? 'Учётные записи'
        : (NAV.find((item) => item.name === screen.name)?.label ?? 'Путевой')
  const kicker = KICKER[screen.name]

  useEffect(() => {
    document.title = `${heading} — Путевой`
    window.scrollTo(0, 0)
  }, [heading, screen])

  function go(next: Screen) {
    setScreen(next)
    setMenuOpen(false)
  }

  const onRoad = state.trips.filter((item) => item.status === 'loading' || item.status === 'in_transit').length
  const openRepairs = state.repairs.filter((job) => job.status !== 'done').length
  const debtCount = state.trips.filter(
    (item) => debtOf(item, sumAmounts(state.payments.filter((payment) => payment.tripId === item.id))) > 0,
  ).length
  const counts: Partial<Record<Screen['name'], number>> = {
    trips: onRoad,
    repair: openRepairs,
    payments: debtCount,
  }
  const activeNav = screen.name === 'trip' ? 'trips' : screen.name
  const nav = NAV.filter((item) => (item.name === 'reports' ? can('reports') : true))

  if (!authReady) {
    return (
      <div className="gate">
        <p className="hint">Проверяем вход…</p>
      </div>
    )
  }
  if (!user) return <LoginPage setup={needsSetup} />

  return (
    <div className="shell">
      <aside className={menuOpen ? 'side open' : 'side'}>
        <div className="brand">
          <span className="brand-mark">П</span>
          <div>
            <strong>Путевой</strong>
            <em>диспетчерская</em>
          </div>
        </div>
        <nav className="nav" aria-label="Разделы">
          <span className="nav-label">Рабочее пространство</span>
          {nav.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-current={activeNav === item.name ? 'page' : undefined}
              onClick={() => go({ name: item.name })}
            >
              <span className="nav-name"><NavIcon name={item.name} />{item.label}</span>
              {counts[item.name] ? <span className="count">{counts[item.name]}</span> : null}
            </button>
          ))}
          {can('users') ? (
            <> <span className="nav-label">Администрирование</span><button
              type="button"
              aria-current={activeNav === 'accounts' ? 'page' : undefined}
              onClick={() => go({ name: 'accounts' })}
            >
              <span className="nav-name"><NavIcon name="accounts" />Учётные записи</span>
            </button></>
          ) : null}
        </nav>
        <div className="side-foot">
          <p className="who">
            <strong>{user.name}</strong>
            <span>{user.username}</span>
          </p>
          <p>Общая база на сервере. Записи видны всем, кто вошёл.</p>
          {can('reset') ? (
            <details><summary>Служебные действия</summary><button type="button" className="side-reset" onClick={() => setResetting(true)}>Вернуть демо-данные</button></details>
          ) : null}
          <button type="button" className="side-reset" onClick={() => void logout()}>
            Выйти
          </button>
        </div>
      </aside>
      {menuOpen ? (
        <button type="button" className="scrim" aria-label="Закрыть меню" onClick={() => setMenuOpen(false)} />
      ) : null}
      <main className="main">
        <div className="content" data-page={screen.name}>
          <div className="workspace-bar"><span>Рабочее пространство / <strong>{screen.name === 'trip' ? `Рейсы / ${heading}` : heading}</strong></span><span className={offline ? 'net-status offline' : 'net-status'}>{offline ? 'Нет связи' : ready ? 'База подключена' : 'Подключение…'}</span></div>
          <header className="top">
            <div className="top-title">
              <button type="button" className="menu-btn" onClick={() => setMenuOpen(true)}>
                Меню
              </button>
              <div>
                <p className="eyebrow">{kicker}</p>
                <h1>{heading}</h1>
              </div>
            </div>
            <time dateTime={new Date().toISOString()}>{longDate(new Date())}</time>
          </header>
          {!ready ? (
            <section className="card">
              <div className="empty">
                <strong>{offline ? 'Нет связи с базой' : 'Открываем общую базу'}</strong>
                <span>
                  {offline
                    ? 'Сервер не ответил. Проверьте, что приложение запущено, и повторите.'
                    : 'Загружаем рейсы, расходы и оплаты.'}
                </span>
              </div>
              {offline ? (
                <button type="button" className="btn" onClick={() => void reload()}>
                  Повторить
                </button>
              ) : null}
            </section>
          ) : null}
          {offline && ready ? <p className="net-banner">Нет связи с общей базой. Показаны последние полученные данные.</p> : null}
          {ready && screen.name === 'dashboard' ? <Dashboard onOpenTrip={(id) => go({ name: 'trip', id })} /> : null}
          {ready && screen.name === 'trips' ? <TripList onOpen={(id) => go({ name: 'trip', id })} /> : null}
          {ready && screen.name === 'trip' ? (
            <TripDetail id={screen.id} onBack={() => go({ name: 'trips' })} onOpen={(id) => go({ name: 'trip', id })} />
          ) : null}
          {ready && screen.name === 'expenses' ? <ExpensesPage /> : null}
          {ready && screen.name === 'repair' ? <RepairPage /> : null}
          {ready && screen.name === 'payments' ? <PaymentsPage onOpenTrip={(id) => go({ name: 'trip', id })} /> : null}
          {ready && screen.name === 'fines' ? <FinesPage /> : null}
          {ready && screen.name === 'reports' ? <ReportsPage /> : null}
          {ready && screen.name === 'fleet' ? <FleetPage onOpenTrip={id=>go({name:'trip',id})}/> : null}
          {ready && screen.name === 'accounts' ? <AccountsPage /> : null}
        </div>
      </main>
      {resetting ? (
        <ConfirmDialog
          text="Вернуть исходные демо-рейсы? Текущие записи в общей базе будут заменены у всех."
          confirmLabel="Восстановить"
          onNo={() => setResetting(false)}
          onYes={() => {
            resetDemo()
            setResetting(false)
            go({ name: 'dashboard' })
          }}
        />
      ) : null}
    </div>
  )
}
