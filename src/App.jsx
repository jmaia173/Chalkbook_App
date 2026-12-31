import { useEffect, useState } from 'react'
import * as api from './api.js'
import Tests from './tests.jsx'

export default function App() {
  const [ready, setReady] = useState(false)
  const [lang, setLang] = useState(localStorage.getItem('lang') || 'en')
  const [f, setF] = useState({ role: 'student' })
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState('home')
  const [cid, setCid] = useState('')
  const [forgot, setForgot] = useState(false)
  const [, redraw] = useState(0)
  useEffect(() => { api.init().then(() => setReady(true)) }, [])
  useEffect(() => {
    let timer
    const reset = () => { clearTimeout(timer); timer = setTimeout(() => { if (api.current()) { api.logout(); redraw(n => n + 1) } }, 9e5) }
    const events = ['click', 'keydown', 'touchstart']
    events.forEach(e => addEventListener(e, reset)); reset()
    return () => { clearTimeout(timer); events.forEach(e => removeEventListener(e, reset)) }
  }, [])
  if (!ready) return null

  const t = (en, pt) => lang === 'pt' ? pt : en
  const run = async (fn, ok = '') => {
    try { const r = await fn(); setMsg(typeof ok === 'function' ? ok(r) : ok) }
    catch (e) { setMsg(e.message) }
    redraw(n => n + 1)
  }
  const input = (key, label, type = 'text') => (
    <label>{label}<input type={type} value={f[key] || ''} onChange={e => setF({ ...f, [key]: e.target.value })} /></label>
  )
  const language = (
    <select aria-label={t('Language', 'Idioma')} value={lang} onChange={e => { setLang(e.target.value); localStorage.setItem('lang', e.target.value) }}>
      <option value="en">English</option><option value="pt">Português</option>
    </select>
  )
  const status = msg && <p className="msg" role="status">{msg}</p>
  const out = () => { api.logout(); setF({ role: 'student' }); setTab('home'); setMsg(''); redraw(n => n + 1) }
  const u = api.current()

  if (!u || u.temp) return (
    <div className="gate">
      <section className="board"><h1>Chalkbook</h1><p>{t('Your school day, in one place.', 'O seu dia na escola, num só lugar.')}</p></section>
      <form onSubmit={e => e.preventDefault()}>
        {u?.temp ? <>
          <h2>{t('Choose your own password', 'Escolha a sua senha')}</h2>
          {input('next', t('New password (10+ characters)', 'Nova senha (10+ caracteres)'), 'password')}
          <button onClick={() => run(async () => { await api.changePassword(f.next || ''); setF({ role: 'student' }) })}>{t('Save password', 'Guardar senha')}</button>
          {u.role === 'parent' && <button className="quiet" onClick={() => run(() => { api.keepPassword(); setF({ role: 'student' }) })}>{t('Keep this password', 'Manter esta senha')}</button>}
        </> : forgot ? <>
          <h2>{t('Reset password', 'Redefinir senha')}</h2>
          {input('user', t('Username (parents: your email)', 'Utilizador (encarregados: o seu e-mail)'))}
          <button className="quiet" onClick={() => run(() => api.requestCode(f.user || ''), c => c ? `Demo email: ${c}` : t('If the account exists, a code was sent.', 'Se a conta existir, enviámos um código.'))}>{t('Send code', 'Enviar código')}</button>
          {input('code', t('Code', 'Código'))}
          {input('next', t('New password (10+ characters)', 'Nova senha (10+ caracteres)'), 'password')}
          <button onClick={() => run(async () => { await api.resetWithCode(f.user || '', f.code || '', f.next || ''); setForgot(false) }, t('Password changed. Log in.', 'Senha alterada. Entre.'))}>{t('Change password', 'Alterar senha')}</button>
          <button className="link" onClick={() => setForgot(false)}>{t('Back', 'Voltar')}</button>
        </> : <>
          <h2>{t('Log in', 'Entrar')}</h2>
          {input('user', t('Username (parents: your email)', 'Utilizador (encarregados: o seu e-mail)'))}
          {input('pw', t('Password', 'Senha'), 'password')}
          <button onClick={() => run(async () => { await api.login(f.user || '', f.pw || ''); setTab('home') })}>{t('Log in', 'Entrar')}</button>
          <button className="link" onClick={() => { setForgot(true); setMsg('') }}>{t('Forgot password?', 'Esqueceu a senha?')}</button>
          <small>{t('Accounts are created by your school.', 'As contas são criadas pela escola.')}</small>
        </>}
        {status}{language}
      </form>
    </div>
  )

  const list = u.role === 'admin' ? [] : api.classes()
  const c = list.find(x => x.id === cid) || list[0]
  const absences = (k, s) => Object.values(k.att).filter(a => a.includes(s.id)).length
  const rate = (k, s) => { const n = Object.keys(k.att).length; return n ? Math.round(100 * (n - absences(k, s)) / n) : 100 }
  const marks = (k, s) => k.grades[s.id] || ['', '', '', '']
  const avg = a => { const n = a.filter(x => x !== ''); return n.length ? (n.reduce((x, y) => x + y, 0) / n.length).toFixed(1) : '–' }
  const tone = v => v === '–' ? '' : v >= 6 ? 'good' : 'bad'
  const tabs = u.role === 'teacher' ? [['home', t('Home', 'Início')], ['attendance', t('Attendance', 'Chamada')], ['grades', t('Grades', 'Notas')], ['work', t('Class work', 'Trabalhos')], ['tests', t('Tests', 'Testes')]] : u.role === 'admin' ? [['home', t('Home', 'Início')]] : [['home', t('Home', 'Início')], ['tests', t('Tests', 'Testes')]]
  const picker = <div className="chips">{list.map(k => <button key={k.id} className={k.id === c?.id ? '' : 'quiet'} onClick={() => setCid(k.id)}>{k.name}</button>)}</div>
  const temp = r => `${r.user.includes('@') ? t('Demo: this would be emailed to the parent. ', 'Demo: isto seria enviado por e-mail ao encarregado. ') : ''}${t('Give this to the person now; it is shown once', 'Entregue agora; só aparece uma vez')}: ${r.user} / ${r.pw}`

  const me = u.role === 'parent' ? { id: u.child } : u
  const posts = list.flatMap(k => (k.posts || []).map(p => ({ ...p, k })))
  const week = new Date(Date.now() + 6048e5).toLocaleDateString('en-CA')
  const due = posts.filter(p => p.kind === 'task' && !p.done.includes(me.id) && p.due <= week).sort((a, b) => a.due.localeCompare(b.due))
  const link = p => p.link && <a href={p.link} target="_blank" rel="noopener noreferrer">{t('Open', 'Abrir')}</a>
  const exportCsv = () => {
    const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`
    const rows = [['Name', 'T1', 'T2', 'T3', 'T4', 'Average'], ...c.roster.map(s => [s.name, ...marks(c, s), avg(marks(c, s))])]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }))
    a.download = `${c.name}.csv`; a.click()
  }
  let body
  if (u.role === 'admin') body = <>
    <h2>{t('New account', 'Nova conta')}</h2>
    <div className="panel">
      {input('name', t('Full name', 'Nome completo'))}{input('email', f.role === 'parent' ? t('Personal email', 'E-mail pessoal') : t('School email', 'E-mail escolar'), 'email')}
      <label>{t('Role', 'Função')}<select value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option value="student">{t('Student', 'Aluno')}</option><option value="teacher">{t('Teacher', 'Professor')}</option><option value="parent">{t('Parent', 'Encarregado')}</option></select></label>
      {f.role === 'parent' && input('child', t('Student username', 'Utilizador do aluno'))}
      <button onClick={() => run(() => api.createUser(f.name || '', f.email || '', f.role, f.child), temp)}>{t('Create account', 'Criar conta')}</button>
    </div>
    <h2>{t('Import many', 'Importar vários')}</h2>
    <label>{t('One per line: name, email, role (student, teacher, parent), student username for parents', 'Um por linha: nome, e-mail, função (student, teacher, parent), utilizador do aluno para encarregados')}<textarea rows="4" value={f.csv || ''} onChange={e => setF({ ...f, csv: e.target.value })} /></label>
    <button onClick={() => run(() => api.importUsers(f.csv || ''), r => r)}>{t('Import accounts', 'Importar contas')}</button>
    <h2>{t('People', 'Pessoas')}</h2>
    {api.users().map(p => <div className="row" key={p.id}>
      <span><b>{p.name}</b><small>{p.role === 'parent' ? p.email : p.user}, {{ teacher: t('teacher', 'professor'), student: t('student', 'aluno'), parent: t('parent', 'encarregado') }[p.role]}{!p.active && `, ${t('disabled', 'desativada')}`}</small></span>
      <button className="quiet" onClick={() => run(() => api.resetUser(p.id), temp)}>{t('Reset password', 'Nova senha')}</button>
      <button className="quiet" onClick={() => run(() => api.toggleUser(p.id))}>{p.active ? t('Disable', 'Desativar') : t('Enable', 'Ativar')}</button>
      <button className="link bad" onClick={() => confirm(t('Delete permanently?', 'Apagar para sempre?')) && run(() => api.deleteUser(p.id))}>{t('Delete', 'Apagar')}</button>
    </div>)}
    <details><summary>{t('Activity log', 'Registo de atividade')}</summary>{api.activity().map((l, i) => <p key={i}>{l}</p>)}</details>
  </>
  else if (tab === 'home') body = <>
    <h2>{t('My classes', 'Minhas turmas')} {api.year()}</h2>
    <div className="cards">{list.map(k => <article key={k.id}><h3>{k.name}</h3>
      {u.role === 'teacher' ? <p>{t('Code', 'Código')} <b>{k.code}</b><br />{k.roster.length} {t('students', 'alunos')}</p> : <>
        <p>{t('Attendance', 'Presença')} <b>{rate(k, me)}%</b><br />{t('Average', 'Média')} <b className={tone(avg(marks(k, me)))}>{avg(marks(k, me))}</b></p>
        <small>{marks(k, me).map((v, i) => `T${i + 1}: ${v === '' ? '–' : v}`).join('   ')}</small></>}
    </article>)}</div>
    {!list.length && <p>{u.role === 'teacher' ? t('Create your first class below.', 'Crie a primeira turma abaixo.') : t('Enter the code your teacher gave you.', 'Digite o código do professor.')}</p>}
    {u.role !== 'parent' && <div className="panel">{input('entry', u.role === 'teacher' ? t('New class name', 'Nome da turma') : t('Class code', 'Código da turma'))}
      <button onClick={() => run(() => { (u.role === 'teacher' ? api.createClass : api.joinClass)(f.entry || ''); setF({ ...f, entry: '' }) })}>{u.role === 'teacher' ? t('Create class', 'Criar turma') : t('Join class', 'Entrar na turma')}</button></div>}
    {u.role !== 'teacher' && <><h2>{t('Due this week and missing', 'Para esta semana e em falta')}</h2>
      {due.map(p => <div className="row" key={p.id}><span><b>{p.title}</b><small className={p.due < api.today() ? 'bad' : ''}>{p.k.name}, {p.due < api.today() ? t('missing since', 'em falta desde') : t('due', 'até')} {p.due}</small></span>{link(p)}
        {u.role === 'student' && <button onClick={() => run(() => api.toggleDone(p.k.id, p.id))}>{t('Mark done', 'Marcar feito')}</button>}</div>)}
      {!due.length && <p>{t('All caught up.', 'Tudo em dia.')}</p>}
      <h2>{t('Announcements and materials', 'Avisos e materiais')}</h2>
      {posts.filter(p => p.kind !== 'task').map(p => <div className="row" key={p.id}><span><b>{p.title}</b><small>{p.k.name}</small></span>{link(p)}</div>)}</>}
    {u.role === 'teacher' && <><h2>{t('Attendance below 75%', 'Presença abaixo de 75%')}</h2>
      {list.flatMap(k => k.roster.filter(s => rate(k, s) < 75).map(s => <div className="row bad" key={k.id + s.id}><span>{s.name} ({k.name})</span><b>{rate(k, s)}%</b></div>))}
      {list.every(k => k.roster.every(s => rate(k, s) >= 75)) && <p>{t('Nobody right now.', 'Ninguém por agora.')}</p>}</>}
  </>
  else if (tab === 'tests') body = !c ? <p>{t('No classes yet.', 'Ainda não há turmas.')}</p> : <>{picker}<Tests key={u.id + c.id} u={u} c={c} t={t} /></>
  else body = !c ? <p>{t('Create a class first.', 'Crie uma turma primeiro.')}</p> : <>
    {picker}
    {!c.roster.length && <p>{t('No students yet. Share the code', 'Ainda sem alunos. Partilhe o código')} {c.code}.</p>}
    {tab === 'grades' && <button className="quiet" onClick={exportCsv}>{t('Export grades', 'Exportar notas')}</button>}
    {tab === 'work' && <><div className="panel">
      <label>{t('Type', 'Tipo')}<select value={f.kind || 'task'} onChange={e => setF({ ...f, kind: e.target.value })}><option value="task">{t('Assignment', 'Trabalho')}</option><option value="material">{t('Material', 'Material')}</option><option value="news">{t('Announcement', 'Aviso')}</option></select></label>
      {input('title', t('Title or message', 'Título ou mensagem'))}{input('due', t('Due date', 'Data limite'), 'date')}{input('url', t('Link (optional)', 'Ligação (opcional)'), 'url')}
      <button onClick={() => run(() => { api.addPost(c.id, f.kind || 'task', f.title, f.due, f.url); setF({ kind: f.kind }) })}>{t('Publish', 'Publicar')}</button></div>
      {(c.posts || []).map(p => <div className="row" key={p.id}><span><b>{p.title}</b><small>{p.kind === 'task' && `${p.due}, ${p.done.length}/${c.roster.length} ${t('done', 'feitos')}`}</small></span>{link(p)}
        <button className="link bad" onClick={() => run(() => api.deletePost(c.id, p.id))}>{t('Delete', 'Apagar')}</button></div>)}</>}
    {tab !== 'work' && c.roster.map(s => <div className="row" key={s.id}><span><b>{s.name}</b></span>
      {tab === 'attendance'
        ? <button className={c.att[api.today()]?.includes(s.id) ? 'absent' : ''} onClick={() => run(() => api.toggleAbsent(c.id, s.id))}>{c.att[api.today()]?.includes(s.id) ? t('Absent', 'Faltou') : t('Present', 'Presente')}</button>
        : <>{marks(c, s).map((v, i) => <input className="mark" key={i} aria-label={`${s.name} T${i + 1}`} type="number" min="0" max="10" step="0.1" value={v} onChange={e => run(() => api.setGrade(c.id, s.id, i, e.target.value))} />)}<b className={tone(avg(marks(c, s)))}>{avg(marks(c, s))}</b></>}
    </div>)}
    {tab === 'attendance' && <button onClick={() => run(() => api.saveAttendance(c.id), t('Attendance saved.', 'Chamada guardada.'))}>{t('Save attendance', 'Guardar chamada')}</button>}
  </>

  return (
    <div className="shell">
      <nav className="board"><strong>Chalkbook</strong>
        {tabs.map(([k, label]) => <button key={k} aria-current={tab === k} onClick={() => { setTab(k); setMsg('') }}>{label}</button>)}
        {language}<button onClick={out}>{t('Log out', 'Sair')}</button>
      </nav>
      <main><h1>{t('Hello', 'Olá')}, {u.name}</h1>{status}{body}</main>
    </div>
  )
}