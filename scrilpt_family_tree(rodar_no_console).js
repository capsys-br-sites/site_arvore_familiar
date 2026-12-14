(() => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  // Mapeia quantas pessoas existem por grupo de casal visível no DOM
  const coupleGroups = Array.from(document.querySelectorAll('[data-nav-couple], [data-testid^="couple-"]'));
  const spouseCountByPersonId = new Map();

  for (const group of coupleGroups) {
    const tiles = Array.from(group.querySelectorAll('[data-nav-tile]'));
    const idsInGroup = new Set();
    for (const tile of tiles) {
      const link = tile.querySelector('a[href*="/tree/person/"]');
      const match = link?.getAttribute('href')?.match(/\/tree\/person\/([A-Z0-9-]+)/i);
      if (match) idsInGroup.add(match[1].toUpperCase());
    }
    for (const id of idsInGroup) {
      spouseCountByPersonId.set(id, Math.max(spouseCountByPersonId.get(id) || 0, idsInGroup.size - 1));
    }
  }

  // Coleta todas as pessoas renderizadas no DOM
  const personEls = Array.from(document.querySelectorAll('[data-testid="person"]'));
  const byId = new Map();

  for (const el of personEls) {
    const link = el.querySelector('a[href*="/tree/person/"]');
    const href = link?.getAttribute('href') || '';
    const idMatch = href.match(/\/tree\/person\/([A-Z0-9-]+)/i);
    const id = idMatch ? idMatch[1].toUpperCase() : null;

    const part1 = el.querySelector('[data-testid="namePart1"]')?.textContent?.trim() || '';
    const part2 = el.querySelector('[data-testid="namePart2"]')?.textContent?.trim() || '';
    const fullNameFromParts = [part1, part2].filter(Boolean).join(' ').trim();

    const rawTitle = el.getAttribute('title') || '';
    const titleLines = rawTitle.split('\n').map(s => s.trim()).filter(Boolean);
    const titleNameLine = titleLines[0]?.split('·')[0]?.trim() || '';
    const name = (fullNameFromParts || titleNameLine || 'Sem nome').replace(/\s+/g, ' ');

    const datesLine = titleLines[1]?.split('·')[0]?.trim() || '';

    const tileWrapper = el.closest('[sex]');
    const sexAttr = (tileWrapper?.getAttribute('sex') || '').toUpperCase();
    const sex = sexAttr === 'MALE' ? 'Masculino' : sexAttr === 'FEMALE' ? 'Feminino' : 'Não informado';

    const words = name.split(/\s+/).filter(Boolean);
    const isSingleName = words.length <= 1;
    const spouseCount = id ? (spouseCountByPersonId.get(id) ?? 0) : 0;
    const noSpouseListed = spouseCount === 0;

    const key = id || `${name}__${datesLine}`;
    if (!byId.has(key)) {
      byId.set(key, {
        id: id || '',
        name,
        sex,
        datesOrStatus: datesLine,
        singleName: isSingleName,
        noSpouseListed,
        flags: [
          ...(isSingleName ? ['nome_simples'] : []),
          ...(noSpouseListed ? ['sem_conjuge_listado'] : [])
        ],
        url: href ? new URL(href, location.origin).href : ''
      });
    }
  }

  const people = Array.from(byId.values());

  // Gera CSV
  const headers = ['id', 'name', 'sex', 'datesOrStatus', 'singleName', 'noSpouseListed', 'flags', 'url'];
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
      esc(p.url)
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

  console.table(people.map(({ id, name, sex, datesOrStatus, flags }) => ({
    id, name, sex, datesOrStatus, flags: flags.join(', ')
  })));
  console.log(`Total coletado: ${people.length} pessoas. Arquivos JSON e CSV baixados.`);
})();