// DEMO backend: data lives in this browser. Not secure; use fake data only.
// For a real school, these functions become server calls.
const KEY = 'chalkbook2'
const db = JSON.parse(localStorage.getItem(KEY) || '{"users":[],"classes":[],"session":null,"codes":{}}')
db.log ||= []
db.classes.forEach(c => c.posts ||= [])
const log = what => db.log.unshift(`${new Date().toLocaleString()}  ${current()?.user}: ${what}`)
const save = () => localStorage.setItem(KEY, JSON.stringify(db))
const uid = () => crypto.randomUUID()
const random = () => uid().slice(0, 8).toUpperCase()
const hash = async (pw, salt) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pw)))].join('.')
const fail = m => { throw new Error(m) }
export const today = () => new Date().toLocaleDateString('en-CA')
export const year = () => { const d = new Date(), y = d.getFullYear() - (d.getMonth() < 7); return `${y}-${(y + 1) % 100}` }
export const current = () => db.users.find(u => u.id === db.session && u.active)
const need = role => { const u = current(); if (!u || u.role !== role) fail('Not allowed.'); return u }

async function setPassword(u, pw, temp = false) {
    u.salt = uid(); u.hash = await hash(pw, u.salt); u.temp = temp; u.fails = 0; u.lock = 0; save()
}
function strong(pw) { if (pw.length < 10) fail('Use at least 10 characters.') }

// Parents log in with their personal email, everyone else with a username
const find = name => { const n = name.trim().toLowerCase(); return db.users.find(x => x.role === 'parent' ? x.email.toLowerCase() === n : x.user === n) }
export function keepPassword() { need('parent').temp = false; save() }

export async function init() {
    if (db.users.length) return
    const u = { id: uid(), name: 'School Admin', user: 'admin', email: 'admin@demo.school', role: 'admin', active: true }
    db.users.push(u)
    await setPassword(u, 'ChangeMe-2026', true)
}
export async function login(user, pw) {
    const u = find(user)
    if (u?.lock > Date.now()) fail('Too many tries. Wait 15 minutes.')
    if (!u || !u.active || u.hash !== await hash(pw, u.salt)) {
        if (u) { u.fails = (u.fails || 0) + 1; if (u.fails >= 5) { u.lock = Date.now() + 9e5; u.fails = 0 } save() }
        fail('Wrong username or password.')
    }
    u.fails = 0; db.session = u.id; save()
}
export const logout = () => { db.session = null; save() }
export async function changePassword(pw) { strong(pw); await setPassword(current(), pw) }
export function requestCode(user) {
    const u = find(user)
    if (!u?.active) return null
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0')
    db.codes[u.id] = { code, until: Date.now() + 6e5, tries: 0 }; save()
    return code // real app: email it, never return it
}
export async function resetWithCode(user, code, pw) {
    strong(pw)
    const u = find(user), c = u && db.codes[u.id]
    if (!c || c.until < Date.now() || c.tries >= 5) fail('Code expired. Request a new one.')
    if (c.code !== code.trim()) { c.tries++; save(); fail('Wrong code.') }
    delete db.codes[u.id]
    await setPassword(u, pw)
}

// Administration
export const users = () => (need('admin'), db.users.filter(u => u.role !== 'admin'))
export async function createUser(name, email, role, childUser = '') {
    need('admin')
    if (!['student', 'teacher', 'parent'].includes(role)) fail('Role must be student, teacher or parent.')
    const child = db.users.find(x => x.user === childUser.trim().toLowerCase() && x.role === 'student')
    if (role === 'parent' && !child) fail('Enter the student username for this parent.')
    const parts = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim().split(/\s+/)
    if (parts.length < 2 || !email.includes('@')) fail('Enter first and last name, and the school email.')
    const base = parts[0][0] + parts.at(-1)
    let user = base, n = 1
    while (db.users.some(u => u.user === user)) user = base + ++n
    if (role === 'parent') {
        user = email.trim().toLowerCase()
        if (find(user)) fail('That email already has a parent account.')
    }
    const u = { id: uid(), name: name.trim(), email: email.trim(), role, user, child: child?.id, active: true }, pw = random() + '-' + random()
    db.users.push(u)
    log('created ' + user)
    await setPassword(u, pw, true)
    return { user, pw }
}
export async function resetUser(id) {
    need('admin')
    const u = db.users.find(x => x.id === id), pw = random() + '-' + random()
    log('reset password of ' + u.user)
    await setPassword(u, pw, true)
    return { user: u.role === 'parent' ? u.email : u.user, pw }
}
export function toggleUser(id) { need('admin'); const u = db.users.find(x => x.id === id); u.active = !u.active; log((u.active ? 'enabled ' : 'disabled ') + u.user); save() }
export function deleteUser(id) {
    need('admin')
    log('deleted ' + db.users.find(u => u.id === id).user)
    db.users = db.users.filter(u => u.id !== id)
    db.classes = db.classes.filter(c => c.teacher !== id)
    db.classes.forEach(c => { c.students = c.students.filter(s => s !== id); delete c.grades[id] })
    save()
}

// Classes
export function classes() {
    const u = current()
    return db.classes.filter(c => c.teacher === u.id || c.students.includes(u.child || u.id)).map(c => ({
        ...c, tests: undefined, roster: db.users.filter(s => c.students.includes(s.id) && (u.role === 'teacher' || s.id === (u.child || u.id)))
    }))
}
export function createClass(name) {
    const u = need('teacher')
    if (!name.trim()) fail('Name the class.')
    db.classes.push({ id: uid(), name: name.trim(), code: random(), year: year(), teacher: u.id, students: [], att: {}, grades: {}, posts: [] }); save()
}
export function joinClass(code) {
    const u = need('student'), c = db.classes.find(x => x.code === code.trim().toUpperCase() && x.year === year())
    if (!c) fail('That code is not valid this school year.')
    if (!c.students.includes(u.id)) c.students.push(u.id)
    save()
}
const own = id => { const u = need('teacher'); return db.classes.find(c => c.id === id && c.teacher === u.id) || fail('Not allowed.') }
export function toggleAbsent(classId, sid) {
    const c = own(classId), a = c.att[today()] || []
    c.att[today()] = a.includes(sid) ? a.filter(x => x !== sid) : [...a, sid]; save()
}
export function saveAttendance(classId) { const c = own(classId); c.att[today()] ||= []; save() }
export function setGrade(classId, sid, term, value) {
    const c = own(classId); c.grades[sid] ||= ['', '', '', '']
    c.grades[sid][term] = value === '' ? '' : Math.min(10, Math.max(0, +value)); save()
}

// Bulk import, log, class work
export async function importUsers(text) {
    need('admin')
    const out = []
    for (const line of text.split('\n').filter(l => l.trim())) {
        const [name = '', email = '', role = '', child = ''] = line.split(',').map(x => x.trim())
        try { const r = await createUser(name, email, role.toLowerCase(), child); out.push(`${name}: ${r.user} / ${r.pw}`) }
        catch (e) { out.push(`${name}: NOT created. ${e.message}`) }
    }
    return out.join('\n')
}
export const activity = () => (need('admin'), db.log.slice(0, 30))
export function addPost(classId, kind, title = '', due = '', link = '') {
    const c = own(classId)
    if (!title.trim()) fail('Write a title or message.')
    if (kind === 'task' && !due) fail('Choose a due date.')
    if (link && !link.startsWith('https://')) fail('Links must start with https://')
    c.posts.unshift({ id: uid(), kind, title: title.trim(), due, link, done: [] }); save()
}
export function deletePost(classId, id) { const c = own(classId); c.posts = c.posts.filter(p => p.id !== id); save() }
export function toggleDone(classId, id) {
    const u = need('student'), p = db.classes.find(c => c.id === classId && c.students.includes(u.id))?.posts.find(p => p.id === id)
    if (!p) fail('Not allowed.')
    p.done = p.done.includes(u.id) ? p.done.filter(x => x !== u.id) : [...p.done, u.id]; save()
}

// Tests
const mine = classId => { const u = current(), id = u.child || u.id; return db.classes.find(c => c.id === classId && (c.teacher === u.id || c.students.includes(id))) || fail('Not allowed.') }
export function question(type, text, options) {
    if (!text.trim()) fail('Write the question.')
    if (type === 'written') return { type, text: text.trim(), options: [], key: [] }
    const lines = options.split('\n').map(l => l.trim()).filter(Boolean)
    const key = lines.flatMap((l, i) => l.startsWith('*') ? [i] : [])
    if (lines.length < 2 || !key.length || (type === 'one' && key.length > 1)) fail('Add 2+ options and mark the correct one(s) with *.')
    return { type, text: text.trim(), options: lines.map(l => l.replace(/^\*\s*/, '')), key }
}
export function addTest(classId, { title, term, questions }) {
    const c = own(classId)
    if (!title.trim() || !questions.length) fail('Add a title and at least one question.')
    c.tests ||= []
    c.tests.unshift({ id: uid(), title: title.trim(), term, questions, results: {}, released: false }); save()
}
export function tests(classId) {
    const u = current(), c = mine(classId), all = c.tests || []
    if (u.role === 'teacher') return all
    // Students and parents never receive the answer key or other results before release
    return all.map(({ results, questions, ...x }) => ({ ...x, mine: results[u.child || u.id], questions: questions.map(q => x.released ? q : { ...q, key: [] }) }))
        .map(x => x.released || !x.mine ? x : { ...x, mine: { submitted: true } })
}
export function submit(classId, testId, answers) {
    const u = need('student'), test = mine(classId).tests.find(x => x.id === testId)
    if (!test || test.released || test.results[u.id]) fail('This test can no longer be submitted.')
    const points = test.questions.map((q, i) => {
        if (q.type === 'written') return answers[i]?.trim() ? null : 0
        const a = answers[i] || []
        return a.length === q.key.length && q.key.every(k => a.includes(k)) ? 1 : 0
    })
    test.results[u.id] = { answers, points }; save()
}
export const score = r => r.points.includes(null) ? null : +(10 * r.points.reduce((a, b) => a + b, 0) / r.points.length).toFixed(1)
export function markWritten(classId, testId, sid, i, p) {
    const test = own(classId).tests.find(x => x.id === testId)
    if (test.released) fail('Results are already released.')
    test.results[sid].points[i] = p; save()
}
export function release(classId, testId) {
    const c = own(classId), test = c.tests.find(x => x.id === testId)
    if (Object.values(test.results).some(r => score(r) === null)) fail('Grade all written answers first.')
    test.released = true
    // Term grade = average of that student's released tests in the term
    for (const sid of Object.keys(test.results)) {
        const s = c.tests.filter(x => x.released && x.term === test.term && x.results[sid]).map(x => score(x.results[sid]))
        c.grades[sid] ||= ['', '', '', '']
        c.grades[sid][test.term] = +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(1)
    }
    save()
}