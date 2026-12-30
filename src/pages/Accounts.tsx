import { useEffect, useState } from 'react'
import { PRESETS, RIGHTS, presetFor, rightLabel, sameRights, type PublicUser, type Right } from '../access'
import { useAuth } from '../auth'
import { Badge, ConfirmDialog, Empty, Field } from '../ui'

interface Editor {
  id: string | null
  name: string
  username: string
  password: string
  rights: Right[]
}

const BLANK: Editor = { id: null, name: '', username: '', password: '', rights: PRESETS[1].rights.slice() }

export function AccountsPage() {
  const { user, reload } = useAuth()
  const [users, setUsers] = useState<PublicUser[]>([])
  const [editor, setEditor] = useState<Editor | null>(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null)
  const [query,setQuery]=useState('')
  const [preset, setPreset] = useState('dispatcher')

  async function load() {
    const response = await fetch('/api/users')
    if (!response.ok) return
    const body = (await response.json()) as { users: PublicUser[] }
    setUsers(body.users)
  }

  useEffect(() => {
    void load()
  }, [])

  function openNew() {
    const rights = PRESETS[1].rights.slice()
    setPreset('dispatcher')
    setError('')
    setEditor({ ...BLANK, rights })
  }

  function openExisting(account: PublicUser) {
    setPreset(presetFor(account.rights))
    setError('')
    setEditor({
      id: account.id,
      name: account.name,
      username: account.username,
      password: '',
      rights: account.rights.slice(),
    })
  }

  function choosePreset(id: string) {
    setPreset(id)
    const next = PRESETS.find((item) => item.id === id)
    if (next && id !== 'custom' && editor) setEditor({ ...editor, rights: next.rights.slice() })
  }

  function toggle(right: Right) {
    if (!editor) return
    const rights = editor.rights.includes(right) ? editor.rights.filter((item) => item !== right) : [...editor.rights, right]
    setEditor({ ...editor, rights })
    setPreset(presetFor(rights))
  }

  async function save() {
    if (!editor) return
    setError('')
    const payload = {
      name: editor.name,
      username: editor.username,
      password: editor.password,
      rights: editor.rights,
    }
    const response = await fetch(editor.id ? `/api/users/${editor.id}` : '/api/users', {
      method: editor.id ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    if (!response.ok) {
      setError(body?.error || 'Не удалось сохранить')
      return
    }
    setEditor(null)
    await reload()
    await load()
  }

  async function remove(id: string) {
    const response = await fetch(`/api/users/${id}`, { method: 'DELETE' })
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    if (!response.ok) {
      setError(body?.error || 'Не удалось удалить')
      return
    }
    if (editor?.id === id) setEditor(null)
    await reload()
    await load()
  }

  return (
    <div className="stack">
      <section className="kpi-grid"><article className="kpi"><span>Сотрудники</span><strong className="num">{users.length}</strong><em>Все учётные записи</em></article><article className="kpi"><span>Администраторы</span><strong className="num">{users.filter(u=>u.rights.includes('users')).length}</strong><em>Управление доступом</em></article><article className="kpi"><span>Диспетчеры</span><strong className="num">{users.filter(u=>presetFor(u.rights)==='dispatcher').length}</strong><em>Типовой набор</em></article><article className="kpi"><span>Другие роли</span><strong className="num">{users.filter(u=>!u.rights.includes('users')&&presetFor(u.rights)!=='dispatcher').length}</strong><em>Настраиваемые права</em></article></section>
      <div className="toolbar"><input className="search" aria-label="Поиск сотрудников" placeholder="Имя или логин" value={query} onChange={e=>setQuery(e.target.value)}/>
        <p className="hint">Права ограничивают запись. Смотреть рейсы и деньги может любой, кто вошёл.</p>
        <button type="button" className="btn primary" onClick={openNew}>
          Новая учётная запись
        </button>
      </div>
      {error && !editor ? <p className="form-error">{error}</p> : null}
      <div className="accounts-board"><section className="card">
        <div className="section-head"><h2>Сотрудники</h2><span className="muted">{users.length} учётных записей</span></div>
        {users.length === 0 ? (
          <Empty title="Учётных записей нет" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Имя</th>
                  <th>Роль</th>
                  <th>Права</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.filter(a=>`${a.name} ${a.username}`.toLowerCase().includes(query.trim().toLowerCase())).map((account) => (
                  <tr key={account.id} className="selectable-row" aria-selected={editor?.id===account.id}>
                    <td>
                      <button className="linkish" type="button" onClick={()=>openExisting(account)}>{account.name}</button><small className="muted">{account.username}</small>
                      {account.id === user?.id ? <span className="badge tone-slate">это вы</span> : null}
                    </td>
                    <td><Badge tone={account.rights.includes('users')?'warn':'info'}>{PRESETS.find(p=>p.id===presetFor(account.rights))?.label??'Свой набор'}</Badge></td>
                    <td>{account.rights.length ? account.rights.map(rightLabel).join(', ') : 'только просмотр'}</td>
                    <td className="row-actions">
                      <button type="button" className="text-btn" onClick={() => openExisting(account)}>
                        Изменить
                      </button>
                      <button
                        type="button"
                        className="text-btn danger-text"
                        onClick={() => setConfirm({ id: account.id, name: account.name })}
                      >
                        Удалить
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {editor ? (
        <aside className="card detail-pane"><div className="section-head"><h2>{editor.id?'Настройка доступа':'Новая учётная запись'}</h2></div>
          <div className="form-grid">
            <Field label="Имя" wide>
              <input value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} />
            </Field>
            <Field label="Логин" wide>
              <input
                value={editor.username}
                onChange={(event) => setEditor({ ...editor, username: event.target.value })}
                autoComplete="off"
              />
            </Field>
            <Field label={editor.id ? 'Новый пароль' : 'Пароль'} wide>
              <input
                type="password"
                value={editor.password}
                placeholder={editor.id ? 'Оставьте пустым, чтобы не менять' : ''}
                onChange={(event) => setEditor({ ...editor, password: event.target.value })}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Набор прав" wide>
              <select value={preset} onChange={(event) => choosePreset(event.target.value)}>
                {PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="wide rights">
              {RIGHTS.map((right) => (
                <label key={right.id} className="check">
                  <input type="checkbox" checked={editor.rights.includes(right.id)} onChange={() => toggle(right.id)} />
                  <span>
                    <strong>{right.label}</strong>
                    <small>{right.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>
          {error ? <p className="form-error">{error}</p> : null}
          {preset !== 'custom' && sameRights(editor.rights, PRESETS.find((item) => item.id === preset)?.rights ?? []) ? (
            <p className="hint">Набор «{PRESETS.find((item) => item.id === preset)?.label}». Галочки можно поменять.</p>
          ) : null}
          <div className="form-actions">
            <button type="button" className="btn ghost" onClick={() => setEditor(null)}>
              Отмена
            </button>
            <button type="button" className="btn primary" onClick={() => void save()}>
              Сохранить
            </button>
          </div>
        </aside>
      ) : <aside className="card detail-pane"><div className="section-head"><h2>Настройка доступа</h2></div><Empty title="Выберите сотрудника" text="Нажмите «Изменить» для управления правами. Права ограничивают запись; просмотр регулируется действующей моделью приложения."/></aside>}
      </div>
      {confirm ? (
        <ConfirmDialog
          text={`Удалить учётную запись «${confirm.name}»?`}
          confirmLabel="Удалить"
          onNo={() => setConfirm(null)}
          onYes={() => {
            const id = confirm.id
            setConfirm(null)
            void remove(id)
          }}
        />
      ) : null}
    </div>
  )
}
