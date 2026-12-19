/* I2DF Viagens — interface. Todos os dados ficam no aparelho (IndexedDB). */
(function () {
  'use strict';
  const C = Core, D = DB;
  const APP_VERSION = '1.0.0';
  const LOGO_URL = 'https://www.i2df.com.br/wp-content/uploads/2020/08/cropped-logo_preto_512x.png';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICON = {
    plus: '<path d="M12 5v14M5 12h14"/>', list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    week: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h3"/>',
    month: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2M14 17h2"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/>',
    car: '<path d="M5 16.5V12l1.7-4.4A2 2 0 0 1 8.6 6.3h6.8a2 2 0 0 1 1.9 1.3L19 12v4.5M5 12h14M5 16.5h14M5 16.5V19h2.5v-2.5M19 16.5V19h-2.5v-2.5"/><circle cx="8.5" cy="14.2" r=".6"/><circle cx="15.5" cy="14.2" r=".6"/>',
    backup: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', warn: '<path d="M12 4 3 19h18L12 4zM12 10v4M12 16.8v.2"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    share: '<circle cx="6" cy="12" r="2.4"/><circle cx="17.5" cy="6" r="2.4"/><circle cx="17.5" cy="18" r="2.4"/><path d="m8.1 10.8 7.3-3.6M8.1 13.2l7.3 3.6"/>',
    left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', file: '<path d="M7 3.5h7l4 4V20.5H7zM14 3.5v4h4M9.5 13h5M9.5 16.5h5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>', trash: '<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24">${ICON[n] || ''}</svg>`;

  /* ---------- estado ---------- */
  const S = { trips: [], drivers: [], vehicles: [], settings: {}, dById: {}, vById: {} };
  async function load() {
    [S.trips, S.drivers, S.vehicles] = await Promise.all([D.getAll('trips'), D.getAll('drivers'), D.getAll('vehicles')]);
    S.settings = await D.getMeta('settings', {});
    S.dById = Object.fromEntries(S.drivers.map((x) => [x.id, x]));
    S.vById = Object.fromEntries(S.vehicles.map((x) => [x.id, x]));
  }
  const saveSettings = (patch) => { Object.assign(S.settings, patch); return D.setMeta('settings', S.settings); };
  const dName = (id) => S.dById[id]?.name || '(motorista removido)';
  const vLabel = (id) => C.vehicleLabel(S.vById[id]) || '(veículo removido)';
  const isComplete = (t) => C.validateTrip(t, 'export').errors.length === 0;

  /* ---------- UI utilitários ---------- */
  let toastT;
  function toast(msg, kind = '') {
    const el = $('#toast'); el.textContent = msg; el.className = 'show ' + kind;
    clearTimeout(toastT); toastT = setTimeout(() => (el.className = ''), 2600);
  }
  const ov = $('#overlay');
  function sheet(html, { center = false, onMount, onClose } = {}) {
    ov.innerHTML = `<div class="sheet ${center ? 'center' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    ov.hidden = false; ov._onClose = onClose;
    ov.onclick = (e) => { if (e.target === ov) closeSheet(); };
    $$('[data-close]', ov).forEach((b) => (b.onclick = closeSheet));
    onMount && onMount($('.sheet', ov));
    return $('.sheet', ov);
  }
  function closeSheet() { ov.hidden = true; ov.innerHTML = ''; const f = ov._onClose; ov._onClose = null; f && f(); }
  function confirmDialog({ title, msg, ok = 'Confirmar', cancel = 'Cancelar', danger = false }) {
    return new Promise((res) => {
      sheet(`<h2>${esc(title)}</h2><div class="stack small">${msg}</div>
        <div class="actions"><button class="btn ${danger ? 'danger' : ''}" data-ok>${esc(ok)}</button><button class="btn soft" data-close>${esc(cancel)}</button></div>`,
        { center: true, onClose: () => res(false), onMount: (el) => { $('[data-ok]', el).onclick = () => { ov._onClose = null; closeSheet(); res(true); }; } });
    });
  }
  function openMenu() {
    const items = [['#/trip/new', 'plus', 'Nova viagem'], ['#/history', 'list', 'Histórico'], ['#/closing/weekly', 'week', 'Fechamento semanal'], ['#/closing/monthly', 'month', 'Fechamento mensal'],
      ['#/drivers', 'user', 'Motoristas'], ['#/vehicles', 'car', 'Veículos'], ['#/backup', 'backup', 'Backup e restauração'], ['#/settings', 'gear', 'Configurações']];
    sheet(`<h2>Menu</h2><nav class="menu">${items.map((i) => `<a href="${i[0]}" data-close>${svg(i[1])}${i[2]}</a>`).join('')}</nav>`);
  }
  const fmtDT = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); } catch (_) { return iso; } };
  const sortTrips = (a) => a.slice().sort((x, y) => -C.cmpTrips(x, y));

  /* ---------- identidade visual ---------- */
  function renderBrand() {
    const b = $('#brand');
    const wm = '<span class="wm">i2DF<small>Transporte Executivo</small></span>';
    const src = S.settings.logo || (S.settings.remoteLogo !== false ? LOGO_URL : '');
    if (!src) { b.innerHTML = wm; return; }
    b.innerHTML = `<img alt="I2DF" src="${esc(src)}">`;
    $('img', b).onerror = () => { b.innerHTML = wm; };
  }

  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  /* ---------- roteador ---------- */
  const routes = [];
  const route = (re, fn, title, tab) => routes.push({ re, fn, title, tab });
  async function render() {
    const hash = location.hash.replace(/^#/, '') || '/home';
    const [path, qs] = hash.split('?');
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    const r = routes.find((x) => x.re.test(path)) || routes[0];
    const m = r.re.exec(path) || [];
    closeSheet();
    $('#title').textContent = typeof r.title === 'function' ? r.title(m) : r.title;
    $$('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === r.tab));
    const view = $('#view'); view.innerHTML = '';
    try { await r.fn(view, m, q); } catch (e) { console.error(e); view.innerHTML = `<div class="card"><b>Ocorreu um erro.</b><p class="small">${esc(e.message)}</p></div>`; }
    window.scrollTo(0, 0);
  }

  /* ---------- INÍCIO ---------- */
  route(/^\/home$/, async (v) => {
    const today = C.todayISO(), wk = C.weekRange(today);
    const tToday = S.trips.filter((t) => t.date === today);
    const tWeek = S.trips.filter((t) => t.date >= wk.start && t.date <= wk.end);
    const km = (a) => a.reduce((s, t) => s + Math.max(0, C.kmTotal(t) ?? 0), 0);
    const incomplete = S.trips.filter((t) => !isComplete(t)).length;
    const lastB = S.settings.lastBackupAt;
    const days = lastB ? Math.floor((Date.now() - new Date(lastB)) / 864e5) : null;
    let banners = '';
    if (!S.drivers.length || !S.vehicles.length) banners += `<a class="banner w" href="${S.drivers.length ? '#/vehicles' : '#/drivers'}">${svg('warn')}<div><b>Primeiro uso</b>Cadastre ${!S.drivers.length ? 'o motorista' : ''}${!S.drivers.length && !S.vehicles.length ? ' e ' : ''}${!S.vehicles.length ? 'o veículo' : ''} para começar a registrar viagens.</div></a>`;
    if (incomplete) banners += `<a class="banner e" href="#/history?inc=1">${svg('warn')}<div><b>${incomplete} viagem(ns) incompleta(s)</b>Complete a chegada para poder fechar o período.</div></a>`;
    if (S.trips.length && (days === null || days >= 7)) banners += `<a class="banner w" href="#/backup">${svg('backup')}<div><b>Faça um backup</b>${days === null ? 'Você ainda não fez backup.' : `Último backup há ${days} dias.`}</div></a>`;
    const tiles = [['#/history', 'list', 'Histórico', `${S.trips.length} registros`], ['#/closing/weekly', 'week', 'Fechamento semanal', 'Conferir e gerar Excel'], ['#/closing/monthly', 'month', 'Fechamento mensal', 'Conferir e gerar Excel'],
      ['#/drivers', 'user', 'Motoristas', `${S.drivers.filter((d) => d.active !== false).length} ativo(s)`], ['#/vehicles', 'car', 'Veículos', `${S.vehicles.filter((d) => d.active !== false).length} ativo(s)`],
      ['#/backup', 'backup', 'Backup', lastB ? 'Último: ' + new Date(lastB).toLocaleDateString('pt-BR') : 'Ainda não feito'], ['#/settings', 'gear', 'Configurações', 'Logo, dados, app']];
    v.innerHTML = `${banners}
      <section class="hero"><div class="small" style="opacity:.7">${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</div>
        <div class="big">Registrar viagem</div><a class="btn" href="#/trip/new">${svg('plus')} Nova viagem</a></section>
      <div class="stats"><div class="stat"><b>${tToday.length}</b><span>viagens hoje</span></div><div class="stat"><b>${km(tToday).toLocaleString('pt-BR')}</b><span>km hoje</span></div><div class="stat"><b>${tWeek.length}</b><span>na semana</span></div></div>
      <div class="tiles">${tiles.map((t) => `<a class="tile" href="${t[0]}">${svg(t[1])}<span>${t[2]}<small>${esc(t[3])}</small></span></a>`).join('')}</div>`;
  }, 'Início', 'home');

  /* ---------- NOVA / EDITAR VIAGEM ---------- */
  const fieldRow = (f, label, inner, hint = '') => `<div class="field" data-field="${f}"><label>${label}</label>${inner}<div class="hint">${hint}</div><div class="msg" hidden></div></div>`;
  async function tripForm(v, m, q) {
    const editing = m[1] ? S.trips.find((t) => t.id === m[1]) : null;
    if (m[1] && !editing) { v.innerHTML = '<div class="empty">Viagem não encontrada.</div>'; return; }
    const lastDriver = S.settings.lastDriverId && S.dById[S.settings.lastDriverId] ? S.settings.lastDriverId : (S.drivers.filter((d) => d.active !== false).length === 1 ? S.drivers.find((d) => d.active !== false).id : '');
    const lastVeh = S.settings.lastVehicleId && S.vById[S.settings.lastVehicleId] ? S.settings.lastVehicleId : (S.vehicles.filter((d) => d.active !== false).length === 1 ? S.vehicles.find((d) => d.active !== false).id : '');
    const t = editing ? { ...editing } : { id: null, company: q.company || S.settings.lastCompany || '', driverId: lastDriver, vehicleId: lastVeh, date: C.todayISO(), patient: '', destination: '', depTime: '', kmOut: '', arrTime: '', kmIn: '', kmHome: '', notes: '' };
    ['kmOut', 'kmIn', 'kmHome'].forEach((k) => { if (t[k] === null || t[k] === undefined) t[k] = ''; else t[k] = String(t[k]); });
    t.notes = t.notes || '';
    const lab = (x) => x.name || C.vehicleLabel(x);
    const active = (arr, cur) => arr.filter((x) => x.active !== false || x.id === cur).sort((a, b) => lab(a).localeCompare(lab(b), 'pt-BR'));
    const patients = [...new Set(S.trips.map((x) => x.patient).filter(Boolean))].sort();
    const dests = [...new Set(S.trips.map((x) => x.destination).filter(Boolean))].sort();
    let step = 1;
    const opt = (arr, cur, lab) => `<option value="">Selecione…</option>${arr.map((x) => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(lab(x))}</option>`).join('')}`;

    v.innerHTML = `
      <div class="steps" id="steps"><button data-s="1">1 · Viagem</button><button data-s="2">2 · Saída</button><button data-s="3">3 · Chegada</button></div>
      <form id="f" novalidate autocomplete="off">
      <section data-step="1" class="card">
        ${fieldRow('company', 'Empresa', `<div class="seg" id="seg">${C.COMPANIES.map((c) => `<button type="button" data-c="${c}" class="${t.company === c ? 'on' : ''}">${c}</button>`).join('')}</div>`)}
        ${fieldRow('date', 'Data', `<input type="date" data-f="date" value="${t.date}">`)}
        ${fieldRow('driverId', 'Motorista', `<select data-f="driverId">${opt(active(S.drivers, t.driverId), t.driverId, (x) => x.name)}</select>`, S.drivers.length ? '' : '<a href="#/drivers">Cadastrar motorista</a>')}
        ${fieldRow('vehicleId', 'Veículo', `<select data-f="vehicleId">${opt(active(S.vehicles, t.vehicleId), t.vehicleId, C.vehicleLabel)}</select>`, S.vehicles.length ? '' : '<a href="#/vehicles">Cadastrar veículo</a>')}
      </section>
      <section data-step="2" class="card" hidden>
        ${fieldRow('patient', 'Nome do Paciente', `<input data-f="patient" list="dl-p" value="${esc(t.patient)}" autocapitalize="words">`)}
        ${fieldRow('destination', 'Destino', `<input data-f="destination" list="dl-d" value="${esc(t.destination)}" autocapitalize="sentences">`)}
        ${fieldRow('depTime', 'Hora Saída', `<div class="inline"><input type="time" data-f="depTime" value="${t.depTime}"><button type="button" class="btn soft" data-now="depTime">Agora</button></div>`)}
        ${fieldRow('kmOut', 'Km Saída', `<input data-f="kmOut" inputmode="numeric" value="${esc(t.kmOut)}">`, '<span id="kmhint"></span>')}
        <datalist id="dl-p">${patients.map((p) => `<option value="${esc(p)}">`).join('')}</datalist><datalist id="dl-d">${dests.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      </section>
      <section data-step="3" class="card" hidden>
        ${fieldRow('arrTime', 'Hora Chegada', `<div class="inline"><input type="time" data-f="arrTime" value="${t.arrTime}"><button type="button" class="btn soft" data-now="arrTime">Agora</button></div>`)}
        ${fieldRow('kmIn', 'Km Chegada', `<input data-f="kmIn" inputmode="numeric" value="${esc(t.kmIn)}">`)}
        <div class="result" id="res"></div>
        ${fieldRow('kmHome', 'Km Casa (opcional)', `<input data-f="kmHome" inputmode="numeric" value="${esc(t.kmHome)}">`)}
        ${fieldRow('notes', 'Observações (opcional)', `<textarea data-f="notes">${esc(t.notes)}</textarea>`)}
        <div id="warns"></div>
      </section>
      <div class="stack" style="margin-top:4px">
        <button type="button" class="btn" id="next">Continuar</button>
        <button type="button" class="btn sec" id="back" hidden>Voltar</button>
        ${editing ? `<button type="button" class="btn danger-o" id="del">${svg('trash')} Excluir viagem</button>` : ''}
      </div></form>`;

    const fieldEl = (f) => $(`[data-field="${f}"]`, v);
    const setErr = (f, msg) => { const el = fieldEl(f); if (!el) return; el.classList.toggle('err', !!msg); const m2 = $('.msg', el); m2.hidden = !msg; m2.textContent = msg || ''; };
    const clearErr = () => $$('[data-field]', v).forEach((el) => { el.classList.remove('err'); $('.msg', el).hidden = true; });
    const stepOf = { company: 1, date: 1, driverId: 1, vehicleId: 1, patient: 2, destination: 2, depTime: 2, kmOut: 2, arrTime: 3, kmIn: 3, kmHome: 3 };

    function updateResult() {
      const km = C.kmTotal(t), d = C.durMin(t);
      $('#res').innerHTML = `<div class="${km !== null && km < 0 ? 'neg' : ''}"><b>${km === null ? '—' : km.toLocaleString('pt-BR') + ' km'}</b><span>Km Total</span></div><div class="${d !== null && d < 0 ? 'neg' : ''}"><b>${C.fmtDur(d)}</b><span>Tempo Total</span></div>`;
      const w = C.validateTrip(t, 'save'); $('#warns').innerHTML = w.warnings.map((x) => `<div class="banner w">${svg('warn')}<div>${esc(x)}</div></div>`).join('');
      const full = C.validateTrip(t, 'export').errors.length === 0;
      if (step === 3) $('#next').textContent = editing ? 'Atualizar viagem' : full ? 'Salvar viagem' : 'Salvar (chegada pendente)';
    }
    function updateKmHint() {
      const el = $('#kmhint'); if (!el) return;
      const last = S.trips.filter((x) => x.vehicleId === t.vehicleId && x.id !== t.id && C.isInt(x.kmIn)).sort((a, b) => -C.cmpTrips(a, b))[0];
      el.innerHTML = last ? `Último Km de chegada deste veículo: <b>${Number(last.kmIn).toLocaleString('pt-BR')}</b> <button type="button" class="chip" id="usekm">Usar</button>` : '';
      const b = $('#usekm'); if (b) b.onclick = () => { t.kmOut = String(last.kmIn); $('[data-f=kmOut]', v).value = t.kmOut; updateResult(); };
    }
    function show(n) {
      step = n;
      $$('[data-step]', v).forEach((s) => (s.hidden = +s.dataset.step !== n));
      $$('#steps button', v).forEach((b) => { const k = +b.dataset.s; b.className = k === n ? 'on' : k < n ? 'done' : ''; });
      $('#back').hidden = n === 1; $('#next').textContent = n === 3 ? 'Salvar viagem' : 'Continuar';
      updateResult(); updateKmHint(); window.scrollTo(0, 0);
    }
    function checkStep(n, level = 'save') {
      const errs = C.validateTrip(t, level).errors.filter((e) => stepOf[e.field] === n);
      clearErr(); errs.forEach((e) => setErr(e.field, e.msg));
      return errs.length === 0;
    }
    $('#steps', v).onclick = (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.s); };
    $('#back').onclick = () => show(step - 1);
    $$('[data-c]', v).forEach((b) => (b.onclick = () => { t.company = b.dataset.c; $$('[data-c]', v).forEach((x) => x.classList.toggle('on', x === b)); setErr('company', ''); }));
    $$('[data-f]', v).forEach((el) => el.addEventListener('input', () => {
      if (['kmOut', 'kmIn', 'kmHome'].includes(el.dataset.f)) el.value = el.value.replace(/\D/g, '');
      t[el.dataset.f] = el.value; setErr(el.dataset.f, ''); updateResult(); if (el.dataset.f === 'vehicleId') updateKmHint();
    }));
    $$('[data-now]', v).forEach((b) => (b.onclick = () => { const f = b.dataset.now; t[f] = C.nowHM(); $(`[data-f=${f}]`, v).value = t[f]; updateResult(); }));
    if (editing) $('#del').onclick = async () => { if (await deleteTrip(editing)) location.hash = '#/history'; };

    $('#next').onclick = async () => {
      if (step < 3) { if (checkStep(step)) show(step + 1); return; }
      const res = C.validateTrip(t, 'save'); clearErr();
      if (res.errors.length) { res.errors.forEach((e) => setErr(e.field, e.msg)); show(Math.min(...res.errors.map((e) => stepOf[e.field] || 1))); toast('Corrija os campos destacados', 'err'); return; }
      const dup = S.trips.find((x) => x.id !== t.id && x.company === t.company && x.date === t.date && x.depTime === t.depTime && x.patient.trim().toLowerCase() === t.patient.trim().toLowerCase());
      if (dup && !(await confirmDialog({ title: 'Possível duplicidade', msg: `<p>Já existe uma viagem de <b>${esc(dup.patient)}</b> em ${C.fmtDate(dup.date)} às ${dup.depTime} nesta empresa.</p><p>Deseja salvar mesmo assim?</p>`, ok: 'Salvar mesmo assim' }))) return;
      const now = new Date().toISOString();
      const rec = { id: t.id || D.uid(), company: t.company, driverId: t.driverId, vehicleId: t.vehicleId, date: t.date, patient: t.patient.trim(), destination: t.destination.trim(),
        depTime: t.depTime, kmOut: Number(t.kmOut), arrTime: t.arrTime || '', kmIn: t.kmIn === '' ? '' : Number(t.kmIn), kmHome: t.kmHome === '' ? null : Number(t.kmHome), notes: t.notes.trim(),
        createdAt: editing?.createdAt || now, updatedAt: now };
      if (editing && editing.demo) rec.demo = true;
      await D.put('trips', rec);
      await saveSettings({ lastCompany: rec.company, lastDriverId: rec.driverId, lastVehicleId: rec.vehicleId });
      await load();
      const done = isComplete(rec);
      sheet(`<div class="check">${svg('check')}</div><h2 style="text-align:center">${editing ? 'Viagem atualizada' : 'Viagem salva'}</h2>
        <p class="muted small" style="text-align:center">${esc(rec.patient)} · ${rec.company} · ${C.fmtDate(rec.date)}${done ? `<br>${C.kmTotal(rec)} km · ${C.fmtDur(C.durMin(rec))}` : '<br><b style="color:var(--warn)">Chegada pendente — complete depois no Histórico.</b>'}</p>
        <div class="actions"><button class="btn" id="again">Nova viagem</button><button class="btn soft" id="tohist">Ver histórico</button></div>`, { center: true,
        onMount: (el) => { $('#again', el).onclick = () => go('#/trip/new?company=' + rec.company); $('#tohist', el).onclick = () => go('#/history'); } });
    };
    show(1);
  }
  route(/^\/trip\/new$/, (v, m, q) => tripForm(v, [], q), 'Nova viagem', 'trip');
  route(/^\/trip\/([^/]+)\/edit$/, (v, m, q) => tripForm(v, m, q), 'Editar viagem', 'history');

  async function deleteTrip(t) {
    const ok = await confirmDialog({ title: 'Excluir viagem?', danger: true, ok: 'Excluir',
      msg: `<p>Esta ação não pode ser desfeita.</p><p><b>${esc(t.patient)}</b><br>${C.fmtDate(t.date)} · ${esc(t.destination)} · ${t.company}</p>` });
    if (!ok) return false;
    await D.del('trips', t.id); await load(); toast('Viagem excluída', 'ok'); return true;
  }

  /* ---------- HISTÓRICO ---------- */
  const H = { q: '', from: '', to: '', company: '', driver: '', vehicle: '', inc: false, limit: 60 };
  function tripCard(t) {
    const done = isComplete(t), km = C.kmTotal(t), d = C.durMin(t);
    return `<button class="item" data-id="${t.id}"><div class="row between"><span class="t">${esc(t.patient)}</span><span class="badge">${t.company}</span></div>
      <div class="s">${esc(t.destination)}</div>
      <div class="m"><span>${C.fmtDate(t.date)} · ${t.depTime || '--:--'}${t.arrTime ? '–' + t.arrTime : ''}</span>
      ${done ? `<span><b>${km} km</b> · ${C.fmtDur(d)}</span>` : '<span class="badge w">Incompleta</span>'}</div></button>`;
  }
  function openDetail(t, after) {
    const km = C.kmTotal(t), d = C.durMin(t);
    const row = (k, val) => `<dt>${k}</dt><dd>${val === '' || val === null || val === undefined ? '—' : esc(val)}</dd>`;
    sheet(`<div class="row between"><h2 style="margin:0">Detalhes da viagem</h2><span class="badge">${t.company}</span></div>
      ${isComplete(t) ? '' : '<div class="banner w" style="margin-top:10px">' + svg('warn') + '<div>Viagem incompleta — falta preencher campos obrigatórios.</div></div>'}
      <dl class="kv" style="margin-top:14px">${row('Data', C.fmtDate(t.date))}${row('Paciente', t.patient)}${row('Destino', t.destination)}${row('Hora Saída', t.depTime)}${row('Km Saída', t.kmOut)}
        ${row('Hora Chegada', t.arrTime)}${row('Km Chegada', t.kmIn)}${row('Km Total', km === null ? '' : km + ' km')}${row('Tempo Total', d === null ? '' : C.fmtDur(d))}${row('Km Casa', t.kmHome)}
        ${row('Carro Utilizado', vLabel(t.vehicleId))}${row('Motorista', dName(t.driverId))}${row('Observações', t.notes)}${row('ID', t.id.slice(0, 8))}</dl>
      <div class="actions"><button class="btn" id="d-edit">${svg('edit')} Editar</button><button class="btn danger-o" id="d-del">${svg('trash')} Excluir</button><button class="btn soft" data-close>Fechar</button></div>`,
      { onMount: (el) => {
        $('#d-edit', el).onclick = () => { closeSheet(); location.hash = `#/trip/${t.id}/edit`; };
        $('#d-del', el).onclick = async () => { closeSheet(); if (await deleteTrip(t)) after && after(); };
      } });
  }
  function filterTrips() {
    const q = H.q.trim().toLowerCase();
    return S.trips.filter((t) => (!q || t.patient.toLowerCase().includes(q)) && (!H.from || t.date >= H.from) && (!H.to || t.date <= H.to) && (!H.company || t.company === H.company) &&
      (!H.driver || t.driverId === H.driver) && (!H.vehicle || t.vehicleId === H.vehicle) && (!H.inc || !isComplete(t)));
  }
  route(/^\/history$/, async (v, m, q) => {
    if (q.inc) { H.inc = true; }
    const nf = () => [H.from, H.to, H.company, H.driver, H.vehicle, H.inc].filter(Boolean).length;
    v.innerHTML = `<div class="field"><input id="q" type="search" placeholder="Pesquisar nome do paciente" value="${esc(H.q)}"></div>
      <div class="row wrap" style="margin-bottom:12px"><button class="chip ${nf() ? 'on' : ''}" id="tf">Filtros${nf() ? ' (' + nf() + ')' : ''}</button>
        ${nf() ? '<button class="chip" id="clr">Limpar filtros</button>' : ''}<span class="grow"></span></div>
      <div id="filters" class="card" hidden>
        <div class="row"><div class="field grow"><label>De</label><input type="date" id="f-from" value="${H.from}"></div><div class="field grow"><label>Até</label><input type="date" id="f-to" value="${H.to}"></div></div>
        <div class="field"><label>Empresa</label><select id="f-co"><option value="">Todas</option>${C.COMPANIES.map((c) => `<option ${H.company === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Motorista</label><select id="f-dr"><option value="">Todos</option>${S.drivers.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((d) => `<option value="${d.id}" ${H.driver === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Veículo</label><select id="f-ve"><option value="">Todos</option>${S.vehicles.slice().sort((a, b) => C.vehicleLabel(a).localeCompare(C.vehicleLabel(b), 'pt-BR')).map((d) => `<option value="${d.id}" ${H.vehicle === d.id ? 'selected' : ''}>${esc(C.vehicleLabel(d))}</option>`).join('')}</select></div>
        <label class="row" style="font-weight:600"><input type="checkbox" id="f-inc" style="width:26px;min-height:26px" ${H.inc ? 'checked' : ''}> Somente incompletas</label></div>
      <div id="sum" class="muted small" style="margin:0 2px 10px"></div><div id="list"></div>`;
    const draw = () => {
      const all = sortTrips(filterTrips()), shown = all.slice(0, H.limit);
      const km = all.reduce((s, t) => s + Math.max(0, C.kmTotal(t) ?? 0), 0);
      $('#sum').textContent = `${all.length} viagem(ns) · ${km.toLocaleString('pt-BR')} km`;
      $('#list').innerHTML = all.length ? shown.map(tripCard).join('') + (all.length > shown.length ? '<button class="btn soft" id="more">Mostrar mais</button>' : '')
        : `<div class="empty">${S.trips.length ? 'Nenhuma viagem com estes filtros.' : 'Nenhuma viagem registrada ainda.'}</div>`;
      $$('.item', v).forEach((b) => (b.onclick = () => openDetail(S.trips.find((t) => t.id === b.dataset.id), draw)));
      const more = $('#more'); if (more) more.onclick = () => { H.limit += 60; draw(); };
    };
    $('#q').oninput = (e) => { H.q = e.target.value; H.limit = 60; draw(); };
    $('#tf').onclick = () => { const f = $('#filters'); f.hidden = !f.hidden; };
    const bind = (id, key, ev = 'input') => { $(id).addEventListener(ev, (e) => { H[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; H.limit = 60; draw(); }); };
    bind('#f-from', 'from'); bind('#f-to', 'to'); bind('#f-co', 'company'); bind('#f-dr', 'driver'); bind('#f-ve', 'vehicle'); bind('#f-inc', 'inc', 'change');
    const clr = $('#clr'); if (clr) clr.onclick = () => { Object.assign(H, { q: '', from: '', to: '', company: '', driver: '', vehicle: '', inc: false }); location.hash = '#/history'; render(); };
    if (nf() && q.inc) $('#filters').hidden = false;
    draw();
  }, 'Histórico', 'history');

  /* ---------- FECHAMENTOS ---------- */
  const CL = { weekly: { anchor: C.todayISO(), driver: '' }, monthly: { month: C.todayISO().slice(0, 7), driver: '' } };
  let lastFile = null;
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function periodInfo(mode) {
    if (mode === 'weekly') {
      const r = C.weekRange(CL.weekly.anchor);
      return { ...r, label: `${C.fmtDate(r.start).slice(0, 5)} a ${C.fmtDate(r.end).slice(0, 5)}`, sub: `Semana de segunda a domingo · ${r.start.slice(0, 4)}`, file: `Semanal_${r.start}_a_${r.end}` };
    }
    const r = C.monthRange(CL.monthly.month); const [y, mm] = CL.monthly.month.split('-');
    return { ...r, label: `${MONTHS[+mm - 1][0].toUpperCase() + MONTHS[+mm - 1].slice(1)} de ${y}`, sub: `${C.fmtDate(r.start)} a ${C.fmtDate(r.end)}`, file: `Mensal_${CL.monthly.month}` };
  }
  async function closingView(v, mode) {
    const cfg = CL[mode]; lastFile = null;
    const draw = () => {
      const p = periodInfo(mode);
      const trips = S.trips.filter((t) => t.date >= p.start && t.date <= p.end && (!cfg.driver || t.driverId === cfg.driver));
      const rv = C.reviewPeriod(trips, S.vById, S.dById, C.SLOT_LIMIT_HINT);
      const blocked = rv.issues.length > 0 || rv.total.count === 0;
      v.innerHTML = `<div class="period"><button class="icon-btn" id="prev" aria-label="Anterior">${svg('left')}</button>
          <div class="lbl">${esc(p.label)}<small>${esc(p.sub)}</small></div><button class="icon-btn" id="nextp" aria-label="Próximo">${svg('right')}</button></div>
        ${mode === 'weekly' ? `<div class="field"><label>Escolher outra data</label><input type="date" id="anchor" value="${cfg.anchor}"></div>` : `<div class="field"><label>Escolher mês</label><input type="month" id="month" value="${cfg.month}"></div>`}
        <div class="field"><label>Motorista</label><select id="drv"><option value="">Todos os motoristas</option>${S.drivers.map((d) => `<option value="${d.id}" ${cfg.driver === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
        <div class="card"><h3>Totais do período</h3>
          <table class="sum"><thead><tr><th>Empresa</th><th>Viagens</th><th>Km Total</th><th>Tempo Total</th></tr></thead><tbody>
          ${C.COMPANIES.map((c) => `<tr><td>${c}</td><td>${rv.per[c].count}</td><td>${rv.per[c].km.toLocaleString('pt-BR')}</td><td>${C.fmtHM(rv.per[c].min)}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td>TOTAL</td><td>${rv.total.count}</td><td>${rv.total.km.toLocaleString('pt-BR')}</td><td>${C.fmtHM(rv.total.min)}</td></tr></tfoot></table></div>
        ${rv.issues.length ? `<div class="card"><div class="row"><span class="badge e">Corrigir</span><b>${rv.issues.length} pendência(s) impedem o fechamento</b></div>
          ${rv.issues.map((i, n) => `<div class="issue"><div class="grow"><b>${esc(i.label)}</b><span>${esc(i.msg)}</span></div>${i.trip ? `<button class="btn sm soft" data-fix="${i.trip.id}">Corrigir</button>` : ''}</div>`).join('')}</div>`
          : rv.total.count ? `<div class="banner o">${svg('check')}<div><b>Conferência concluída</b>Nenhum campo obrigatório pendente.</div></div>` : '<div class="banner w">' + svg('warn') + '<div><b>Sem viagens no período</b>Escolha outro período.</div></div>'}
        ${rv.warnings.length ? `<div class="card"><h3>Atenção (não impede o fechamento)</h3>${rv.warnings.map((i) => `<div class="issue w"><div class="grow"><b>${esc(i.label)}</b><span>${esc(i.msg)}</span></div><button class="btn sm soft" data-fix="${i.trip.id}">Ver</button></div>`).join('')}</div>` : ''}
        <button class="btn" id="gen" ${blocked ? 'disabled' : ''}>${svg('file')} Gerar Excel</button>
        <div id="out"></div>`;
      $('#prev').onclick = () => step(-1); $('#nextp').onclick = () => step(1);
      const a = $('#anchor'); if (a) a.onchange = () => { if (C.isValidDate(a.value)) { cfg.anchor = a.value; draw(); } };
      const mo = $('#month'); if (mo) mo.onchange = () => { if (/^\d{4}-\d{2}$/.test(mo.value)) { cfg.month = mo.value; draw(); } };
      $('#drv').onchange = (e) => { cfg.driver = e.target.value; draw(); };
      $$('[data-fix]', v).forEach((b) => (b.onclick = () => (location.hash = `#/trip/${b.dataset.fix}/edit`)));
      $('#gen').onclick = async () => {
        const btn = $('#gen'); btn.disabled = true;
        try {
          const buf = await (await fetch('modelo_i2df.xlsx')).arrayBuffer();
          const { bytes, summary } = await Export.buildWorkbook(buf, trips, S.vById, { year: p.start.slice(0, 4) });
          const name = `I2DF_Fechamento_${p.file}.xlsx`;
          lastFile = { name, bytes, summary };
          const kb = Math.max(1, Math.round(bytes.length / 1024));
          $('#out').innerHTML = `<div class="filebox"><div class="row"><span style="color:var(--ok)">${svg('check')}</span><div class="grow"><b>${esc(name)}</b><div class="small muted">${kb} KB · ${rv.total.count} viagens · ${C.COMPANIES.map((c) => c + ' ' + summary[c].count).join(' · ')}</div></div></div>
            <div class="stack" style="margin-top:12px"><button class="btn ok" id="share">${svg('share')} Compartilhar</button><button class="btn sec" id="dl">Baixar arquivo</button></div></div>`;
          $('#share').onclick = () => shareFile(lastFile); $('#dl').onclick = () => downloadFile(lastFile);
          $('#out').scrollIntoView({ behavior: 'smooth', block: 'center' });
          toast('Excel gerado', 'ok');
        } catch (e) { console.error(e); toast('Erro ao gerar: ' + e.message, 'err'); }
        btn.disabled = false;
      };
    };
    const step = (n) => {
      if (mode === 'weekly') cfg.anchor = C.addDays(cfg.anchor, 7 * n);
      else { const [y, m] = cfg.month.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); cfg.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
      draw();
    };
    draw();
  }
  route(/^\/closing\/weekly$/, (v) => closingView(v, 'weekly'), 'Fechamento semanal', 'home');
  route(/^\/closing\/monthly$/, (v) => closingView(v, 'monthly'), 'Fechamento mensal', 'home');

  function downloadFile(f) {
    const blob = f.blob || new Blob([f.bytes], { type: f.type || Export.XLSX_MIME });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  async function shareFile(f, text) {
    const file = new File([f.blob || f.bytes], f.name, { type: f.type || Export.XLSX_MIME });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: f.name, text: text || 'Fechamento I2DF' }); return true; }
      catch (e) { if (e.name === 'AbortError') return false; console.warn(e); }
    }
    downloadFile(f); toast('Este aparelho não abriu o compartilhamento — arquivo baixado.', '');
    return false;
  }

  /* ---------- MOTORISTAS / VEÍCULOS ---------- */
  function registry(kind) {
    const isD = kind === 'drivers';
    return async (v) => {
      const arr = () => (isD ? S.drivers : S.vehicles).slice().sort((a, b) => (isD ? a.name : C.vehicleLabel(a)).localeCompare(isD ? b.name : C.vehicleLabel(b), 'pt-BR'));
      const count = (id) => S.trips.filter((t) => t[isD ? 'driverId' : 'vehicleId'] === id).length;
      const draw = () => {
        const list = arr();
        v.innerHTML = `<button class="btn" id="add">${svg('plus')} ${isD ? 'Cadastrar motorista' : 'Cadastrar veículo'}</button><div style="height:12px"></div>
          ${list.length ? list.map((x) => `<button class="item" data-id="${x.id}"><div class="row between"><span class="t">${esc(isD ? x.name : C.vehicleLabel(x))}</span>${x.active === false ? '<span class="badge g">Inativo</span>' : ''}</div>
            <div class="s">${isD ? '' : esc(x.model || '')} ${count(x.id)} viagem(ns)</div></button>`).join('') : `<div class="empty">Nenhum cadastro ainda.</div>`}`;
        $('#add').onclick = () => form(null);
        $$('.item', v).forEach((b) => (b.onclick = () => form((isD ? S.dById : S.vById)[b.dataset.id])));
      };
      function form(x) {
        sheet(`<h2>${x ? 'Editar' : 'Cadastrar'} ${isD ? 'motorista' : 'veículo'}</h2><form id="rf" novalidate>
          ${isD ? `<div class="field"><label>Nome completo</label><input id="r-name" value="${esc(x?.name)}" autocapitalize="words"></div>`
            : `<div class="field"><label>Identificação / nº da frota</label><input id="r-fleet" value="${esc(x?.fleet)}"></div><div class="field"><label>Placa</label><input id="r-plate" value="${esc(x?.plate)}" autocapitalize="characters" maxlength="8"></div>
               <div class="field"><label>Modelo (opcional)</label><input id="r-model" value="${esc(x?.model)}"></div>`}
          <div class="msg" id="r-msg" hidden></div>
          ${x ? `<label class="row" style="font-weight:600"><input type="checkbox" id="r-act" style="width:26px;min-height:26px" ${x.active === false ? '' : 'checked'}> Ativo (aparece nas listas de seleção)</label>` : ''}
          <div class="actions"><button class="btn" id="r-save" type="submit">Salvar</button>${x ? '<button class="btn danger-o" type="button" id="r-del">Excluir</button>' : ''}<button class="btn soft" type="button" data-close>Cancelar</button></div></form>`,
          { onMount: (el) => {
            const msg = (t) => { const m = $('#r-msg', el); m.hidden = !t; m.textContent = t || ''; };
            $('#rf', el).onsubmit = async (e) => {
              e.preventDefault();
              let rec;
              if (isD) { const name = $('#r-name', el).value.trim().replace(/\s+/g, ' '); if (name.length < 3) return msg('Informe o nome completo'); 
                if (S.drivers.some((d) => d.id !== x?.id && d.name.toLowerCase() === name.toLowerCase())) return msg('Motorista já cadastrado'); rec = { ...(x || { id: D.uid(), createdAt: new Date().toISOString() }), name }; }
              else { const fleet = $('#r-fleet', el).value.trim(), plate = $('#r-plate', el).value.trim().toUpperCase(), model = $('#r-model', el).value.trim();
                if (!fleet && !plate) return msg('Informe a identificação da frota ou a placa');
                if (S.vehicles.some((d) => d.id !== x?.id && d.plate && plate && d.plate === plate)) return msg('Placa já cadastrada');
                rec = { ...(x || { id: D.uid(), createdAt: new Date().toISOString() }), fleet, plate, model }; }
              rec.active = x ? $('#r-act', el).checked : true;
              await D.put(kind, rec); await load(); closeSheet(); draw(); toast('Cadastro salvo', 'ok');
            };
            const del = $('#r-del', el);
            if (del) del.onclick = async () => {
              const n = count(x.id);
              if (n) { msg(`Não é possível excluir: há ${n} viagem(ns) vinculada(s). Desmarque "Ativo" para ocultar.`); return; }
              closeSheet(); if (await confirmDialog({ title: 'Excluir cadastro?', danger: true, ok: 'Excluir', msg: '<p>Esta ação não pode ser desfeita.</p>' })) { await D.del(kind, x.id); await load(); draw(); toast('Cadastro excluído', 'ok'); }
            };
          } });
      }
      draw();
    };
  }
  route(/^\/drivers$/, registry('drivers'), 'Motoristas', 'home');
  route(/^\/vehicles$/, registry('vehicles'), 'Veículos', 'home');

  /* ---------- BACKUP / RESTAURAÇÃO ---------- */
  async function sha256(str) {
    if (!(crypto.subtle && crypto.subtle.digest)) return null;
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  async function buildBackup() {
    const data = await D.snapshot();
    const body = { trips: data.trips, drivers: data.drivers, vehicles: data.vehicles };
    return { app: 'i2df-viagens', schema: D.SCHEMA, exportedAt: new Date().toISOString(), counts: { trips: body.trips.length, drivers: body.drivers.length, vehicles: body.vehicles.length },
      sha256: await sha256(JSON.stringify(body)), data: body };
  }
  async function validateBackup(obj) {
    if (!obj || obj.app !== 'i2df-viagens' || !obj.data) throw new Error('Este arquivo não é um backup do I2DF Viagens.');
    if (obj.schema > D.SCHEMA) throw new Error('Backup feito por uma versão mais nova do app.');
    const { trips, drivers, vehicles } = obj.data;
    if (![trips, drivers, vehicles].every(Array.isArray)) throw new Error('Backup incompleto ou corrompido.');
    if (obj.sha256) { const h = await sha256(JSON.stringify(obj.data)); if (h && h !== obj.sha256) throw new Error('Verificação de integridade falhou: o arquivo foi alterado ou está corrompido.'); }
    const dIds = new Set(drivers.map((x) => x.id)), vIds = new Set(vehicles.map((x) => x.id)), seen = new Set();
    for (const t of trips) {
      if (!t.id || seen.has(t.id)) throw new Error('Backup contém viagens sem identificador ou duplicadas.');
      seen.add(t.id);
      if (!C.COMPANIES.includes(t.company)) throw new Error('Backup contém viagem com empresa inválida.');
      if (!dIds.has(t.driverId) || !vIds.has(t.vehicleId)) throw new Error('Backup contém viagem sem motorista/veículo correspondente.');
    }
    return obj;
  }
  route(/^\/backup$/, async (v) => {
    const pre = await D.getMeta('preRestore', null);
    const lb = S.settings.lastBackupAt;
    v.innerHTML = `<div class="card"><h3>Dados neste aparelho</h3>
        <div class="stats" style="margin:0"><div class="stat"><b>${S.trips.length}</b><span>viagens</span></div><div class="stat"><b>${S.drivers.length}</b><span>motoristas</span></div><div class="stat"><b>${S.vehicles.length}</b><span>veículos</span></div></div>
        <p class="small muted" style="margin:10px 0 0">Último backup: ${lb ? fmtDT(lb) : 'nunca'}</p></div>
      <div class="card stack"><h3>Fazer backup</h3><p class="small muted" style="margin:0">Gera um arquivo com viagens, motoristas, veículos e seus vínculos. Guarde-o no Google Drive, e-mail ou WhatsApp.</p>
        <button class="btn" id="b-share">${svg('share')} Backup e compartilhar</button><button class="btn sec" id="b-dl">Baixar arquivo de backup</button></div>
      <div class="card stack"><h3>Restaurar backup</h3><p class="small muted" style="margin:0">Escolha um arquivo de backup. Você verá um resumo e será avisado antes de qualquer substituição.</p>
        <input type="file" id="b-file" accept=".json,application/json" hidden><button class="btn sec" id="b-pick">Escolher arquivo de backup</button>
        ${pre ? `<button class="btn soft" id="b-undo">Desfazer última restauração (${fmtDT(pre.at)})</button>` : ''}</div>`;
    const mk = async () => { const b = await buildBackup(); const name = `I2DF_Backup_${C.todayISO()}_${C.nowHM().replace(':', '-')}.json`;
      return { name, type: 'application/json', blob: new Blob([JSON.stringify(b)], { type: 'application/json' }) }; };
    $('#b-dl').onclick = async () => { downloadFile(await mk()); await saveSettings({ lastBackupAt: new Date().toISOString() }); toast('Backup baixado', 'ok'); render(); };
    $('#b-share').onclick = async () => { const f = await mk(); await shareFile(f, 'Backup I2DF Viagens'); await saveSettings({ lastBackupAt: new Date().toISOString() }); render(); };
    $('#b-pick').onclick = () => $('#b-file').click();
    $('#b-file').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { const obj = await validateBackup(JSON.parse(await file.text())); askRestore(obj); }
      catch (err) { sheet(`<h2>Não foi possível ler o backup</h2><p class="small">${esc(err.message)}</p><div class="actions"><button class="btn soft" data-close>Fechar</button></div>`, { center: true }); }
      e.target.value = '';
    };
    const undo = $('#b-undo'); if (undo) undo.onclick = async () => {
      if (!(await confirmDialog({ title: 'Desfazer restauração?', danger: true, ok: 'Desfazer', msg: '<p>Os dados atuais serão substituídos pelos que existiam antes da última restauração.</p>' }))) return;
      await D.replaceAll(pre.data); await D.setMeta('preRestore', null); await load(); toast('Restauração desfeita', 'ok'); render();
    };
  }, 'Backup', 'home');
  function askRestore(obj) {
    const c = obj.counts || {}; const cur = S;
    sheet(`<h2>Restaurar backup</h2><p class="small">Backup de <b>${fmtDT(obj.exportedAt)}</b>:<br><b>${obj.data.trips.length}</b> viagens · <b>${obj.data.drivers.length}</b> motoristas · <b>${obj.data.vehicles.length}</b> veículos</p>
      <div class="banner w">${svg('warn')}<div><b>Atenção</b>Neste aparelho há ${cur.trips.length} viagens, ${cur.drivers.length} motoristas e ${cur.vehicles.length} veículos. <b>Substituir</b> apaga estes dados e usa os do backup. <b>Mesclar</b> mantém os atuais e só acrescenta o que falta.</div></div>
      <div class="actions"><button class="btn danger" id="r-rep">Substituir tudo</button><button class="btn" id="r-mrg">Mesclar (manter atuais)</button><button class="btn soft" data-close>Cancelar</button></div>`,
      { onMount: (el) => {
        $('#r-rep', el).onclick = async () => {
          const snap = await D.snapshot();
          await D.setMeta('preRestore', { at: new Date().toISOString(), data: snap });
          await D.replaceAll(obj.data); await load(); closeSheet(); toast('Backup restaurado', 'ok'); render();
        };
        $('#r-mrg', el).onclick = async () => {
          const snap = await D.snapshot(); await D.setMeta('preRestore', { at: new Date().toISOString(), data: snap });
          const have = (arr) => new Set(arr.map((x) => x.id));
          const nd = obj.data.drivers.filter((x) => !have(S.drivers).has(x.id)), nv = obj.data.vehicles.filter((x) => !have(S.vehicles).has(x.id)), nt = obj.data.trips.filter((x) => !have(S.trips).has(x.id));
          await D.putMany('drivers', nd); await D.putMany('vehicles', nv); await D.putMany('trips', nt); await load(); closeSheet();
          toast(`Mesclado: +${nt.length} viagens`, 'ok'); render();
        };
      } });
  }

  /* ---------- DEMONSTRAÇÃO (dados fictícios) ---------- */
  async function loadDemo() {
    const dr = [{ id: D.uid(), name: 'Motorista Demonstração 1', active: true, demo: true, createdAt: new Date().toISOString() }, { id: D.uid(), name: 'Motorista Demonstração 2', active: true, demo: true, createdAt: new Date().toISOString() }];
    const ve = [{ id: D.uid(), fleet: 'Frota 01', plate: 'DEM-1A01', model: 'Modelo Demo', active: true, demo: true, createdAt: new Date().toISOString() }, { id: D.uid(), fleet: 'Frota 02', plate: 'DEM-2B02', model: 'Modelo Demo', active: true, demo: true, createdAt: new Date().toISOString() }];
    const dests = ['Clínica Demo / Bairro Norte', 'Bairro Sul / Clínica Demo', 'Clínica Demo / Bairro Leste', 'Hospital Demo / Centro', 'Centro / Clínica Demo'];
    const times = [['06:00', 45], ['09:30', 60], ['11:15', 40], ['14:00', 75], ['16:20', 50]];
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const km = [70000, 82000]; const trips = []; let pn = 1;
    for (let off = -20; off <= 0; off++) {
      const date = C.addDays(C.todayISO(), off); const dow = C.parseISO(date).getDay(); if (dow === 0) continue;
      const n = 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) {
        const [dep, dur] = times[(i + Math.floor(rnd() * 2)) % times.length]; const vi = Math.floor(rnd() * 2);
        const dm = C.toMin(dep), am = dm + dur + Math.floor(rnd() * 10); const dist = 8 + Math.floor(rnd() * 40);
        const full = !(off === 0 && i === n - 1); // a última de hoje fica "em andamento"
        trips.push({ id: D.uid(), company: C.COMPANIES[Math.floor(rnd() * 3)], driverId: dr[vi].id, vehicleId: ve[vi].id, date, patient: `Paciente Fictício ${String(pn++ % 18 + 1).padStart(2, '0')}`,
          destination: dests[Math.floor(rnd() * dests.length)], depTime: dep, kmOut: km[vi], arrTime: full ? `${String(Math.floor(am / 60)).padStart(2, '0')}:${String(am % 60).padStart(2, '0')}` : '',
          kmIn: full ? km[vi] + dist : '', kmHome: null, notes: i === 0 && off % 5 === 0 ? 'Registro de demonstração' : '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), demo: true });
        km[vi] += full ? dist + 2 : 0;
      }
    }
    await D.putMany('drivers', dr); await D.putMany('vehicles', ve); await D.putMany('trips', trips); await load();
    return trips.length;
  }
  async function removeDemo() {
    await D.delMany('trips', S.trips.filter((t) => t.demo).map((t) => t.id)); await D.delMany('drivers', S.drivers.filter((t) => t.demo).map((t) => t.id)); await D.delMany('vehicles', S.vehicles.filter((t) => t.demo).map((t) => t.id)); await load();
  }

  /* ---------- CONFIGURAÇÕES ---------- */
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });
  route(/^\/settings$/, async (v) => {
    const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const hasDemo = S.trips.some((t) => t.demo) || S.drivers.some((t) => t.demo);
    const standalone = matchMedia('(display-mode: standalone)').matches;
    v.innerHTML = `<div class="card stack"><h3>Logomarca</h3><p class="small muted" style="margin:0">A logomarca oficial é carregada do site da I2DF (internet, uma vez) e guardada no aparelho. Se preferir, escolha o arquivo da logo na galeria.</p>
        <label class="row" style="font-weight:600"><input type="checkbox" id="s-remote" style="width:26px;min-height:26px" ${S.settings.remoteLogo !== false ? 'checked' : ''}> Usar logomarca do site i2df.com.br</label>
        <input type="file" id="s-logo" accept="image/*" hidden><button class="btn sec" id="s-pick">Escolher logomarca do aparelho</button>${S.settings.logo ? '<button class="btn soft" id="s-rmlogo">Remover logomarca importada</button>' : ''}</div>
      <div class="card stack"><h3>Aplicativo</h3>${standalone ? '<div class="small">✔ Instalado na tela inicial.</div>' : `<button class="btn sec" id="s-install">Instalar na tela inicial</button><div class="small muted">Se o botão não abrir, use o menu ⋮ do Chrome → “Instalar app”.</div>`}
        <div class="small">Armazenamento protegido: <b>${persisted ? 'sim' : 'não solicitado/concedido'}</b></div><button class="btn soft" id="s-persist">Proteger armazenamento</button>
        <div class="small muted">Versão ${APP_VERSION} · Dados 100% locais, sem login e sem envio a serviços externos.</div></div>
      <div class="card stack"><h3>Demonstração (dados fictícios)</h3>
        ${hasDemo ? '<button class="btn sec" id="s-rmdemo">Remover dados de demonstração</button>' : '<button class="btn sec" id="s-demo">Carregar dados de demonstração</button>'}</div>
      <div class="card stack"><h3>Zona de risco</h3><button class="btn danger-o" id="s-wipe">Apagar todos os dados</button></div>`;
    $('#s-remote').onchange = async (e) => { await saveSettings({ remoteLogo: e.target.checked }); renderBrand(); };
    $('#s-pick').onclick = () => $('#s-logo').click();
    $('#s-logo').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); });
        const k = Math.min(1, 600 / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        await saveSettings({ logo: cv.toDataURL('image/png') }); renderBrand(); toast('Logomarca aplicada', 'ok'); render();
      } catch (_) { toast('Imagem inválida', 'err'); }
    };
    const rl = $('#s-rmlogo'); if (rl) rl.onclick = async () => { await saveSettings({ logo: '' }); renderBrand(); render(); };
    const ins = $('#s-install'); if (ins) ins.onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } else toast('Use o menu ⋮ do Chrome → Instalar app'); };
    $('#s-persist').onclick = async () => { const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; toast(ok ? 'Armazenamento protegido' : 'O navegador não concedeu agora', ok ? 'ok' : ''); render(); };
    const dm = $('#s-demo'); if (dm) dm.onclick = async () => { const n = await loadDemo(); toast(`${n} viagens fictícias carregadas`, 'ok'); render(); };
    const rd = $('#s-rmdemo'); if (rd) rd.onclick = async () => { if (await confirmDialog({ title: 'Remover demonstração?', ok: 'Remover', msg: '<p>Apaga apenas os registros fictícios de demonstração.</p>' })) { await removeDemo(); toast('Demonstração removida', 'ok'); render(); } };
    $('#s-wipe').onclick = async () => {
      if (!(await confirmDialog({ title: 'Apagar TODOS os dados?', danger: true, ok: 'Continuar', msg: '<p>Viagens, motoristas e veículos serão apagados deste aparelho. <b>Faça um backup antes.</b></p>' }))) return;
      sheet(`<h2>Confirmação final</h2><p class="small">Digite <b>APAGAR</b> para confirmar.</p><div class="field"><input id="w-t" autocapitalize="characters"></div><div class="actions"><button class="btn danger" id="w-ok" disabled>Apagar tudo</button><button class="btn soft" data-close>Cancelar</button></div>`,
        { center: true, onMount: (el) => { $('#w-t', el).oninput = (e) => ($('#w-ok', el).disabled = e.target.value.trim().toUpperCase() !== 'APAGAR');
          $('#w-ok', el).onclick = async () => { await D.wipeAll(); await load(); closeSheet(); toast('Dados apagados', 'ok'); render(); }; } });
    };
  }, 'Configurações', 'home');

  /* ---------- inicialização ---------- */
  $('#btn-menu').onclick = openMenu;
  window.addEventListener('hashchange', render);
  (async function init() {
    try {
      await load();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) { $('#view').innerHTML = `<div class="card"><b>Não foi possível abrir o armazenamento local.</b><p class="small">${esc(e.message)}<br>Saia do modo anônimo e tente novamente.</p></div>`; return; }
    renderBrand();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
    window.__i2df = { S, C, D, render, loadDemo, load };
    render();
  })();
})();
