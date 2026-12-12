(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var key = (script.getAttribute('data-integration') || '').trim();
  var targetSelector = (script.getAttribute('data-target') || '').trim();
  var height = Number(script.getAttribute('data-height') || 860);
  var base = new URL(script.src, document.baseURI);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
    console.error('[Silentra Embed] Invalid integration identifier.');
    return;
  }
  var target = null;
  try { target = targetSelector ? document.querySelector(targetSelector) : null; }
  catch (_) { /* Invalid selector is handled below. */ }
  if (!target) {
    console.error('[Silentra Embed] Target element not found.');
    return;
  }
  if (!Number.isFinite(height) || height < 480 || height > 1600) height = 860;
  var frame = document.createElement('iframe');
  frame.title = 'Marcação online';
  frame.src = new URL('/embed/booking/' + encodeURIComponent(key), base.origin).toString();
  frame.loading = 'lazy';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allow = 'payment';
  frame.style.width = '100%';
  frame.style.height = height + 'px';
  frame.style.border = '0';
  frame.style.display = 'block';
  frame.style.background = 'transparent';
  frame.style.colorScheme = 'normal';
  frame.setAttribute('aria-label', 'Sistema de marcações Silentra');
  target.replaceChildren(frame);
  window.addEventListener('message', function (event) {
    if (event.origin !== base.origin || event.source !== frame.contentWindow) return;
    if (!event.data || event.data.type !== 'silentra:booking-completed') return;
    target.dispatchEvent(new CustomEvent('silentra:booking-completed', {
      bubbles: true,
      detail: { slug: event.data.slug }
    }));
  });
})();
