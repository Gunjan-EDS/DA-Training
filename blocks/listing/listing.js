import { createOptimizedPicture, readBlockConfig } from '../../scripts/aem.js';
import { placeholders } from '../../scripts/placeholders.js';

const DEFAULT_PAGE_SIZE = 6;
const FETCH_ALL_LIMIT = 1000;
const CACHE_PREFIX = 'listing:';

const DEFAULT_LABELS = {
  'read-more': 'Read more',
  'no-results': 'No results found.',
  'load-error': 'The list could not be loaded.',
  'try-again': 'Try again',
  previous: 'Previous',
  next: 'Next',
};

const LINK_FIELDS = ['path', 'url'];
const IMAGE_FIELD = 'image';

/**
 * Normalises a readBlockConfig value (string, array or undefined) to a trimmed string.
 * @param {string|string[]|undefined} value The config value
 * @returns {string} The string value
 */
function asString(value) {
  if (Array.isArray(value)) return value.join(',').trim();
  if (value === undefined || value === null) return '';
  return `${value}`.trim();
}

/**
 * Reads and validates the author's key/value table.
 * @param {Element} block The block element
 * @returns {object} The listing config
 */
function readConfig(block) {
  let raw = {};
  try {
    raw = readBlockConfig(block) || {};
  } catch (e) {
    raw = {};
  }
  const fields = asString(raw.fields).split(',').map((f) => f.trim()).filter(Boolean);
  const sortRaw = asString(raw.sort);
  const descending = sortRaw.startsWith('-');
  const sortField = descending ? sortRaw.slice(1).trim() : sortRaw;
  const filterRaw = asString(raw.filter);
  const eq = filterRaw.indexOf('=');
  const filter = eq > 0
    ? { field: filterRaw.slice(0, eq).trim(), value: filterRaw.slice(eq + 1).trim().toLowerCase() }
    : null;
  const size = parseInt(asString(raw['page-size']), 10);
  return {
    source: asString(raw.source),
    sheet: asString(raw.sheet),
    fields,
    sort: sortField ? { field: sortField, descending } : null,
    filter: filter && filter.field ? filter : null,
    pageSize: Number.isFinite(size) && size > 0 ? size : DEFAULT_PAGE_SIZE,
  };
}

/**
 * Builds the request URL for a sheet JSON / query index.
 * @returns {string} The absolute URL
 */
function buildUrl(source, sheet, offset, limit) {
  const url = new URL(source, window.location.href);
  if (sheet) url.searchParams.set('sheet', sheet);
  url.searchParams.set('offset', `${offset}`);
  url.searchParams.set('limit', `${limit}`);
  return url.href;
}

function readCache(url) {
  try {
    const cached = window.sessionStorage.getItem(`${CACHE_PREFIX}${url}`);
    return cached ? JSON.parse(cached) : null;
  } catch (e) {
    return null;
  }
}

function writeCache(url, json) {
  try {
    window.sessionStorage.setItem(`${CACHE_PREFIX}${url}`, JSON.stringify(json));
  } catch (e) {
    // storage full or unavailable: caching is best effort only
  }
}

async function fetchJson(url, bypassCache) {
  if (!bypassCache) {
    const cached = readCache(url);
    if (cached) return cached;
  }
  const resp = await fetch(url, bypassCache ? { cache: 'reload' } : {});
  if (!resp.ok) throw new Error(`listing: ${resp.status} for ${url}`);
  const json = await resp.json();
  writeCache(url, json);
  return json;
}

/**
 * Extracts the rows of a single-sheet or multi-sheet JSON response.
 * Multi-sheet JSON has its tabs as top-level keys (listed in ":names").
 * @returns {{rows: object[], total: number}} The rows and the reported total
 */
function extractRows(json, sheet) {
  if (!json || typeof json !== 'object') throw new Error('listing: invalid JSON');
  let tab = json;
  if (!Array.isArray(json.data)) {
    const names = Array.isArray(json[':names'])
      ? json[':names']
      : Object.keys(json).filter((k) => !k.startsWith(':'));
    const tabs = names.filter((n) => json[n] && Array.isArray(json[n].data));
    let name = tabs[0];
    if (sheet) {
      name = tabs.find((n) => n.toLowerCase() === sheet.toLowerCase());
      if (!name) throw new Error(`listing: sheet "${sheet}" not found`);
    }
    tab = name ? json[name] : { data: [] };
  }
  const rows = (Array.isArray(tab.data) ? tab.data : [])
    .filter((row) => row && typeof row === 'object');
  const total = Number.isFinite(Number(tab.total)) ? Number(tab.total) : rows.length;
  return { rows, total: Math.max(total, rows.length) };
}

/**
 * Returns the value of a row column, matching the column name case-insensitively.
 */
function cell(row, field) {
  if (!row || !field) return '';
  let value = row[field];
  if (value === undefined) {
    const key = Object.keys(row).find((k) => k.toLowerCase() === field.toLowerCase());
    value = key ? row[key] : '';
  }
  return value === undefined || value === null ? '' : `${value}`;
}

function applyFilterSort(rows, config) {
  let result = rows;
  if (config.filter) {
    const { field, value } = config.filter;
    result = result.filter((row) => cell(row, field).toLowerCase().includes(value));
  }
  if (config.sort) {
    const { field, descending } = config.sort;
    const direction = descending ? -1 : 1;
    result = [...result].sort((a, b) => direction * cell(a, field)
      .localeCompare(cell(b, field), undefined, { numeric: true, sensitivity: 'base' }));
  }
  return result;
}

/**
 * Returns a safe http(s) URL for a value, or null.
 */
function safeUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url : null;
  } catch (e) {
    return null;
  }
}

function buildImage(value) {
  const url = safeUrl(value);
  if (!url) return null;
  const sameOrigin = url.origin === window.location.origin;
  const isSvg = url.pathname.toLowerCase().endsWith('.svg');
  if (sameOrigin && !isSvg) {
    return createOptimizedPicture(url.href, '', false, [{ width: '750' }]);
  }
  const img = document.createElement('img');
  img.src = url.href;
  img.alt = '';
  img.loading = 'lazy';
  return img;
}

function labelFor(field) {
  return field.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * Renders one row as a card.
 */
function buildCard(row, fields, labels) {
  const li = document.createElement('li');
  li.className = 'listing-card';

  const linkField = fields.find((f) => LINK_FIELDS.includes(f.toLowerCase()));
  const imageField = fields.find((f) => f.toLowerCase() === IMAGE_FIELD);
  const textFields = fields.filter((f) => f !== linkField && f !== imageField);
  const [titleField, ...bodyFields] = textFields;
  const href = linkField ? safeUrl(cell(row, linkField)) : null;

  if (imageField) {
    const image = buildImage(cell(row, imageField));
    if (image) {
      const media = document.createElement('div');
      media.className = 'listing-card-image';
      media.append(image);
      li.append(media);
    }
  }

  const body = document.createElement('div');
  body.className = 'listing-card-body';
  const titleText = cell(row, titleField) || (href ? href.pathname : '');

  if (titleText) {
    const title = document.createElement('h3');
    title.className = 'listing-card-title';
    if (href) {
      const a = document.createElement('a');
      a.href = href.href;
      a.textContent = titleText;
      title.append(a);
    } else {
      title.textContent = titleText;
    }
    body.append(title);
  }

  const values = bodyFields
    .map((field) => ({ field, value: cell(row, field) }))
    .filter(({ value }) => value.trim() !== '');
  if (values.length) {
    const dl = document.createElement('dl');
    dl.className = 'listing-card-fields';
    values.forEach(({ field, value }) => {
      const item = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = labelFor(field);
      const dd = document.createElement('dd');
      dd.textContent = value;
      item.append(dt, dd);
      dl.append(item);
    });
    body.append(dl);
  }

  if (href) {
    const more = document.createElement('p');
    more.className = 'listing-card-more';
    const a = document.createElement('a');
    a.href = href.href;
    a.textContent = labels['read-more'];
    if (titleText) a.setAttribute('aria-label', `${labels['read-more']}: ${titleText}`);
    more.append(a);
    body.append(more);
  }

  li.append(body);
  return li;
}

function buildSkeleton(count) {
  return Array.from({ length: Math.min(count, 6) }, () => {
    const li = document.createElement('li');
    li.className = 'listing-card listing-skeleton';
    li.setAttribute('aria-hidden', 'true');
    ['title', 'line', 'line'].forEach((kind) => {
      const bar = document.createElement('span');
      bar.className = `listing-skeleton-${kind}`;
      li.append(bar);
    });
    return li;
  });
}

function button(text, className) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = text;
  return btn;
}

export default async function decorate(block) {
  const config = readConfig(block);
  const fetched = await placeholders();
  const labels = { ...DEFAULT_LABELS };
  Object.keys(DEFAULT_LABELS).forEach((key) => {
    if (fetched && typeof fetched[key] === 'string' && fetched[key].trim()) labels[key] = fetched[key];
  });

  const list = document.createElement('ul');
  list.className = 'listing-list';

  const status = document.createElement('p');
  status.className = 'listing-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const retry = button(labels['try-again'], 'listing-retry button');
  retry.hidden = true;

  const nav = document.createElement('nav');
  nav.className = 'listing-pagination';
  nav.hidden = true;
  const prev = button(labels.previous, 'listing-prev button secondary');
  const pageInfo = document.createElement('span');
  pageInfo.className = 'listing-page-info';
  const next = button(labels.next, 'listing-next button secondary');
  nav.append(prev, pageInfo, next);

  block.replaceChildren(status, retry, list, nav);

  // client mode: all rows kept in memory; server mode: one page per request
  const clientMode = Boolean(config.filter || config.sort);
  const state = {
    page: 1,
    totalPages: 1,
    allRows: null,
    request: 0,
  };

  const setLoading = (loading) => {
    if (loading) {
      block.setAttribute('aria-busy', 'true');
      block.classList.add('is-loading');
      block.classList.remove('is-error', 'is-empty');
      list.replaceChildren(...buildSkeleton(config.pageSize));
      retry.hidden = true;
      status.textContent = '';
      status.classList.remove('listing-sr-only');
    } else {
      block.removeAttribute('aria-busy');
      block.classList.remove('is-loading');
    }
  };

  const showError = () => {
    setLoading(false);
    block.classList.add('is-error');
    list.replaceChildren();
    nav.hidden = true;
    status.classList.remove('listing-sr-only');
    status.textContent = labels['load-error'];
    retry.hidden = false;
  };

  const renderPage = (rows, total) => {
    setLoading(false);
    state.totalPages = Math.max(1, Math.ceil(total / config.pageSize));
    if (!rows.length) {
      block.classList.add('is-empty');
      list.replaceChildren();
      nav.hidden = true;
      status.classList.remove('listing-sr-only');
      status.textContent = labels['no-results'];
      return;
    }
    const fields = config.fields.length
      ? config.fields
      : Object.keys(rows[0]).filter((k) => !k.startsWith(':'));
    list.replaceChildren(...rows.map((row) => buildCard(row, fields, labels)));
    const pageText = `Page ${state.page} of ${state.totalPages}`;
    pageInfo.textContent = pageText;
    // announced to screen readers only; the visible copy is in the pagination
    status.textContent = state.totalPages > 1 ? pageText : '';
    status.classList.add('listing-sr-only');
    nav.hidden = state.totalPages <= 1;
    const focused = document.activeElement;
    prev.disabled = state.page <= 1;
    next.disabled = state.page >= state.totalPages;
    if (focused === prev && prev.disabled) next.focus();
    if (focused === next && next.disabled) prev.focus();
  };

  const renderFromMemory = () => {
    const start = (state.page - 1) * config.pageSize;
    renderPage(state.allRows.slice(start, start + config.pageSize), state.allRows.length);
  };

  const load = async (bypassCache = false) => {
    if (!config.source) {
      showError();
      return;
    }
    if (state.allRows) {
      renderFromMemory();
      return;
    }
    state.request += 1;
    const { request } = state;
    setLoading(true);
    try {
      const offset = clientMode ? 0 : (state.page - 1) * config.pageSize;
      const limit = clientMode ? FETCH_ALL_LIMIT : config.pageSize;
      const url = buildUrl(config.source, config.sheet, offset, limit);
      const json = await fetchJson(url, bypassCache);
      if (request !== state.request) return;
      const { rows, total } = extractRows(json, config.sheet);
      if (clientMode || rows.length > config.pageSize) {
        // the source ignored offset/limit (e.g. a static file) or we need all rows
        state.allRows = applyFilterSort(rows, config);
        renderFromMemory();
      } else {
        renderPage(rows, total);
      }
    } catch (e) {
      if (request === state.request) showError();
    }
  };

  prev.addEventListener('click', () => {
    if (state.page <= 1) return;
    state.page -= 1;
    load();
  });
  next.addEventListener('click', () => {
    if (state.page >= state.totalPages) return;
    state.page += 1;
    load();
  });
  retry.addEventListener('click', () => {
    state.allRows = null;
    load(true);
  });

  // not awaited, so the block (with its loading skeleton) is shown while data loads
  load();
}
