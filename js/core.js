/* Regras de negócio e cálculos — derivados da planilha original:
   Km Total    = Km Chegada − Km Saída        (=SUM(G-E))
   Tempo Total = Hora Chegada − Hora Saída    (=SUM(-D,F))
   Colunas: DATA | Nome do Paciente | Destino | Hora Saída | Km Saída | Hora Chegada | Km Chegada |
            Km Total | Tempo Total | Km Casa | Carro Utilizado | Observações                          */
(function (root) {
  'use strict';
  const COMPANIES = ['ADVANCE', 'JK', 'ALVORADA'];
  const SLOT_LIMIT_HINT = 321; // linhas de dados por aba no modelo (conferido na exportação)

  const isInt = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  const toMin = (t) => {
    if (typeof t !== 'string') return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    return h > 23 || mi > 59 ? null : h * 60 + mi;
  };
  const kmTotal = (t) => (isInt(t.kmOut) && isInt(t.kmIn) ? Number(t.kmIn) - Number(t.kmOut) : null);
  const durMin = (t) => {
    const a = toMin(t.depTime), b = toMin(t.arrTime);
    return a === null || b === null ? null : b - a;
  };
  const fmtDur = (min) => {
    if (min === null || min === undefined || isNaN(min)) return '—';
    const sign = min < 0 ? '-' : '';
    const a = Math.abs(min);
    return `${sign}${Math.floor(a / 60)}h${String(a % 60).padStart(2, '0')}`;
  };
  const fmtHM = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`; // total acumulado [h]:mm
  const fmtKm = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('pt-BR') + ' km');
  const fmtDate = (iso) => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const pad = (n) => String(n).padStart(2, '0');
  const todayISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nowHM = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return todayISO(d); };
  const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && todayISO(parseISO(s)) === s;

  function weekRange(iso) { // segunda → domingo
    const d = parseISO(iso);
    const dow = (d.getDay() + 6) % 7;
    const start = addDays(iso, -dow);
    return { start, end: addDays(start, 6) };
  }
  function monthRange(ym) { // 'YYYY-MM'
    const [y, m] = ym.split('-').map(Number);
    return { start: `${y}-${pad(m)}-01`, end: todayISO(new Date(y, m, 0)) };
  }

  const FIELD_LABEL = {
    company: 'Empresa', driverId: 'Motorista', vehicleId: 'Veículo', date: 'Data',
    patient: 'Nome do Paciente', destination: 'Destino', depTime: 'Hora Saída', kmOut: 'Km Saída',
    arrTime: 'Hora Chegada', kmIn: 'Km Chegada',
  };
  const REQUIRED_SAVE = ['company', 'driverId', 'vehicleId', 'date', 'patient', 'destination', 'depTime', 'kmOut'];
  const REQUIRED_EXPORT = REQUIRED_SAVE.concat(['arrTime', 'kmIn']);

  const blank = (v) => v === null || v === undefined || String(v).trim() === '';

  /* level: 'save' (mínimo para registrar a saída) | 'export' (completo para fechamento) */
  function validateTrip(t, level) {
    const errors = [];
    const req = level === 'export' ? REQUIRED_EXPORT : REQUIRED_SAVE;
    for (const f of req) if (blank(t[f])) errors.push({ field: f, msg: `${FIELD_LABEL[f]} não preenchido` });
    if (t.company && !COMPANIES.includes(t.company)) errors.push({ field: 'company', msg: 'Empresa inválida' });
    if (!blank(t.date) && !isValidDate(t.date)) errors.push({ field: 'date', msg: 'Data inválida' });
    if (!blank(t.depTime) && toMin(t.depTime) === null) errors.push({ field: 'depTime', msg: 'Hora Saída inválida' });
    if (!blank(t.arrTime) && toMin(t.arrTime) === null) errors.push({ field: 'arrTime', msg: 'Hora Chegada inválida' });
    for (const f of ['kmOut', 'kmIn', 'kmHome']) {
      if (!blank(t[f]) && (!isInt(t[f]) || Number(t[f]) < 0)) errors.push({ field: f, msg: `${f === 'kmHome' ? 'Km Casa' : FIELD_LABEL[f]} inválido` });
    }
    const km = kmTotal(t);
    if (km !== null && km < 0) errors.push({ field: 'kmIn', msg: 'Km Chegada menor que Km Saída' });
    const d = durMin(t);
    if (d !== null && d < 0) errors.push({ field: 'arrTime', msg: 'Hora Chegada anterior à Hora Saída (a planilha não calcula virada de meia-noite)' });
    const warnings = [];
    if (km !== null && km > 400) warnings.push('Km Total acima de 400 km — confira os valores');
    if (d !== null && d > 600) warnings.push('Tempo Total acima de 10 horas — confira os horários');
    return { errors, warnings };
  }

  const cmpTrips = (a, b) => (a.date + (a.depTime || '')).localeCompare(b.date + (b.depTime || '')) || (a.createdAt || '').localeCompare(b.createdAt || '');
  const vehicleLabel = (v) => (v ? [v.fleet, v.plate].filter(Boolean).join(' - ') : '');

  /* Conferência de um período. Retorna totais por empresa e lista de problemas. */
  function reviewPeriod(trips, vehiclesById, driversById, slotLimit) {
    const per = {};
    COMPANIES.forEach((c) => (per[c] = { trips: [], count: 0, km: 0, min: 0 }));
    const issues = [], warnings = [];
    const seen = new Set();
    for (const t of trips.slice().sort(cmpTrips)) {
      const label = `${fmtDate(t.date)} · ${t.patient || '(sem nome)'}`;
      const r = validateTrip(t, 'export');
      r.errors.forEach((e) => issues.push({ trip: t, label, msg: e.msg }));
      r.warnings.forEach((w) => warnings.push({ trip: t, label, msg: w }));
      if (t.vehicleId && !vehiclesById[t.vehicleId]) issues.push({ trip: t, label, msg: 'Veículo não encontrado no cadastro' });
      if (t.driverId && !driversById[t.driverId]) issues.push({ trip: t, label, msg: 'Motorista não encontrado no cadastro' });
      if (seen.has(t.id)) issues.push({ trip: t, label, msg: 'Registro duplicado (mesmo identificador)' });
      seen.add(t.id);
      const p = per[t.company];
      if (!p) continue;
      p.trips.push(t); p.count++;
      const km = kmTotal(t), d = durMin(t);
      if (km !== null && km >= 0) p.km += km;
      if (d !== null && d >= 0) p.min += d;
    }
    COMPANIES.forEach((c) => {
      if (per[c].count > slotLimit) issues.push({ trip: null, label: c, msg: `A aba ${c} comporta ${slotLimit} viagens e o período tem ${per[c].count}. Escolha um período menor.` });
    });
    const total = { count: 0, km: 0, min: 0 };
    COMPANIES.forEach((c) => { total.count += per[c].count; total.km += per[c].km; total.min += per[c].min; });
    return { per, total, issues, warnings };
  }

  const api = { COMPANIES, SLOT_LIMIT_HINT, isInt, toMin, kmTotal, durMin, fmtDur, fmtHM, fmtKm, fmtDate, todayISO, nowHM, parseISO, addDays, isValidDate,
    weekRange, monthRange, validateTrip, cmpTrips, vehicleLabel, reviewPeriod, FIELD_LABEL, REQUIRED_SAVE, REQUIRED_EXPORT, blank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
