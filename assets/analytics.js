/* Daegon Charts — Google Tag Manager (container GTM-WV68MK7G).
   Single installation point: every page loads this file from its <head>,
   and carries the GTM <noscript> iframe right after <body>.
   Equivalent to the official GTM snippet: dataLayer init, gtm.start
   event with timestamp, async injection of gtm.js.
   GA4 and any other tags are configured inside the GTM container. */
(function () {
  'use strict';
  var GTM_ID = 'GTM-WV68MK7G';

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });

  var script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(GTM_ID);
  document.head.appendChild(script);

  /* Outbound clicks to the project's own social channels, pushed to the
     dataLayer so a GTM trigger/tag can pick them up (event: click_social,
     destination: youtube|instagram). */
  document.addEventListener('click', function (event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.href || '';
    var destination = null;
    if (/youtube\.com\/@daegoncharts/i.test(href)) destination = 'youtube';
    else if (/instagram\.com\/daegoncharts/i.test(href)) destination = 'instagram';
    if (destination) {
      window.dataLayer.push({ event: 'click_social', destination: destination, link_url: href });
    }
  }, true);
})();
