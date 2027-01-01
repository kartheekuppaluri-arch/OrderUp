// Backup and restore for shared clubs. Free, and it does not depend on Supabase's own backups.
//
//   npm run backup                          copies everything into backups/, encrypted
//   npm run backup:check -- <file>          restores it into a throwaway database and compares
//   npm run backup:restore -- <file>        puts it into an EMPTY project that has our tables
//
// DATABASE_URL says which database (the local one when unset). BACKUP_PASSPHRASE locks the file:
// it holds names, email addresses and club records, and without the passphrase it is unreadable.
// Receipts and sponsor files are files, not rows: they go into a folder next to the backup, each one encrypted.
// For an online project they need SUPABASE_URL and SUPABASE_SECRET_KEY as well.
// Needs Docker with the local Supabase running, for its copy of the PostgreSQL tools.
import { spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const CONTAINER = 'supabase_db_OrderUp';
const LOCAL = 'postgresql://postgres:postgres@127.0.0.1:5432/postgres';
const MAGIC = Buffer.from('ORDERUP1');
const [action, file] = process.argv.slice(2);
const database = process.env.DATABASE_URL || LOCAL;

function stop(message) {
  console.error(message);
  process.exit(1);
}

/** Runs a PostgreSQL tool inside the local Supabase container. The address never reaches a log. */
function tool(name, args, input) {
  const done = spawnSync('docker', ['exec', '-i', CONTAINER, name, ...args], {
    input,
    maxBuffer: 1024 ** 3,
  });
  if (done.error) stop('Docker did not answer. Start it, then run "npx supabase start".');
  if (done.status !== 0) {
    stop(`${name} failed:\n${done.stderr.toString().replaceAll(/postgres(ql)?:\/\/\S+/g, '<database>')}`);
  }
  return done.stdout;
}
const query = (url, sql) => tool('psql', [url, '-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', sql]).toString().trim();

const passphrase = () => {
  const value = process.env.BACKUP_PASSPHRASE ?? '';
  if (value.length < 12) stop('Set BACKUP_PASSPHRASE to at least 12 characters, and keep it somewhere safe.');
  return value;
};

function lock(data) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', scryptSync(passphrase(), salt, 32), iv);
  const body = Buffer.concat([cipher.update(gzipSync(data)), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
}

function unlock(path) {
  const data = readFileSync(path);
  if (!data.subarray(0, 8).equals(MAGIC)) stop('That is not an ORDER UP backup.');
  const decipher = createDecipheriv('aes-256-gcm', scryptSync(passphrase(), data.subarray(8, 24), 32), data.subarray(24, 36));
  decipher.setAuthTag(data.subarray(36, 52));
  try {
    return gunzipSync(Buffer.concat([decipher.update(data.subarray(52)), decipher.final()]));
  } catch {
    return stop('The passphrase is wrong, or the file is damaged.');
  }
}

/** Where files are kept. The key never reaches a log. */
function storage() {
  let url = process.env.SUPABASE_URL;
  let key = process.env.SUPABASE_SECRET_KEY;
  if (!process.env.DATABASE_URL) {
    const told = spawnSync('npx supabase status -o json', { shell: true }).stdout.toString();
    const local = JSON.parse(told.slice(told.indexOf('{'), told.lastIndexOf('}') + 1));
    [url, key] = [local.API_URL, local.SECRET_KEY];
  }
  if (!url || !key) stop('There are files. Set SUPABASE_URL and SUPABASE_SECRET_KEY, so they are included.');
  return (path, options = {}) =>
    fetch(`${url}/storage/v1/object/${path}`, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers } });
}

const filesOf = (path) => path.replace(/\.backup$/, '.files');
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

async function saveFiles(path) {
  const names = query(database, "select bucket_id || '/' || name from storage.objects where bucket_id in ('receipts', 'sponsors') order by 1").split('\n').filter(Boolean);
  if (names.length === 0) return 0;
  const ask = storage();
  const folder = filesOf(path);
  mkdirSync(folder, { recursive: true });
  for (const [index, name] of names.entries()) {
    const reply = await ask(name);
    if (!reply.ok) stop(`A file could not be read (${reply.status}). This backup is incomplete.`);
    const body = Buffer.from(await reply.arrayBuffer());
    writeFileSync(`${folder}/${String(index + 1).padStart(6, '0')}`, lock(Buffer.concat([Buffer.from(`${name}\n`), body])));
  }
  return names.length;
}

/** Every file in the backup, one at a time: its name and its contents. */
function* filesIn(path) {
  const folder = filesOf(path);
  if (!existsSync(folder)) return;
  for (const file of readdirSync(folder).sort()) {
    const data = unlock(`${folder}/${file}`);
    const end = data.indexOf('\n');
    yield { name: data.subarray(0, end).toString(), body: data.subarray(end + 1) };
  }
}

/** The files that rows in the backup point at. */
const neededFiles = (dump) => {
  const inTable = (name, bucket) => {
    const table = dump.match(new RegExp(`^COPY public\\.${name} \\([\\s\\S]*?^\\\\\\.$`, 'm'))?.[0] ?? '';
    return (table.match(/(?:[0-9a-f-]{36}\/){2,3}[0-9a-f-]{36}\.(?:jpg|png|webp|pdf)/g) ?? []).map((path) => `${bucket}/${path}`);
  };
  return new Set([...inTable('expenses', 'receipts'), ...inTable('sponsor_files', 'sponsors')]);
};

/** Every table in the backup with its number of rows, counted from the file itself. */
function rowsIn(dump) {
  const counts = new Map();
  let table = null;
  for (const line of dump.split('\n')) {
    const start = line.match(/^COPY (\S+) \(/);
    if (start) {
      table = start[1];
      counts.set(table, 0);
    } else if (line === '\\.') table = null;
    else if (table) counts.set(table, counts.get(table) + 1);
  }
  return counts;
}

/** A fingerprint of everything in a table, whatever order its rows are stored in. */
const fingerprint = (url, table) =>
  query(url, `select count(*) || ' ' || md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from ${table} t`);

function load(url, dump) {
  // Our own checks and logging must not run again over history that already happened
  const script = `begin;\nset session_replication_role = replica;\n${dump}\ncommit;\n`;
  tool('psql', [url, '-Xq', '-v', 'ON_ERROR_STOP=1', '-f', '-'], script);
}

if (action === 'save') {
  passphrase();
  // People and clubs. Sign-ins in progress are left out: after a restore everyone signs in again
  const dump = tool('pg_dump', [
    database, '--data-only', '--no-owner',
    '-t', 'auth.users', '-t', 'auth.identities', '-t', 'public.*', '-t', 'private.*',
  ]).toString();
  const counts = rowsIn(dump);
  if (!counts.has('public.clubs')) stop('There are no clubs tables in that database.');
  mkdirSync('backups', { recursive: true });
  const path = `backups/orderup-${new Date().toISOString().replaceAll(':', '-').slice(0, 19)}.backup`;
  writeFileSync(path, lock(dump));
  const files = await saveFiles(path);
  console.log(`Saved ${path}: ${counts.get('public.clubs')} clubs, ${counts.get('auth.users')} people, ${counts.get('public.orders')} orders, ${files} files.`);
  console.log(`Now prove it can be restored: npm run backup:check -- ${path}`);
} else if (action === 'check' && file) {
  const dump = unlock(file).toString();
  const scratch = LOCAL.replace(/postgres$/, 'orderup_restore_check').replace('postgres:postgres', 'supabase_admin:postgres');
  const admin = LOCAL.replace('postgres:postgres', 'supabase_admin:postgres');
  query(admin, 'drop database if exists orderup_restore_check');
  query(admin, 'create database orderup_restore_check');
  try {
    // Empty tables as the migrations in this folder make them
    const schema = tool('pg_dump', [admin, '--schema-only', '-n', 'extensions', '-n', 'auth', '-n', 'public', '-n', 'private']).toString();
    tool('psql', [scratch, '-Xq', '-f', '-'], `drop schema if exists public;\n${schema}`);
    load(scratch, dump);
    let wrong = 0;
    const counts = rowsIn(dump);
    for (const [table, expected] of counts) {
      const restored = fingerprint(scratch, table);
      // The live database may have moved on since. Only the local one is compared row by row
      const source = process.env.BACKUP_COMPARE ? fingerprint(database, table) : null;
      const good = Number(restored.split(' ')[0]) === expected && (!source || source === restored);
      if (!good) wrong += 1;
      console.log(`${good ? 'same ' : 'WRONG'} ${table}: ${expected} rows`);
    }
    if (wrong > 0) stop(`${wrong} tables did not come back as they were. Do not rely on this backup.`);
    const needed = neededFiles(dump);
    let files = 0;
    for (const { name, body } of filesIn(file)) {
      if (body.length === 0) stop('A file in the backup is empty.');
      needed.delete(name);
      files += 1;
    }
    if (needed.size > 0) stop(`${needed.size} files that records point at are missing. Keep the .files folder next to the backup.`);
    console.log(`All ${counts.size} tables came back, and ${files} files can be opened.`);
  } finally {
    query(admin, 'drop database if exists orderup_restore_check');
  }
} else if (action === 'restore' && file) {
  if (!process.env.DATABASE_URL) stop('Set DATABASE_URL to the empty project to restore into.');
  const dump = unlock(file).toString();
  const files = existsSync(filesOf(file));
  if (!files && neededFiles(dump).size > 0) stop('The .files folder of this backup is missing.');
  const ask = files ? storage() : null;
  const found = query(database, 'select (select count(*) from auth.users) + (select count(*) from public.clubs)');
  if (found !== '0') stop('That project already holds people or clubs. A restore only goes into an empty one.');
  load(database, dump);
  for (const [table, expected] of rowsIn(dump)) {
    if (Number(query(database, `select count(*) from ${table}`)) !== expected) stop(`${table} is incomplete.`);
  }
  for (const { name, body } of filesIn(file)) {
    const reply = await ask(name, { method: 'POST', body, headers: { 'Content-Type': TYPES[name.split('.').pop()], 'x-upsert': 'true' } });
    if (!reply.ok) stop(`A file could not be put back (${reply.status}).`);
  }
  console.log('Restored. Everyone has to sign in again.');
} else {
  stop('Usage: npm run backup | npm run backup:check -- <file> | npm run backup:restore -- <file>');
}
