/** Tiny syntax colouring for the typing editor: one class per character, no parser. */
export type Tok = 'kw' | 'str' | 'type' | null

const words = (s: string) => new Set(s.split(' '))
const SQL_KW = words('select from where insert into values update set delete create table drop alter add join inner left right outer on group by order having limit offset and or not null as distinct union all in like between is exists case when then else end primary key foreign references default unique index grant revoke to with begin commit rollback')
const SQL_TYPE = words('int integer serial text varchar char boolean date timestamp numeric real float bigint')
const PY_KW = words('def class return if elif else for while in not and or is import from as with try except finally raise pass break continue lambda yield None True False async await')
const PY_TYPE = words('int str float bool list dict set tuple print len range self')
const CPP_KW = words('if else for while do return include using namespace class struct const auto new delete break continue switch case default true false nullptr template typename')
const CPP_TYPE = words('int long short char bool float double void string vector size_t std cout cin cerr endl map set unsigned')

/** Shell-like (git, gh, terminal): the program name is the keyword, -x / --long are the "types". */
function shell(text: string, out: Tok[]) {
  let first = true
  for (const m of text.matchAll(/"[^"]*"|'[^']*'|\S+|\s+/g)) {
    const w = m[0]
    let tok: Tok = null
    if (/^["']/.test(w)) tok = 'str'
    else if (/^\s/.test(w)) tok = null
    else if (first) tok = 'kw'
    else if (/^--?[A-Za-z]/.test(w)) tok = 'type'
    if (/^(\||&&|;|\|\|)$/.test(w)) first = true
    else if (!/^\s/.test(w)) first = false
    out.fill(tok, m.index, m.index + w.length)
  }
}

export function highlight(text: string, language: string): Tok[] {
  const out: Tok[] = Array(text.length).fill(null)
  if (language === 'git' || language === 'terminal') {
    shell(text, out)
    return out
  }
  const [kw, type, ci] =
    language === 'sql' ? [SQL_KW, SQL_TYPE, true] : language === 'python' ? [PY_KW, PY_TYPE, false] : [CPP_KW, CPP_TYPE, false]
  for (const m of text.matchAll(/"(?:[^"\\n]|\.)*"|'(?:[^'\\n]|\.)*'|#include|[A-Za-z_]\w*/g)) {
    const w = m[0]
    const key = ci ? w.toLowerCase() : w
    const tok: Tok = w[0] === '"' || w[0] === "'" ? 'str' : w === '#include' || kw.has(key) ? 'kw' : type.has(key) ? 'type' : null
    out.fill(tok, m.index, m.index + w.length)
  }
  return out
}

/** File tab name for a language slug. */
export const FILE_NAMES: Record<string, string> = {
  git: 'git.sh',
  terminal: 'commands.sh',
  sql: 'query.sql',
  python: 'script.py',
  cpp: 'main.cpp',
}
export const fileName = (language: string) => FILE_NAMES[language] ?? 'code.txt'
