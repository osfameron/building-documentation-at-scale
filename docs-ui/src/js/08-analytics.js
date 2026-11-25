;(function () {
  'use strict'

  var endpoint = document.getElementById('site-script').dataset.analyticsUrl
  if (!endpoint || !window.fetch) return

  window.fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ path: window.location.pathname, title: document.title }),
    keepalive: true,
    credentials: 'omit',
  }).catch(function () {
    // Analytics must never interrupt the documentation UI.
  })
})()
