(() => {
  'use strict';
  const config = window.SITE_CONFIG;
  const data = window.PHY_EVO_RESULTS;
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const safeUrl = (value) => { try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
  if (config.title) {
    const title = $('.paper-title');
    const split = config.title.indexOf(':');
    if (split >= 0) {
      const main = document.createElement('span');
      const subtitle = document.createElement('span');
      main.className = subtitle.className = 'title-line';
      main.textContent = config.title.slice(0, split + 1);
      subtitle.textContent = config.title.slice(split + 1).trim();
      title.replaceChildren(main, document.createTextNode(' '), subtitle);
    } else {
      title.textContent = config.title;
    }
  }
  if (config.authors.length) {
    const authors = $('#authors');
    const names = document.createElement('p');
    names.className = 'author-names';
    config.authors.forEach((author, index) => {
      if (index) names.append(document.createTextNode(', '));
      const url = safeUrl(author.url);
      const name = document.createElement(url ? 'a' : 'span');
      name.textContent = author.name;
      if (url) { name.href = url; name.target = '_blank'; name.rel = 'noopener noreferrer'; }
      names.append(name);
      const marker = document.createElement('sup');
      marker.textContent = [author.affiliationId, author.corresponding ? '✉' : ''].filter(Boolean).join(',');
      names.append(marker);
    });
    authors.append(names);
    const institutions = new Map(config.authors.filter(a => a.affiliation).map(a => [a.affiliationId, a.affiliation]));
    institutions.forEach((institution, id) => {
      const line = document.createElement('p'); line.className = 'affiliations';
      const marker = document.createElement('sup'); marker.textContent = id;
      line.append(marker, document.createTextNode(institution)); authors.append(line);
    });
    if (config.authors.some(a => a.corresponding)) {
      const line = document.createElement('p'); line.className = 'corresponding';
      const note = document.createElement('em'); note.textContent = '✉ Corresponding author';
      line.append(note); authors.append(line);
    }
    authors.hidden = false;
  }
  for (const kind of ['dataset', 'code']) {
    const url = safeUrl(config[`${kind}Url`]);
    const pill = $(`[data-resource="${kind}"]`);
    if (url) {
      pill.href = url; pill.target = '_blank'; pill.rel = 'noopener noreferrer';
      pill.removeAttribute('aria-disabled'); pill.removeAttribute('role'); pill.removeAttribute('tabindex');
      pill.querySelector('.soon')?.remove();
    } else {
      pill.removeAttribute('href');
      pill.setAttribute('aria-disabled', 'true');
      pill.title = `${kind.charAt(0).toUpperCase() + kind.slice(1)} coming soon`;
    }
  }

  function setupResults(root, withHSR) {
    const state = { family: 'predictive', criterion: 'sp' };
    const table = root.querySelector('table');
    const query = selector => root.querySelector(selector);
    const hsrKey = () => state.criterion === 'sp' ? 'hsrSp' : 'hsrIe';
    const models = () => data[state.family].filter(model => !withHSR || model[hsrKey()]);
    const headers = () => state.family === 'predictive'
      ? ['Model', 'PairAcc', 'VSA', 'AUC', 'Loc. MAE', state.criterion.toUpperCase()]
      : ['Model', 'PA', state.criterion === 'sp' ? 'AC' : 'MC', state.criterion === 'sp' ? 'TC' : 'IC', state.criterion.toUpperCase()];
    const format = (value, index) => value.toFixed(state.family === 'predictive' && index === 3 ? 3 : 2);

    function modelRow(model, corrected) {
      const values = model[corrected ? hsrKey() : state.criterion];
      const row = document.createElement('tr');
      if (withHSR) row.className = corrected ? 'hsr-row' : 'baseline-row';
      const name = document.createElement('th'); name.scope = 'row';
      name.textContent = corrected ? '+ HSR' : model.name;
      if (corrected) name.setAttribute('aria-label', `${model.name} + HSR`);
      if (model.diagnostic) {
        const tag = document.createElement('span'); tag.className = 'diagnostic';
        tag.textContent = 'Diagnostic only'; name.append(tag);
      }
      row.append(name);
      values.forEach((value, index) => {
        const cell = document.createElement('td'); cell.textContent = format(value, index);
        if (index === values.length - 1) {
          cell.className = 'score';
          if (corrected) {
            const delta = Number((value - model[state.criterion][index]).toFixed(2));
            const change = document.createElement('span');
            change.className = `delta ${delta > 0 ? 'gain' : delta < 0 ? 'loss' : 'neutral'}`;
            change.textContent = ` (${delta > 0 ? '+' : ''}${delta.toFixed(2)})`;
            cell.append(change);
          }
        }
        row.append(cell);
      });
      return row;
    }

    function render() {
      root.dataset.activeCriterion = state.criterion;
      const predictive = state.family === 'predictive';
      table.querySelector('caption').textContent = `${predictive ? 'Predictive' : 'Generative'} models · ${state.criterion === 'sp' ? 'State Persistence' : 'Interaction Evolution'}`;
      const head = document.createElement('tr');
      headers().forEach(label => { const cell = document.createElement('th'); cell.scope = 'col'; cell.textContent = label; head.append(cell); });
      table.querySelector('thead').replaceChildren(head);
      const rows = [];
      let group = '';
      models().forEach(model => {
        if (!withHSR && model.group && model.group !== group) {
          group = model.group;
          const row = document.createElement('tr'); row.className = 'group-row';
          const cell = document.createElement('th'); cell.colSpan = headers().length;
          cell.scope = 'rowgroup'; cell.textContent = group; row.append(cell); rows.push(row);
        }
        rows.push(modelRow(model, false));
        if (withHSR) rows.push(modelRow(model, true));
      });
      table.querySelector('tbody').replaceChildren(...rows);
      query('[data-note]').textContent = predictive
        ? '300 pairs per criterion. SP/IE requires both PairAcc and VSA to pass. All values are percentages except Loc. MAE (lower is better). DINO-Foresight is diagnostic only.'
        : state.criterion === 'sp'
          ? '300 prompts. PA: Prompt Adherence; AC: Appearance Consistency; TC: Trajectory Consistency. SP requires all three judgments to pass. All scores are percentages.'
          : '300 prompts. PA: Prompt Adherence; MC: Motion Consistency; IC: Interaction Consistency. IE requires all three judgments to pass. All scores are percentages.';
    }

    for (const key of ['family', 'criterion']) {
      root.querySelectorAll(`[data-${key}]`).forEach(button => button.addEventListener('click', () => {
        state[key] = button.dataset[key];
        root.querySelectorAll(`[data-${key}]`).forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        render();
      }));
    }
    render();
  }
  setupResults($('#results'), false);
  setupResults($('#hsr-results'), true);
  const copyButton = $('.copy-citation');
  let copyReset;
  copyButton.addEventListener('click', async () => {
    const code = $('#bibtex-code');
    const status = $('.copy-status');
    clearTimeout(copyReset);
    try {
      await navigator.clipboard.writeText(code.textContent);
      copyButton.querySelector('span').textContent = 'Copied';
      status.textContent = 'BibTeX copied to clipboard.';
    } catch {
      const range = document.createRange(); range.selectNodeContents(code);
      const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
      status.textContent = 'Citation selected. Press Ctrl+C or Command+C to copy.';
    }
    copyReset = setTimeout(() => { copyButton.querySelector('span').textContent = 'Copy'; status.textContent = ''; }, 3500);
  });
  const dialog = $('#image-dialog');
  $$('[data-zoom]').forEach(button => button.addEventListener('click', () => {
    dialog.querySelector('img').src = button.dataset.zoom;
    dialog.querySelector('img').alt = button.dataset.caption;
    dialog.querySelector('p').textContent = button.dataset.caption;
    dialog.showModal();
  }));
  dialog.addEventListener('click', event => { if (event.target === dialog) { const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close(); } });
  $$('video').forEach(video => video.addEventListener('play', () => { $$('video').filter(other => other !== video).forEach(other => other.pause()); }));
})();
