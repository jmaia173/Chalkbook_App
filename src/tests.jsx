import { useState } from 'react'
import * as api from './api.js'

export default function Tests({ u, c, t }) {
    const blank = { type: 'one', text: '', options: '' }
    const [q, setQ] = useState(blank)
    const [draft, setDraft] = useState({ title: '', term: 0, questions: [] })
    const [answers, setAnswers] = useState({})
    const [msg, setMsg] = useState('')
    const [, redraw] = useState(0)
    const run = (fn, ok = '') => {
        try { fn(); setMsg(ok) } catch (e) { setMsg(e.message) }
        redraw(n => n + 1)
    }
    const teacher = u.role === 'teacher'
    const tests = api.tests(c.id)
    const types = { one: t('Multiple choice', 'Escolha múltipla'), many: t('Mark all that apply', 'Várias corretas'), written: t('Written', 'Resposta escrita') }

    const addQuestion = () => run(() => {
        setDraft({ ...draft, questions: [...draft.questions, api.question(q.type, q.text, q.options)] })
        setQ(blank)
    })
    const pick = (test, i, n, many) => {
        const all = answers[test] || [], a = all[i] || []
        const next = [...all]
        next[i] = !many ? [n] : a.includes(n) ? a.filter(x => x !== n) : [...a, n]
        setAnswers({ ...answers, [test]: next })
    }
    const write = (test, i, value) => {
        const next = [...(answers[test] || [])]; next[i] = value
        setAnswers({ ...answers, [test]: next })
    }
    const shown = (x, a) => x.type === 'written' ? a || '–' : (a || []).map(n => x.options[n]).join(', ') || '–'

    return <>
        {msg && <p className="msg" role="status">{msg}</p>}
        {teacher && <details>
            <summary>{t('New test', 'Novo teste')}</summary>
            <div className="panel">
                <label>{t('Title', 'Título')}<input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
                <label>{t('Term', 'Período')}<select value={draft.term} onChange={e => setDraft({ ...draft, term: +e.target.value })}>{[0, 1, 2, 3].map(n => <option key={n} value={n}>T{n + 1}</option>)}</select></label>
            </div>
            {draft.questions.map((x, i) => <div className="row" key={i}><span>{i + 1}. {x.text} <small>{types[x.type]}</small></span>
                <button className="link bad" onClick={() => setDraft({ ...draft, questions: draft.questions.filter((_, n) => n !== i) })}>{t('Remove', 'Remover')}</button></div>)}
            <label>{t('Question type', 'Tipo de pergunta')}<select value={q.type} onChange={e => setQ({ ...q, type: e.target.value })}>{Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>{t('Question', 'Pergunta')}<textarea rows="2" value={q.text} onChange={e => setQ({ ...q, text: e.target.value })} /></label>
            {q.type !== 'written' && <label>{t('Options, one per line. Put * before each correct one.', 'Opções, uma por linha. Ponha * antes de cada correta.')}<textarea rows="4" value={q.options} onChange={e => setQ({ ...q, options: e.target.value })} /></label>}
            <div className="panel">
                <button className="quiet" onClick={addQuestion}>{t('Add question', 'Adicionar pergunta')}</button>
                <button onClick={() => run(() => { api.addTest(c.id, draft); setDraft({ title: '', term: 0, questions: [] }) }, t('Test published.', 'Teste publicado.'))}>{t('Publish test', 'Publicar teste')}</button>
            </div>
        </details>}
        {!tests.length && <p>{t('No tests yet.', 'Ainda não há testes.')}</p>}

        {tests.map(test => <article key={test.id}>
            <h3>{test.title} (T{test.term + 1})</h3>
            {teacher ? <>
                <p>{Object.keys(test.results).length}/{c.roster.length} {t('submitted', 'entregues')}{test.released && `, ${t('released', 'publicado')}`}</p>
                {test.questions.map((x, i) => {
                    const done = Object.values(test.results).filter(r => r.points[i] !== null)
                    const right = done.length ? Math.round(100 * done.filter(r => r.points[i] === 1).length / done.length) : null
                    return <div className="row" key={i}><span>{i + 1}. {x.text}</span>{right !== null && <b className={right < 60 ? 'bad' : 'good'}>{right}% {t('right', 'certo')}</b>}</div>
                })}
                {c.roster.filter(s => test.results[s.id]).map(s => <details key={s.id}>
                    <summary>{s.name}: {api.score(test.results[s.id]) ?? t('needs grading', 'por corrigir')}</summary>
                    {test.questions.map((x, i) => x.type === 'written' && <div className="row" key={i}><span><b>{x.text}</b><small>{test.results[s.id].answers[i] || '–'}</small></span>
                        {[0, 0.5, 1].map(p => <button key={p} disabled={test.released} className={test.results[s.id].points[i] === p ? '' : 'quiet'} onClick={() => run(() => api.markWritten(c.id, test.id, s.id, i, p))}>{p}</button>)}</div>)}
                </details>)}
                {!test.released && <button onClick={() => confirm(t('Release results? Students who have not submitted will not be able to.', 'Publicar resultados? Quem não entregou já não poderá.')) && run(() => api.release(c.id, test.id))}>{t('Release results', 'Publicar resultados')}</button>}
            </> : <>
                {test.mine && !test.released && <p>{t('Submitted. Waiting for results.', 'Entregue. A aguardar resultados.')}</p>}
                {test.released && <p>{test.mine ? <b>{api.score(test.mine)}/10</b> : t('Not submitted.', 'Não entregue.')}</p>}
                {test.released && test.mine && test.questions.map((x, i) => <div className="row" key={i}><span><b>{x.text}</b>
                    <small className={test.mine.points[i] === 1 ? 'good' : 'bad'}>{t('Answer', 'Resposta')}: {shown(x, test.mine.answers[i])}</small>
                    {x.type !== 'written' && <small>{t('Correct', 'Correta')}: {shown(x, x.key)}</small>}</span></div>)}
                {u.role === 'student' && !test.mine && !test.released && <>
                    {test.questions.map((x, i) => <fieldset key={i}><legend>{i + 1}. {x.text}</legend>
                        {x.type === 'written'
                            ? <textarea rows="3" aria-label={x.text} onChange={e => write(test.id, i, e.target.value)} />
                            : x.options.map((o, n) => <label className="choice" key={n}><input type={x.type === 'one' ? 'radio' : 'checkbox'} name={test.id + i} checked={!!answers[test.id]?.[i]?.includes(n)} onChange={() => pick(test.id, i, n, x.type === 'many')} />{o}</label>)}
                    </fieldset>)}
                    <button onClick={() => confirm(t('Submit? You cannot change your answers after.', 'Entregar? Depois não pode alterar.')) && run(() => api.submit(c.id, test.id, answers[test.id] || []))}>{t('Submit test', 'Entregar teste')}</button>
                </>}
            </>}
        </article>)}
    </>
}