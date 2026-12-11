(function () {
  'use strict';

  var script = document.currentScript;
  if (!script) return;

  var slug = (script.getAttribute('data-silentra-slug') || '').trim();
  var location = (script.getAttribute('data-silentra-location') || '').trim();
  var targetSelector = (script.getAttribute('data-silentra-target') || '').trim();
  var requestedHeight = Number(script.getAttribute('data-silentra-height') || 820);
  var baseUrl = (script.getAttribute('data-silentra-base-url') || 'https://barbers.silentra.me').trim();

  if (!/^[a-z0-9-]{1,120}$/.test(slug)) {
    console.error('[Silentra Embed] Invalid or missing data-silentra-slug.');
    return;
  }
  if (location && !/^[a-z0-9-]{1,120}$/.test(location)) {
    console.error('[Silentra Embed] Invalid data-silentra-location.');
    return;
  }

  var base;
  try {
    base = new URL(baseUrl);
  } catch (_error) {
    console.error('[Silentra Embed] Invalid data-silentra-base-url.');
    return;
  }
  if (base.protocol !== 'https:' && base.hostname !== 'localhost' && base.hostname !== '127.0.0.1') {
    console.error('[Silentra Embed] Booking origin must use HTTPS.');
    return;
  }

  var src = new URL('/booking-embed/' + encodeURIComponent(slug), base);
  src.searchParams.set('booking', '1');
  src.searchParams.set('embed', '1');
  if (location) src.searchParams.set('location', location);

  var container = null;
  if (targetSelector) {
    try {
      container = document.querySelector(targetSelector);
    } catch (_error) {
      console.error('[Silentra Embed] Invalid data-silentra-target selector.');
      return;
    }
    if (!container) {
      console.error('[Silentra Embed] data-silentra-target did not match an element.');
      return;
    }
  }
  if (!container) {
    container = document.createElement('div');
    container.className = 'silentra-booking-embed';
    if (script.parentNode && script.parentNode !== document.head) {
      script.parentNode.insertBefore(container, script.nextSibling);
    }
  }
  if (!container) return;

  var iframe = document.createElement('iframe');
  iframe.src = src.toString();
  iframe.title = 'Marcações online — Silentra';
  iframe.loading = 'lazy';
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.allow = 'payment';
  iframe.style.display = 'block';
  iframe.style.width = '100%';
  iframe.style.height = String(
    Number.isFinite(requestedHeight) ? Math.min(1600, Math.max(560, requestedHeight)) : 820
  ) + 'px';
  iframe.style.border = '0';
  iframe.style.borderRadius = '16px';
  iframe.style.background = 'transparent';
  iframe.setAttribute('data-silentra-booking-frame', '');

  container.appendChild(iframe);
  if (!container.isConnected) {
    if (document.body) {
      document.body.appendChild(container);
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        if (!container.isConnected && document.body) document.body.appendChild(container);
      }, { once: true });
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== base.origin || event.source !== iframe.contentWindow) return;
    if (!event.data || event.data.type !== 'silentra:booking-completed') return;
    container.dispatchEvent(new CustomEvent('silentra:booking-completed', {
      bubbles: true,
      detail: { slug: slug, location: location || null }
    }));
  });
})();
