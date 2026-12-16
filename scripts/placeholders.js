/**
 * Shared placeholder helper.
 * Reads the site's placeholders sheet (Key / Text columns) and returns a
 * Key -> Text map. Never throws: any failure resolves to an empty map so
 * callers can always fall back to their own defaults.
 */

const LANGUAGES = ['en', 'fr', 'de'];
const cache = {};

/**
 * Returns the language prefix of the current page ('/en', '/fr', '/de')
 * when the first path segment is a supported language, otherwise ''.
 * @param {string} [pathname] Path to inspect, defaults to the current page
 * @returns {string} The language prefix
 */
export function langPrefix(pathname = window.location.pathname) {
  const [first] = (pathname || '').split('/').filter(Boolean);
  const segment = (first || '').toLowerCase();
  return LANGUAGES.includes(segment) ? `/${segment}` : '';
}

/**
 * Turns a sheet JSON response into a Key -> Text map.
 * Supports single-sheet ({ data: [] }) and multi-sheet JSON (first tab used).
 * @param {object} json The parsed sheet JSON
 * @returns {object} The Key -> Text map
 */
function toMap(json) {
  if (!json || typeof json !== 'object') return {};
  let rows = json.data;
  if (!Array.isArray(rows)) {
    const names = Array.isArray(json[':names']) ? json[':names'] : Object.keys(json);
    const name = names.find((n) => json[n] && Array.isArray(json[n].data));
    rows = name ? json[name].data : [];
  }
  return rows.reduce((map, row) => {
    if (!row || typeof row !== 'object') return map;
    const key = row.Key ?? row.key;
    const text = row.Text ?? row.text;
    if (key && text !== undefined && text !== null && `${text}` !== '') {
      map[`${key}`.trim()] = `${text}`;
    }
    return map;
  }, {});
}

async function fetchMap(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`placeholders: ${resp.status} for ${url}`);
  return toMap(await resp.json());
}

/**
 * Fetches the placeholders of the current language (`${prefix}/placeholders.json`),
 * falling back to the root /placeholders.json. The result is cached per prefix.
 * @param {string} [prefix] Language prefix, defaults to langPrefix()
 * @returns {Promise<object>} The Key -> Text map ({} on any error)
 */
export async function placeholders(prefix = langPrefix()) {
  if (!cache[prefix]) {
    cache[prefix] = (async () => {
      try {
        return await fetchMap(`${prefix}/placeholders.json`);
      } catch (e) {
        if (!prefix) return {};
        try {
          return await fetchMap('/placeholders.json');
        } catch (e2) {
          return {};
        }
      }
    })();
  }
  return cache[prefix];
}
