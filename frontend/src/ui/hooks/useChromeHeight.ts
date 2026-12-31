import { useEffect, type RefObject } from 'react';

/**
 * Schreibt die Unterkante der Kopfzone (Header, Tableiste und die Banner darüber) im
 * Viewport als `--chrome-h` auf das Wurzelelement.
 *
 * Die Drawer-Panels auf Mobile sind `position: fixed` und müssen unterhalb dieser Zone
 * beginnen. Gemessen wird die Unterkante, nicht die Höhe des Elements: Die Banner
 * (Offline, Speicher-Hinweis) stehen als Geschwister darüber und schieben die Kopfzone
 * nach unten. Scrollt die Seite, verschwinden sie, und die Kopfzone klebt oben — deshalb
 * wird auch beim Scrollen und beim Ein-/Ausblenden eines Banners neu gemessen.
 *
 * Das Spielbrett selbst braucht das nicht — seine Höhe ergibt sich aus der
 * Flex-Spalte in `global.css` (`#root`).
 */
export function useChromeHeight(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let letzte = -1;
    const update = () => {
      const unterkante = Math.max(0, Math.round(el.getBoundingClientRect().bottom));
      if (unterkante === letzte) return;
      letzte = unterkante;
      document.documentElement.style.setProperty('--chrome-h', `${unterkante}px`);
    };

    update();

    // ResizeObserver fehlt in älteren jsdom-Versionen (Unit-Tests) — dann bleibt der
    // einmalig gemessene Wert stehen, was für Tests ausreicht.
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    resize?.observe(el);

    // Banner kommen und gehen als Geschwister der Kopfzone, ohne deren Größe zu ändern.
    const banner = new MutationObserver(update);
    if (el.parentElement) banner.observe(el.parentElement, { childList: true });

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true });

    return () => {
      resize?.disconnect();
      banner.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
      document.documentElement.style.removeProperty('--chrome-h');
    };
  }, [ref]);
}
