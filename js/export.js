/* Exportação Excel: preenche uma CÓPIA do modelo original editando o XML das planilhas.
   Estilos, larguras, alturas, mesclagens, fórmulas e cabeçalhos permanecem intactos; só os
   valores das linhas de dados (e os valores em cache das fórmulas) são preenchidos. */
(function (root) {
  'use strict';
  const C = root.Core;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const serialDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000); };
  const frac = (min) => min / 1440;
  const num = (n) => String(+Number(n).toPrecision(15));

  function setCell(xml, ref, content, type) {
    const re = new RegExp(`<c r="${ref}"((?: s="\\d+")?)(?: t="\\w+")?\\s*(?:/>|>[\\s\\S]*?</c>)`);
    if (!re.test(xml)) throw new Error('Célula do modelo não encontrada: ' + ref);
    return xml.replace(re, (m, s) => content === null ? `<c r="${ref}"${s} />`
      : type === 'str' ? `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(content)}</t></is></c>`
      : `<c r="${ref}"${s}><v>${content}</v></c>`);
  }
  function setCached(xml, ref, v) { // atualiza só o valor em cache da fórmula
    const re = new RegExp(`(<c r="${ref}"[^>]*>(?:(?!</c>)[\\s\\S])*?<v>)[^<]*(</v>)`);
    if (!re.test(xml)) throw new Error('Fórmula do modelo não encontrada: ' + ref);
    return xml.replace(re, `$1${v}$2`);
  }

  async function sheetMap(zip) {
    const wb = await zip.file('xl/workbook.xml').async('string');
    const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
    const map = {};
    for (const m of wb.matchAll(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)) {
      const rel = new RegExp(`<Relationship [^>]*Id="${m[2]}"[^>]*>`).exec(rels)[0];
      map[m[1]] = 'xl/' + /Target="([^"]+)"/.exec(rel)[1].replace(/^\/?(xl\/)?/, '');
    }
    return map;
  }

  /* trips: viagens do período (já conferidas); vehiclesById: cadastro; opts.year: ano de referência */
  async function buildWorkbook(templateBuf, trips, vehiclesById, opts = {}) {
    const zip = await JSZip.loadAsync(templateBuf);
    const map = await sheetMap(zip);
    for (const c of C.COMPANIES) if (!map[c]) throw new Error(`O modelo não tem a aba "${c}"`);
    const names = Object.keys(map);
    if (names.length !== C.COMPANIES.length || !C.COMPANIES.every((c, i) => names[i] === c))
      throw new Error('Abas do modelo diferentes do esperado: ' + names.join(', '));
    const summary = {};
    for (const comp of C.COMPANIES) {
      const path = map[comp];
      let xml = await zip.file(path).async('string');
      // linhas de dados = linhas 5..354 que possuem a fórmula de Km Total em H (as demais são cabeçalhos repetidos)
      const slots = [];
      for (const m of xml.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
        const r = +m[1];
        if (r >= 5 && r <= 354 && new RegExp(`<c r="H${r}"[^>]*><f`).test(m[2])) slots.push(r);
      }
      const list = trips.filter((t) => t.company === comp).sort(C.cmpTrips);
      if (list.length > slots.length) throw new Error(`A aba ${comp} comporta ${slots.length} viagens; há ${list.length}.`);
      let kmSum = 0, minSum = 0;
      list.forEach((t, i) => {
        const r = slots[i];
        xml = setCell(xml, `A${r}`, serialDate(t.date), 'n');
        xml = setCell(xml, `B${r}`, t.patient.trim(), 'str');
        xml = setCell(xml, `C${r}`, t.destination.trim(), 'str');
        xml = setCell(xml, `D${r}`, num(frac(C.toMin(t.depTime))), 'n');
        xml = setCell(xml, `E${r}`, num(t.kmOut), 'n');
        xml = setCell(xml, `F${r}`, num(frac(C.toMin(t.arrTime))), 'n');
        xml = setCell(xml, `G${r}`, num(t.kmIn), 'n');
        xml = setCell(xml, `J${r}`, C.blank(t.kmHome) ? null : num(t.kmHome), 'n');
        const car = C.vehicleLabel(vehiclesById[t.vehicleId]);
        xml = setCell(xml, `K${r}`, car ? car : null, 'str');
        xml = setCell(xml, `L${r}`, C.blank(t.notes) ? null : String(t.notes).trim(), 'str');
        const km = C.kmTotal(t), d = C.durMin(t);
        const kmv = C.kmTotal(t), dv = C.durMin(t);
        xml = setCached(xml, `H${r}`, num(kmv)); xml = setCached(xml, `I${r}`, num(frac(dv)));
        kmSum += kmv; minSum += dv;
      });
      xml = setCached(xml, 'H356', num(kmSum)); xml = setCached(xml, 'I356', num(frac(minSum)));
      zip.file(path, xml);
      summary[comp] = { count: list.length, km: kmSum, min: minSum, slots: slots.length };
    }
    if (opts.year) { // o modelo diz "REFERENTE AO ANO DE 2026": ajusta apenas o ano, quando o período for de outro ano
      let sst = await zip.file('xl/sharedStrings.xml').async('string');
      sst = sst.replace(/(REFERENTE AO ANO DE )\d{4}/, `$1${opts.year}`);
      zip.file('xl/sharedStrings.xml', sst);
    }
    const buf = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    return { bytes: buf, summary };
  }
  root.Export = { buildWorkbook, XLSX_MIME: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
})(self);
