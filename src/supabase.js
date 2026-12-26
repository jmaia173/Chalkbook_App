// Demo mode: no Supabase. Use fake passwords only.
const db = JSON.parse(localStorage.getItem('demo') || '{"users":[],"classes":[],"session":null}')
const save = () => localStorage.setItem('demo', JSON.stringify(db))
const id = () => Math.random().toString(36).slice(2, 10)
const me = () => db.users.find(u => u.id === db.session)
let listener = () => {}

function setSession(userId) {
  db.session = userId
  save()
  listener('', userId ? { user: me() } : null)
  return { error: null }
}

export const supabase = {
  auth: {
    onAuthStateChange(callback) {
      listener = callback
      setTimeout(() => callback('', me() ? { user: me() } : null))
      return { data: { subscription: { unsubscribe() {} } } }
    },
    async signUp({ email, password, options }) {
      if (!email || password.length < 6 || !options.data.name)
        return { error: { message: 'Enter a name, email and 6+ character password.' } }
      if (db.users.some(u => u.email === email))
        return { error: { message: 'That email already has an account.' } }
      const user = { id: id(), email, password, ...options.data }
      db.users.push(user)
      return setSession(user.id)
    },
    async signInWithPassword({ email, password }) {
      const user = db.users.find(u => u.email === email && u.password === password)
      return user ? setSession(user.id) : { error: { message: 'Wrong email or password.' } }
    },
    async signOut() { return setSession(null) }
  },
  from(table) {
    return {
      select: () => ({
        eq: (_, value) => ({
          single: async () => ({ data: db.users.find(u => u.id === value) })
        }),
        order: async () => ({
          data: db.classes.filter(c => c.teacher === db.session || c.students.includes(db.session))
        })
      }),
      async insert({ name }) {
        db.classes.push({ id: id(), name, join_code: id(), teacher: db.session, students: [] })
        save()
        return { error: null }
      }
    }
  },
  async rpc(_, { code }) {
    const found = db.classes.find(c => c.join_code === code)
    if (!found) return { error: { message: 'Class code not found.' } }
    if (!found.students.includes(db.session)) found.students.push(db.session)
    save()
    return { error: null }
  }
}