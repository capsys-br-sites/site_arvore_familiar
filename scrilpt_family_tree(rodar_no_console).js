(() => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  // 1) Mapeia cônjuges reais (IDs) em todos os grupos de casal visíveis
  const coupleGroups = Array.from(document.querySelectorAll('[data-nav-couple], [data-testid^="couple-"]'));
  const spousesById = new Map();

  for (const group of coupleGroups) {
    const tiles = Array.from(group.querySelectorAll('[data-nav-tile], [data-testid="person"]'));
    const idsInGroup = new Set();
    for (const tile of tiles) {
      const link = tile.querySelector('a[href*="/tree/person/"]');
      const match = link?.getAttribute('href')?.match(/\/tree\/person\/([A-Z0-9-]+)/i);
      if (match) idsInGroup.add(match[1].toUpperCase());
    }
    for (const id of idsInGroup) {
      if (!spousesById.has(id)) spousesById.set(id, new Set());
      for (const other of idsInGroup) {
        if (other !== id) spousesById.get(id).add(other);
      }
    }
  }

  // 2) Coleta pessoas no DOM, mesclando duplicados e capturando posição vertical (geração)
  const personEls = Array.from(document.querySelectorAll('[data-testid="person"]'));
  const byId = new Map();
  const yPositions = [];

  for (const el of personEls) {
    const link = el.querySelector('a[href*="/tree/person/"]');
    const href = link?.getAttribute('href') || '';
    const idMatch = href.match(/\/tree\/person\/([A-Z0-9-]+)/i);
    const id = idMatch ? idMatch[1].toUpperCase() : '';

    const part1 = el.querySelector('[data-testid="namePart1"]')?.textContent?.trim() || '';
    const part2 = el.querySelector('[data-testid="namePart2"]')?.textContent?.trim() || '';
    const fullNameFromParts = [part1, part2].filter(Boolean).join(' ').trim();

    const rawTitle = el.getAttribute('title') || '';
    const titleLines = rawTitle.split('\n').map(s => s.trim()).filter(Boolean);
    const titleNameLine = titleLines[0]?.split('·')[0]?.trim() || '';
    const name = (fullNameFromParts || titleNameLine || 'Sem nome').replace(/\s+/g, ' ');

    const datesLine = (titleLines[1]?.split('·')[0] || '').trim();
    const years = datesLine.match(/\d{4}/g) || [];
    const birthYear = datesLine.startsWith('–') || datesLine.startsWith('-') ? '' : (years[0] || '');
    const deathYear = datesLine.startsWith('–') || datesLine.startsWith('-')
      ? (years[0] || '')
      : (years[1] || '');
    const isLiving = /viv[oa]/i.test(datesLine);

    const tileWrapper = el.closest('[sex]');
    const sexAttr = (tileWrapper?.getAttribute('sex') || '').toUpperCase();
    const sex = sexAttr === 'MALE' ? 'Masculino' : sexAttr === 'FEMALE' ? 'Feminino' : 'Não informado';

    const rect = el.getBoundingClientRect();
    const y = Math.round(rect.top);
    if (rect.height > 0) yPositions.push(y);

    const key = id || `${name}__${datesLine}`;
    const spouseIds = id && spousesById.has(id) ? Array.from(spousesById.get(id)) : [];
    const existing = byId.get(key);

    if (!existing) {
      byId.set(key, {
        id,
        name,
        sex,
        datesOrStatus: datesLine,
        birthYear,
        deathYear,
        isLiving,
        spouseIds: new Set(spouseIds),
        yCoords: rect.height > 0 ? [y] : [],
        url: href ? new URL(href, location.origin).href : ''
      });
    } else {
      // Mescla informações caso a pessoa apareça em mais de um ramo
      if (name.length > existing.name.length) existing.name = name;
      if (existing.sex === 'Não informado' && sex !== 'Não informado') existing.sex = sex;
      if (!existing.datesOrStatus && datesLine) existing.datesOrStatus = datesLine;
      if (!existing.birthYear && birthYear) existing.birthYear = birthYear;
      if (!existing.deathYear && deathYear) existing.deathYear = deathYear;
      if (isLiving) existing.isLiving = true;
      spouseIds.forEach(s => existing.spouseIds.add(s));
      if (rect.height > 0) existing.yCoords.push(y);
    }
  }

  // 3) Agrupa faixas de Y para estimar nível da geração (de baixo para cima na visualização Retrato)
  const sortedY = [...yPositions].sort((a, b) => b - a);
  const bands = [];
  for (const y of sortedY) {
    if (!bands.length || Math.abs(bands[bands.length - 1] - y) > 55) bands.push(y);
  }
  const getGen = (yCoords) => {
    if (!yCoords.length || !bands.length) return '';
    const refY = Math.max(...yCoords);
    let bestIdx = 0;
    let bestDist = Infinity;
    bands.forEach((b, i) => {
      const d = Math.abs(b - refY);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    return bestIdx;
  };

  const people = Array.from(byId.values()).map(p => {
    const words = p.name.split(/\s+/).filter(Boolean);
    const singleName = words.length <= 1;
    const spouseIds = Array.from(p.spouseIds).sort();
    const noSpouseListed = spouseIds.length === 0;
    const flags = [
      ...(singleName ? ['nome_simples'] : []),
      ...(noSpouseListed ? ['sem_conjuge_listado'] : [])
    ];
    return {
      id: p.id,
      name: p.name,
      sex: p.sex,
      datesOrStatus: p.datesOrStatus,
      singleName,
      noSpouseListed,
      flags,
      url: p.url,
      spouseIds,
      generation: getGen(p.yCoords),
      birthYear: p.birthYear,
      deathYear: p.deathYear,
      isLiving: p.isLiving
    };
  }).sort((a, b) => (a.generation - b.generation) || a.name.localeCompare(b.name, 'pt-BR'));

  // 4) Gera CSV e JSON
  const headers = [
    'id', 'name', 'sex', 'datesOrStatus', 'singleName', 'noSpouseListed', 'flags', 'url',
    'spouseIds', 'generation', 'birthYear', 'deathYear', 'isLiving'
  ];
  const csv = [
    headers.join(','),
    ...people.map(p => [
      esc(p.id),
      esc(p.name),
      esc(p.sex),
      esc(p.datesOrStatus),
      esc(p.singleName),
      esc(p.noSpouseListed),
      esc(p.flags.join(' | ')),
      esc(p.url),
      esc(p.spouseIds.join(' | ')),
      esc(p.generation),
      esc(p.birthYear),
      esc(p.deathYear),
      esc(p.isLiving)
    ].join(','))
  ].join('\n');

  const downloadFile = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const jsonStr = JSON.stringify({
    exportedAt: new Date().toISOString(),
    sourceUrl: location.href,
    totalPeople: people.length,
    people
  }, null, 2);

  downloadFile(jsonStr, 'arvore-familysearch.json', 'application/json;charset=utf-8');
  downloadFile('\uFEFF' + csv, 'arvore-familysearch.csv', 'text/csv;charset=utf-8');

  if (typeof copy === 'function') {
    try { copy(jsonStr); } catch (_) {}
  }

  console.table(people.map(({ id, name, generation, datesOrStatus, spouseIds, flags }) => ({
    id, name, gen: generation, datesOrStatus, spouses: spouseIds.join(', '), flags: flags.join(', ')
  })));
  console.log(`Total coletado: ${people.length} pessoas únicas. Arquivos JSON e CSV baixados.`);
})();
