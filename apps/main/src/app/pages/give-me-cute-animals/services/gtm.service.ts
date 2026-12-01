import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

const GTM_ID = 'GTM-MWZTH5S';

/** Loads Google Tag Manager only for the give-me-cute-animals page. */
@Injectable({ providedIn: 'root' })
export class GtmService {
  private document = inject(DOCUMENT);

  load(): void {
    const window = this.document.defaultView;
    if (!window || this.document.getElementById('gtm-script')) {
      return;
    }

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });

    const script = this.document.createElement('script');
    script.id = 'gtm-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
    this.document.head.appendChild(script);
  }
}
