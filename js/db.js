/* Armazenamento local (IndexedDB). Nada sai do aparelho. */
(function (root) {
  'use strict';
  const DB_NAME = 'i2df-viagens', DB_VERSION = 1, SCHEMA = 1;
  const STORES = ['trips', 'drivers', 'vehicles', 'meta'];
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const rq = indexedDB.open(DB_NAME, DB_VERSION);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        const t = db.createObjectStore('trips', { keyPath: 'id' });
        t.createIndex('date', 'date'); t.createIndex('company', 'company');
        db.createObjectStore('drivers', { keyPath: 'id' });
        db.createObjectStore('vehicles', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    return dbp;
  }
  const wrap = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  async function store(name, mode) { const db = await open(); return db.transaction(name, mode).objectStore(name); }
  const getAll = async (n) => wrap((await store(n, 'readonly')).getAll());
  const get = async (n, id) => wrap((await store(n, 'readonly')).get(id));
  const put = async (n, v) => wrap((await store(n, 'readwrite')).put(v));
  const del = async (n, id) => wrap((await store(n, 'readwrite')).delete(id));

  async function replaceAll(data) { // transação única: tudo ou nada
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(['trips', 'drivers', 'vehicles'], 'readwrite');
      for (const n of ['trips', 'drivers', 'vehicles']) {
        const s = tx.objectStore(n); s.clear();
        (data[n] || []).forEach((x) => s.put(x));
      }
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  }
  async function putMany(name, arr) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(name, 'readwrite'); const s = tx.objectStore(name);
      arr.forEach((x) => s.put(x));
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
  async function delMany(name, ids) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(name, 'readwrite'); const s = tx.objectStore(name);
      ids.forEach((i) => s.delete(i));
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
  async function getMeta(key, dflt) { const r = await get('meta', key); return r ? r.value : dflt; }
  const setMeta = (key, value) => put('meta', { key, value });

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() :
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

  async function snapshot() {
    return { trips: await getAll('trips'), drivers: await getAll('drivers'), vehicles: await getAll('vehicles') };
  }
  async function wipeAll() { await replaceAll({ trips: [], drivers: [], vehicles: [] }); }

  root.DB = { open, getAll, get, put, del, replaceAll, putMany, delMany, getMeta, setMeta, uid, snapshot, wipeAll, SCHEMA };
})(self);
