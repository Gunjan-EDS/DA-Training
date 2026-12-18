/* Dynamic Media (OpenAPI) links → responsive <picture> */
const DM_PATH = /^\/adobe\/assets\/urn:aaid:aem:[^/]+\/as\/[^/]+$/;

export function isDmLink(a) {
  try {
    const u = new URL(a.href);
    return /^delivery-p\d+-e\d+\.adobeaemcloud\.com$/.test(u.hostname) && DM_PATH.test(u.pathname);
  } catch (e) { return false; }
}

/* Same breakpoints as createOptimizedPicture in aem.js */
const BREAKPOINTS = [{ media: '(min-width: 600px)', width: 2000 }, { width: 750 }];

function dmUrl(href, width, ext) {
  const u = new URL(href);
  if (ext) u.pathname = u.pathname.replace(/\.[a-z0-9]+$/i, `.${ext}`);
  u.searchParams.set('width', width);
  u.searchParams.set('quality', '80');
  return u.toString(); // keeps a smartcrop=… parameter from the picker
}

export function createDmPicture(href, alt = '', eager = false, breakpoints = BREAKPOINTS) {
  const picture = document.createElement('picture');
  breakpoints.forEach((bp) => {
    const source = document.createElement('source');
    source.type = 'image/webp';
    source.srcset = dmUrl(href, bp.width, 'webp');
    if (bp.media) source.media = bp.media;
    picture.append(source);
  });
  const img = document.createElement('img');
  img.src = dmUrl(href, breakpoints[breakpoints.length - 1].width, 'jpg');
  img.alt = alt;
  img.loading = eager ? 'eager' : 'lazy';
  if (eager) img.fetchPriority = 'high';
  // Fallback: asset missing, unapproved or expired → hide the image, keep the layout clean
  img.addEventListener('error', () => {
    picture.classList.add('dm-missing');
    img.alt = alt || 'Image not available';
  }, { once: true });
  picture.append(img);
  return picture;
}

/* Replace DM image links in the main content (documents such as PDFs stay links) */
export function decorateDmImages(main) {
  let first = true;
  main.querySelectorAll('a[href]').forEach((a) => {
    if (!isDmLink(a)) return;
    const path = new URL(a.href).pathname.toLowerCase();
    if (!/\.(avif|jpe?g|png|webp|gif|tiff?)$/.test(path)) return; // not an image
    const alt = (a.textContent.trim() === a.href ? '' : a.textContent.trim());
    const picture = createDmPicture(a.href, alt, first);
    first = false;
    const p = a.closest('p');
    (p && p.textContent.trim() === a.textContent.trim() ? p : a).replaceWith(picture);
  });
}
