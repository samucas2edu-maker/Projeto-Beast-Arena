'use strict';
// =============================================================
// Cópias de segurança do banco (SQLite "VACUUM INTO": cópia
// consistente mesmo com o servidor rodando). Uma por dia, guardando
// as mais recentes (BACKUP_KEEP, padrão 7). Banco em memória: nada.
// Para restaurar: desligue o servidor e copie o arquivo da cópia
// por cima de data/beast-arena.db (apague os arquivos -wal e -shm).
// =============================================================

const fs = require('fs');
const path = require('path');

const PREFIX = 'beast-arena-';
const stamp = (t) => new Date(t).toISOString().slice(0, 16).replace('T', '-').replace(':', '');

// copia o banco agora para um arquivo novo; devolve o caminho
function backupTo(db, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) throw new Error('Arquivo já existe: ' + file);
  db.raw.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'");
  return file;
}

function createBackups(db, { dir, keep = 7, everyHours = 24 } = {}) {
  const list = () => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(PREFIX) && f.endsWith('.db')).sort() : []);
  function prune() {
    const files = list();
    for (const f of files.slice(0, Math.max(0, files.length - keep))) {
      try { fs.unlinkSync(path.join(dir, f)); } catch (e) { console.error('[cópia] apagar ' + f, e.message); }
    }
  }
  return {
    // faz uma cópia se a última tiver mais de "everyHours" horas
    maybe(now = Date.now()) {
      const files = list();
      const last = files.length ? fs.statSync(path.join(dir, files[files.length - 1])).mtimeMs : 0;
      if (now - last < everyHours * 3600e3) return null;
      const file = backupTo(db, path.join(dir, PREFIX + stamp(now) + '.db'));
      prune();
      return file;
    },
    now() { const f = backupTo(db, path.join(dir, PREFIX + stamp(Date.now()) + '-' + Date.now() % 1000 + '.db')); prune(); return f; },
    list,
    dir,
  };
}

module.exports = { createBackups, backupTo };
