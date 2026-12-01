import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/** Swaps the page favicon, e.g. so a project page can show its own icon. */
@Injectable({ providedIn: 'root' })
export class FaviconService {
  private document = inject(DOCUMENT);

  /**
   * Sets the favicon to `href` and returns a function that restores the previous one.
   */
  set(href: string): () => void {
    const link = this.getOrCreateLink();
    const previous = link.getAttribute('href');
    link.setAttribute('href', href);

    return () => {
      if (previous === null) {
        link.removeAttribute('href');
      } else {
        link.setAttribute('href', previous);
      }
    };
  }

  private getOrCreateLink(): HTMLLinkElement {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'icon';
      this.document.head.appendChild(link);
    }
    return link;
  }
}
