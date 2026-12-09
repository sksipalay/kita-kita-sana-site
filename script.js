document.addEventListener('DOMContentLoaded', () => {
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  const menuToggle = document.querySelector('.menu-toggle');
  const mainNav = document.getElementById('main-nav');

  if (menuToggle && mainNav) {
    const closeMenu = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.querySelector('.sr-only').textContent = 'Open navigation menu';
      mainNav.classList.remove('is-open');
    };

    menuToggle.addEventListener('click', () => {
      const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!isExpanded));
      menuToggle.querySelector('.sr-only').textContent = isExpanded
        ? 'Open navigation menu'
        : 'Close navigation menu';
      mainNav.classList.toggle('is-open', !isExpanded);
    });

    mainNav.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('a')) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menuToggle.focus();
      }
    });
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    document.querySelectorAll('.hero-copy, .hero-visual').forEach((element, index) => {
      element.classList.add('is-entering');
      element.style.setProperty('--enter-delay', `${index * 120}ms`);
    });

    if ('IntersectionObserver' in window) {
      const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15, rootMargin: '0px 0px -32px 0px' });

      document.querySelectorAll('.embed-card').forEach((card, index) => {
        card.classList.add('reveal-on-scroll');
        card.style.setProperty('--reveal-delay', `${index * 100}ms`);
        revealObserver.observe(card);
      });
    }
  }

  initLatestPlatformPreviews();
});

const YOUTUBE_PLAYLIST_IDS = [
  'UULFCGK623Ae1fLL8K-JY6M1_g',
  'UUCGK623Ae1fLL8K-JY6M1_g',
];
const SPOTIFY_SHOW_URL = 'https://open.spotify.com/show/20NFEv3Te8ngcEDADzQLLU';

/**
 * Fetch and parse JSON from an HTTP endpoint.
 * @param {string} url
 * @returns {Promise<any>}
 */
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
}

/**
 * Load a JSONP endpoint as a fallback when direct fetch is blocked by origin policy (e.g. file://).
 * @param {string} url
 * @returns {Promise<any>}
 */
function fetchJsonp(url) {
  return new Promise((resolve, reject) => {
    const callbackName = `__kksJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const separator = url.includes('?') ? '&' : '?';

    const cleanup = () => {
      delete window[callbackName];
      script.remove();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('JSONP request timed out'));
    }, 8000);

    window[callbackName] = (payload) => {
      window.clearTimeout(timer);
      cleanup();
      resolve(payload);
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('JSONP script failed to load'));
    };

    script.src = `${url}${separator}callback=${encodeURIComponent(callbackName)}`;
    document.head.appendChild(script);
  });
}

/**
 * Validate that a URL uses http or https before assigning it to DOM attributes.
 * @param {string | undefined} value
 * @returns {string | null}
 */
function safeHttpUrl(value) {
  if (!value) {
    return null;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Split an episode title into card title and guest subtitle when formatted with "With ...".
 * @param {string} rawTitle
 * @param {string} fallbackDescription
 * @returns {{ title: string, description: string }}
 */
function formatEpisodeCopy(rawTitle, fallbackDescription) {
  const cleaned = rawTitle.trim();
  const match = cleaned.match(/^(.+?)\s+(with\s+.+)$/i);
  if (!match) {
    return { title: cleaned, description: fallbackDescription };
  }

  const guestLine = match[2].charAt(0).toUpperCase() + match[2].slice(1);
  return { title: match[1].trim(), description: guestLine };
}

/**
 * Update a platform preview card in the Latest updates section.
 * @param {HTMLAnchorElement | null} card
 * @param {{ href?: string, thumbnailUrl?: string, title?: string, description?: string, ariaLabel?: string }} details
 */
function updatePreviewCard(card, details) {
  if (!card) {
    return;
  }

  const safeHref = safeHttpUrl(details.href);
  if (safeHref) {
    card.href = safeHref;
  }

  if (details.ariaLabel) {
    card.setAttribute('aria-label', details.ariaLabel);
  }

  const safeThumb = safeHttpUrl(details.thumbnailUrl);
  const imgEl = card.querySelector('.preview-art img');
  if (imgEl && safeThumb) {
    imgEl.src = safeThumb;
  }

  const titleEl = card.querySelector('.preview-title');
  if (titleEl && details.title) {
    titleEl.textContent = details.title;
  }

  const descEl = card.querySelector('.preview-description');
  if (descEl && details.description) {
    descEl.textContent = details.description;
  }
}

/**
 * Fetch the latest YouTube upload using official oEmbed, falling back to RSS JSONP if needed.
 * @param {string} playlistId
 * @returns {Promise<{ href: string, thumbnailUrl: string, title: string, description: string, ariaLabel: string }>}
 */
async function fetchLatestYouTubeFromPlaylist(playlistId) {
  const playlistUrl = `https://www.youtube.com/playlist?list=${playlistId}`;
  try {
    const playlistOembed = await fetchJson(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(playlistUrl)}&format=json`,
    );
    const match = typeof playlistOembed.thumbnail_url === 'string'
      ? playlistOembed.thumbnail_url.match(/\/vi\/([a-zA-Z0-9_-]{11})\//)
      : null;

    if (!match) {
      throw new Error('Could not extract latest video ID from playlist oEmbed');
    }

    const videoId = match[1];
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const videoOembed = await fetchJson(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl)}&format=json`,
    );

    const rawTitle = videoOembed.title || playlistOembed.title;
    const { title, description } = formatEpisodeCopy(rawTitle, 'Watch Kita Kita Sana on YouTube');
    return {
      href: videoUrl,
      thumbnailUrl: videoOembed.thumbnail_url || playlistOembed.thumbnail_url,
      title,
      description,
      ariaLabel: `Watch ${rawTitle} on YouTube`,
    };
  } catch {
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`;
    const rssData = await fetchJsonp(
      `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`,
    );
    const latest = rssData?.status === 'ok' ? rssData.items?.[0] : null;
    if (!latest?.link || !latest?.title) {
      throw new Error('Latest YouTube item unavailable in RSS feed');
    }

    const guidMatch = typeof latest.guid === 'string'
      ? latest.guid.match(/yt:video:([a-zA-Z0-9_-]{11})/)
      : null;
    const thumbnailUrl = latest.thumbnail
      || (guidMatch ? `https://i.ytimg.com/vi/${guidMatch[1]}/hqdefault.jpg` : '');

    const { title, description } = formatEpisodeCopy(latest.title, 'Watch Kita Kita Sana on YouTube');
    return {
      href: latest.link,
      thumbnailUrl,
      title,
      description,
      ariaLabel: `Watch ${latest.title} on YouTube`,
    };
  }
}

async function refreshYouTubePreview(card) {
  for (const playlistId of YOUTUBE_PLAYLIST_IDS) {
    try {
      const latest = await fetchLatestYouTubeFromPlaylist(playlistId);
      updatePreviewCard(card, latest);
      return;
    } catch {
      // Try next playlist fallback.
    }
  }
}

async function refreshSpotifyPreview(card) {
  const data = await fetchJson(
    `https://open.spotify.com/oembed?url=${encodeURIComponent(SPOTIFY_SHOW_URL)}`,
  );
  if (!data?.title && !data?.thumbnail_url) {
    return;
  }

  const formatted = data.title
    ? formatEpisodeCopy(data.title, 'Listen to Kita Kita Sana on Spotify')
    : { title: undefined, description: undefined };

  updatePreviewCard(card, {
    thumbnailUrl: data.thumbnail_url,
    title: formatted.title,
    description: formatted.description,
    ariaLabel: data.title ? `Listen to ${data.title} on Spotify` : undefined,
  });
}

function initLatestPlatformPreviews() {
  const youtubeCard = document.querySelector('[data-latest-platform="youtube"]');
  const spotifyCard = document.querySelector('[data-latest-platform="spotify"]');

  if (youtubeCard) {
    refreshYouTubePreview(youtubeCard).catch(() => {});
  }
  if (spotifyCard) {
    refreshSpotifyPreview(spotifyCard).catch(() => {});
  }
}
