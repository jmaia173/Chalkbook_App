import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import { text } from './text.js'

export default function App() {
  const [lang, setLang] = useState(localStorage.getItem('lang') || 'en')
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [classes, setClasses] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'teacher', entry: '' })
  const [msg, setMsg] = useState('')
  const t = text[lang]
  const field = (key, label, type = 'text') => (
    <input type={type} placeholder={label} aria-label={label} value={form[key]}
      onChange={e => setForm({ ...form, [key]: e.target.value })} />
  )

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, s) => setUser(s?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  async function load() {
    const p = await supabase.from('profiles').select().eq('id', user.id).single()
    const c = await supabase.from('classes').select().order('name')
    setMsg(p.error?.message || c.error?.message || '')
    setProfile(p.data)
    setClasses(c.data || [])
  }
  useEffect(() => {
    if (user) load()
    else { setProfile(null); setClasses([]) }
  }, [user?.id])

  async function run(request, success = '') {
    const { error } = await request
    setMsg(error ? error.message : success)
    return !error
  }
  const login = () => run(supabase.auth.signInWithPassword({ email: form.email, password: form.password }))
  const signup = () => run(supabase.auth.signUp({
    email: form.email, password: form.password,
    options: { data: { name: form.name, role: form.role } }
  }), t.check)

  async function submitEntry() {
    if (!form.entry.trim()) return
    const request = profile.role === 'teacher'
      ? supabase.from('classes').insert({ name: form.entry.trim() })
      : supabase.rpc('join_class', { code: form.entry.trim() })
    if (await run(request)) { setForm({ ...form, entry: '' }); load() }
  }

  const settings = (
    <details>
      <summary>{t.settings}</summary>
      <label>{t.language}{' '}
        <select value={lang} onChange={e => { setLang(e.target.value); localStorage.setItem('lang', e.target.value) }}>
          <option value="en">English</option>
          <option value="pt">Português</option>
        </select>
      </label>
    </details>
  )

  if (!user) return (
    <main>
      <h1>Chalkbook</h1>
      {field('email', t.email, 'email')}
      {field('password', t.password, 'password')}
      <button onClick={login}>{t.login}</button>
      <hr />
      {field('name', t.name)}
      <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
        <option value="teacher">{t.teacher}</option>
        <option value="student">{t.student}</option>
      </select>
      <button onClick={signup}>{t.signup}</button>
      <p role="status">{msg}</p>
      {settings}
    </main>
  )

  return (
    <main>
      <h1>{profile?.name}</h1>
      <button onClick={() => supabase.auth.signOut()}>{t.logout}</button>
      <h2>{t.classes}</h2>
      {classes.map(c => (
        <p key={c.id}>{c.name}{profile?.role === 'teacher' && ` (${t.code}: ${c.join_code})`}</p>
      ))}
      {!classes.length && <p>{t.empty}</p>}
      {profile && <>
        {field('entry', profile.role === 'teacher' ? t.newClass : t.code)}
        <button onClick={submitEntry}>{profile.role === 'teacher' ? t.add : t.join}</button>
      </>}
      <p role="status">{msg}</p>
      {settings}
    </main>
  )
}
