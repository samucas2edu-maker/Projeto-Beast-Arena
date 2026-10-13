// =============================================================
// Nomes usados e nunca declarados no código da tela (v0.47.2).
// A reforma da interface da v0.45 tirou da lista de Eventos o parágrafo `sub`, mas deixou a linha que escrevia nele
// quando a Caçada aos Soberanos está na lista: "sub is not defined" para quem já tinha vencido A Verdade (achado pelo
// dono do jogo na conta de teste da administração). Erro assim só aparece quando aquele pedaço roda, então esta
// conferência lê o código: os scripts do index.html dividem o mesmo escopo global (o que um declara no nível do
// arquivo vale para todos) e o resto tem que vir do navegador (os globais do próprio Node e a lista BROWSER).
// Usa o acorn que vem dentro do Node (precisa de --expose-internals; sem ele, responde { skip }):
//   node --expose-internals tools/nomes-soltos.js          → { files, free: [{ file, line, col, name }] }
//   node --expose-internals tools/nomes-soltos.js --stdin  → o mesmo para [{ file, code }] vindos da entrada
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let acorn = null;
try { acorn = require('internal/deps/acorn/acorn/dist/acorn'); } catch (e) { /* Node sem --expose-internals */ }

// do navegador e que o Node não tem: só os que a tela usa, para um nome que sobrou de uma reforma não passar por
// um do navegador (nome novo do navegador usado pela tela entra aqui)
const BROWSER = ['window', 'document', 'location', 'history', 'localStorage', 'sessionStorage', 'requestAnimationFrame',
  'cancelAnimationFrame', 'getComputedStyle', 'MutationObserver', 'IntersectionObserver', 'PaymentRequest'];
// do Node e que o navegador não tem
const NODE_ONLY = new Set(['process', 'Buffer', 'global', 'setImmediate', 'clearImmediate']);

function knownGlobals() {
  const s = new Set(BROWSER);
  for (let o = globalThis; o; o = Object.getPrototypeOf(o)) for (const k of Object.getOwnPropertyNames(o)) if (!NODE_ONLY.has(k)) s.add(k);
  return s;
}

class Scope {
  constructor(parent) { this.parent = parent; this.names = new Set(); }
  has(n) { for (let s = this; s; s = s.parent) if (s.names.has(n)) return true; return false; }
  add(list) { for (const n of list) this.names.add(n); }
}

const KEYS_SKIP = new Set(['type', 'start', 'end', 'loc', 'range', 'raw']);
function children(n, fn) {
  for (const k in n) {
    if (KEYS_SKIP.has(k)) continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === 'string') fn(x); }
    else if (v && typeof v.type === 'string') fn(v);
  }
}

// os nomes que um padrão declara (parâmetro, const { a, b: [c] } = ..., catch (e))
function patternNames(p, out = []) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') for (const q of p.properties) patternNames(q.type === 'RestElement' ? q.argument : q.value, out);
  else if (p.type === 'ArrayPattern') for (const q of p.elements) patternNames(q, out);
  else if (p.type === 'RestElement') patternNames(p.argument, out);
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out);
  return out;
}
// var (e function dentro de blocos, como o modo não estrito aceita) sobem até a função; sem entrar em funções e classes
function hoistVars(node, scope) {
  const visit = (n) => {
    if (n.type === 'FunctionDeclaration') { if (n.id) scope.names.add(n.id.name); return; }
    if (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'ClassDeclaration' || n.type === 'ClassExpression') return;
    if (n.type === 'VariableDeclaration' && n.kind === 'var') for (const d of n.declarations) scope.add(patternNames(d.id));
    children(n, visit);
  };
  children(node, visit);
}
// let, const, class e function de um bloco
function blockDecls(stmts, scope) {
  for (const s of stmts) {
    if (s.type === 'VariableDeclaration' && s.kind !== 'var') for (const d of s.declarations) scope.add(patternNames(d.id));
    else if ((s.type === 'ClassDeclaration' || s.type === 'FunctionDeclaration') && s.id) scope.names.add(s.id.name);
  }
}

function analyze(sources, extra) {
  if (!acorn) return { skip: 'o acorn do Node não abriu (rode com node --expose-internals)' };
  const parsed = sources.map((s) => ({ file: s.file, ast: acorn.parse(s.code, { ecmaVersion: 'latest', sourceType: 'script', locations: true }) }));
  const global = new Scope(null);
  global.add(knownGlobals());
  if (extra) global.add(extra);
  for (const { ast } of parsed) { blockDecls(ast.body, global); hoistVars(ast, global); }
  const free = [];
  let file = '';
  const ref = (id, scope) => { if (!scope.has(id.name)) free.push({ file, line: id.loc.start.line, col: id.loc.start.column + 1, name: id.name }); };
  // padrão que declara: os nomes não são referências, mas os valores padrão e as chaves calculadas são
  const declPattern = (p, scope) => {
    if (!p || p.type === 'Identifier') return;
    if (p.type === 'ObjectPattern') for (const q of p.properties) { if (q.type === 'RestElement') declPattern(q.argument, scope); else { if (q.computed) walk(q.key, scope); declPattern(q.value, scope); } }
    else if (p.type === 'ArrayPattern') for (const q of p.elements) declPattern(q, scope);
    else if (p.type === 'RestElement') declPattern(p.argument, scope);
    else if (p.type === 'AssignmentPattern') { declPattern(p.left, scope); walk(p.right, scope); }
  };
  // alvo de atribuição ({ a, b } = x, for (a of b)): aí os nomes são referências
  const target = (p, scope) => {
    if (!p) return;
    if (p.type === 'ObjectPattern') for (const q of p.properties) { if (q.type === 'RestElement') target(q.argument, scope); else { if (q.computed) walk(q.key, scope); target(q.value, scope); } }
    else if (p.type === 'ArrayPattern') for (const q of p.elements) target(q, scope);
    else if (p.type === 'RestElement') target(p.argument, scope);
    else if (p.type === 'AssignmentPattern') { target(p.left, scope); walk(p.right, scope); }
    else walk(p, scope);
  };
  const fn = (n, scope) => {
    const s = new Scope(scope);
    if (n.type === 'FunctionExpression' && n.id) s.names.add(n.id.name);
    if (n.type !== 'ArrowFunctionExpression') s.names.add('arguments');
    for (const p of n.params) s.add(patternNames(p));
    for (const p of n.params) declPattern(p, s);
    if (n.body.type === 'BlockStatement') { hoistVars(n.body, s); blockDecls(n.body.body, s); for (const x of n.body.body) walk(x, s); }
    else walk(n.body, s);
  };
  const walk = (n, scope) => {
    if (!n) return;
    switch (n.type) {
      case 'Identifier': ref(n, scope); return;
      case 'Program': for (const x of n.body) walk(x, scope); return;
      case 'BlockStatement': case 'StaticBlock': {
        const s = new Scope(scope);
        if (n.type === 'StaticBlock') hoistVars(n, s);
        blockDecls(n.body, s);
        for (const x of n.body) walk(x, s);
        return;
      }
      case 'SwitchStatement': {
        walk(n.discriminant, scope);
        const s = new Scope(scope);
        for (const c of n.cases) blockDecls(c.consequent, s);
        for (const c of n.cases) { walk(c.test, s); for (const x of c.consequent) walk(x, s); }
        return;
      }
      case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': {
        const s = new Scope(scope), head = n.type === 'ForStatement' ? n.init : n.left;
        if (head && head.type === 'VariableDeclaration' && head.kind !== 'var') for (const d of head.declarations) s.add(patternNames(d.id));
        if (n.type === 'ForStatement') { walk(n.init, s); walk(n.test, s); walk(n.update, s); }
        else { if (head.type === 'VariableDeclaration') walk(head, s); else target(head, s); walk(n.right, s); }
        walk(n.body, s);
        return;
      }
      case 'VariableDeclaration': for (const d of n.declarations) { declPattern(d.id, scope); walk(d.init, scope); } return;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': fn(n, scope); return;
      case 'ClassDeclaration': case 'ClassExpression': {
        walk(n.superClass, scope);
        const s = new Scope(scope);
        if (n.id) s.names.add(n.id.name);
        for (const m of n.body.body) {
          if (m.type === 'StaticBlock') { walk(m, s); continue; }
          if (m.computed) walk(m.key, s);
          walk(m.value, s);
        }
        return;
      }
      case 'CatchClause': { const s = new Scope(scope); s.add(patternNames(n.param)); declPattern(n.param, s); walk(n.body, s); return; }
      case 'MemberExpression': walk(n.object, scope); if (n.computed) walk(n.property, scope); return;
      case 'Property': if (n.computed) walk(n.key, scope); walk(n.value, scope); return;
      case 'LabeledStatement': walk(n.body, scope); return;
      case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': case 'PrivateIdentifier': return;
      // typeof de um nome que talvez não exista é a forma de perguntar se ele existe
      case 'UnaryExpression': if (n.operator === 'typeof' && n.argument.type === 'Identifier') return; walk(n.argument, scope); return;
      case 'AssignmentExpression': target(n.left, scope); walk(n.right, scope); return;
      case 'ObjectPattern': case 'ArrayPattern': case 'RestElement': case 'AssignmentPattern': target(n, scope); return;
      default: children(n, (x) => walk(x, scope));
    }
  };
  for (const p of parsed) { file = p.file; walk(p.ast, global); }
  return { files: parsed.length, free };
}

// os scripts da tela, na ordem do index.html
function clientSources() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => ({ file: m[1], code: fs.readFileSync(path.join(ROOT, m[1]), 'utf8') }));
}

module.exports = { analyze, clientSources, BROWSER };

if (require.main === module) {
  const out = process.argv.includes('--stdin') ? analyze(JSON.parse(fs.readFileSync(0, 'utf8'))) : analyze(clientSources());
  process.stdout.write(JSON.stringify(out));
}
