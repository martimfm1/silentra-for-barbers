(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var key = (script.getAttribute('data-integration') || '').trim();
  var targetSelector = (script.getAttribute('data-target') || '').trim();
  var mode = script.getAttribute('data-mode') === 'modal' ? 'modal' : 'inline';
  var initialHeight = Number(script.getAttribute('data-height') || 860);
  if (
    !Number.isFinite(initialHeight) ||
    initialHeight < 480 ||
    initialHeight > 1600
  )
    initialHeight = 860;
  var minHeight = 620;
  var maxHeight = 2400;
  var base;
  try {
    base = new URL(script.src, document.baseURI);
  } catch (_) {
    return;
  }
  function emit(name, detail) {
    var target = document.querySelector(targetSelector);
    if (!target) return;
    target.dispatchEvent(
      new CustomEvent('silentra:' + name, {
        bubbles: true,
        detail: detail || {},
      }),
    );
  }
  if (base.protocol !== 'https:' && base.hostname !== 'localhost') {
    console.error('[Silentra Embed] HTTPS is required.');
    emit('error', { code: 'https_required' });
    return;
  }
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      key,
    )
  ) {
    console.error('[Silentra Embed] Invalid integration identifier.');
    return;
  }
  var target = null;
  try {
    target = targetSelector ? document.querySelector(targetSelector) : null;
  } catch (_) {
    /* Invalid selector is handled below. */
  }
  if (!target) {
    console.error('[Silentra Embed] Target element not found.');
    return;
  }

  var frame = document.createElement('iframe');
  frame.title = 'Marcação online';
  frame.src = new URL(
    '/embed/booking/' + encodeURIComponent(key),
    base.origin,
  ).toString();
  frame.loading = 'eager';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allow = 'payment';
  frame.style.width = '100%';
  frame.style.height = Math.max(minHeight, initialHeight) + 'px';
  frame.style.minHeight = minHeight + 'px';
  frame.style.border = '0';
  frame.style.display = 'block';
  frame.style.background = 'transparent';
  frame.style.colorScheme = 'normal';
  frame.setAttribute('aria-label', 'Sistema de marcações Silentra');
  frame.setAttribute('title', 'Sistema de marcações Silentra');

  var shell = target;
  var closeButton = null;
  if (mode === 'modal') {
    var openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.textContent =
      script.getAttribute('data-label') || 'Marcar agora';
    openButton.setAttribute('aria-haspopup', 'dialog');
    openButton.style.cssText =
      'border:0;border-radius:999px;padding:12px 20px;font:inherit;font-weight:600;cursor:pointer;';
    var overlay = document.createElement('div');
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Marcação online');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.72);padding:env(safe-area-inset-top) 12px env(safe-area-inset-bottom);display:flex;align-items:center;justify-content:center;';
    var panel = document.createElement('div');
    panel.style.cssText =
      'position:relative;width:min(100%,760px);height:min(92dvh,1000px);background:#09090b;border-radius:16px;overflow:hidden;';
    closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Fechar';
    closeButton.setAttribute('aria-label', 'Fechar marcação');
    closeButton.style.cssText =
      'position:absolute;right:8px;top:8px;z-index:2;border:0;border-radius:999px;padding:8px 12px;background:#27272a;color:white;font:inherit;cursor:pointer;';
    panel.appendChild(closeButton);
    frame.style.height = '100%';
    frame.style.minHeight = '0';
    panel.appendChild(frame);
    overlay.appendChild(panel);
    target.replaceChildren(openButton, overlay);
    function closeModal() {
      overlay.hidden = true;
      openButton.focus();
    }
    openButton.addEventListener('click', function () {
      overlay.hidden = false;
      closeButton.focus();
    });
    closeButton.addEventListener('click', closeModal);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeModal();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !overlay.hidden) closeModal();
    });
    shell = panel;
  } else {
    target.replaceChildren(frame);
  }

  var ready = false;
  var timeout = window.setTimeout(function () {
    if (!ready)
      emit('error', {
        code: 'embed_timeout',
        message: 'A agenda demorou demasiado tempo a responder.',
      });
  }, 20000);

  frame.addEventListener('load', function () {
    if (frame.contentWindow)
      frame.contentWindow.postMessage(
        { type: 'silentra:handshake' },
        base.origin,
      );
  });

  window.addEventListener('message', function (event) {
    if (event.origin !== base.origin || event.source !== frame.contentWindow)
      return;
    if (!event.data || typeof event.data.type !== 'string') return;
    if (event.data.type === 'silentra:resize') {
      var nextHeight = Number(event.data.height);
      if (Number.isFinite(nextHeight)) {
        nextHeight = Math.max(
          minHeight,
          Math.min(maxHeight, Math.ceil(nextHeight)),
        );
        if (mode === 'inline') frame.style.height = nextHeight + 'px';
      }
      return;
    }
    if (event.data.type === 'silentra:ready') {
      ready = true;
      window.clearTimeout(timeout);
      emit('ready', { version: '1' });
      return;
    }
    if (event.data.type === 'silentra:error') {
      ready = true;
      window.clearTimeout(timeout);
      emit('error', { code: String(event.data.code || 'embed_unavailable') });
      return;
    }
    if (event.data.type === 'silentra:booking-completed') {
      emit('booking-completed', { slug: String(event.data.slug || '') });
    }
  });
  frame.addEventListener('error', function () {
    emit('error', { code: 'iframe_load_failed' });
  });
})();
