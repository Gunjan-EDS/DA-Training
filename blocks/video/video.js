/**
 * Extracts a YouTube video ID from a supported URL.
 *
 * @param {string} value YouTube video URL
 * @returns {string|null} YouTube video ID
 */
function getYouTubeId(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    let videoId = null;

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      videoId = url.pathname.split('/')[1];
    } else if (host === 'youtube.com'
      || host === 'www.youtube.com'
      || host === 'm.youtube.com'
      || host === 'www.youtube-nocookie.com'
      || host === 'youtube-nocookie.com') {
      if (url.pathname === '/watch') {
        videoId = url.searchParams.get('v');
      } else if (
        url.pathname.startsWith('/embed/')
        || url.pathname.startsWith('/shorts/')
        || url.pathname.startsWith('/live/')
      ) {
        videoId = url.pathname.split('/')[2];
      }
    }

    if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return videoId;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Creates a YouTube iframe.
 *
 * @param {string} videoId YouTube video ID
 * @param {string} title Accessible video title
 * @returns {HTMLIFrameElement} YouTube iframe
 */
function createVideoIframe(videoId, title) {
  const iframe = document.createElement('iframe');

  iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`;
  iframe.title = title;

  iframe.setAttribute(
    'allow',
    'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share',
  );

  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');

  return iframe;
}

/**
 * Decorates the Video block.
 *
 * @param {Element} block The video block element
 */
export default function decorate(block) {
  const link = block.querySelector('a[href]');

  if (!link) return;

  const videoId = getYouTubeId(link.href);

  if (!videoId) return;

  const title = block.querySelector('h2, h3, h4')?.textContent.trim()
    || link.textContent.trim()
    || 'YouTube video';

  const container = document.createElement('div');
  container.className = 'video-container';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'video-play-button';

  button.setAttribute('aria-label', `Play ${title}`);

  const thumbnail = document.createElement('img');
  thumbnail.className = 'video-thumbnail';
  thumbnail.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  thumbnail.alt = '';
  thumbnail.loading = 'lazy';
  thumbnail.decoding = 'async';

  const playIcon = document.createElement('span');
  playIcon.className = 'video-play-icon';
  playIcon.setAttribute('aria-hidden', 'true');
  playIcon.textContent = '▶';

  button.append(thumbnail, playIcon);

  button.addEventListener('click', () => {
    const iframe = createVideoIframe(videoId, title);

    container.replaceChildren(iframe);
    iframe.focus();
  }, { once: true });

  container.append(button);

  block.replaceChildren(container);
}
