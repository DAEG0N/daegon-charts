/* Daegon Charts — Google Tag Manager (GTM-WV68MK7G) + Google Analytics 4
   (G-1P4FPTCD0V). Single installation point: every page loads this file
   from its <head>, and carries the GTM <noscript> iframe after <body>.
   GA4 is loaded directly via gtag.js here (not via a GTM tag), so the
   pageview fires even with an empty GTM container.
   IMPORTANT: do NOT add a GA4/Google tag for G-1P4FPTCD0V inside the GTM
   container while this direct config exists, or every pageview and event
   will be counted twice. If GA4 ever moves into GTM, remove the gtag
   block below in the same change. */
(function () {
  'use strict';
  var GTM_ID = 'GTM-WV68MK7G';
  var GA4_ID = 'G-1P4FPTCD0V';

  window.dataLayer = window.dataLayer || [];

  /* GA4 direct (gtag.js). gtag pushes onto the same dataLayer GTM uses. */
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA4_ID);
  var gtagScript = document.createElement('script');
  gtagScript.async = true;
  gtagScript.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA4_ID);
  document.head.appendChild(gtagScript);

  /* GTM container, equivalent to the official snippet: gtm.start event
     with timestamp, async injection of gtm.js. */
  window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
  var gtmScript = document.createElement('script');
  gtmScript.async = true;
  gtmScript.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(GTM_ID);
  document.head.appendChild(gtmScript);

  /* Outbound clicks to the project's own social channels: GA4 event plus
     a dataLayer push a GTM trigger can pick up (event: click_social,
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
      window.gtag('event', 'click_social', { destination: destination, link_url: href });
    }
  }, true);
})();
