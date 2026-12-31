import { describe, it, expect, afterEach, vi } from 'vitest';
import { useRef } from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { useChromeHeight } from './useChromeHeight';

const KOPFZONE = 100;
const BANNER = 30;

function Brett({ banner }: { banner: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useChromeHeight(ref);
  return (
    <>
      {banner && <div data-banner />}
      <div ref={ref} data-kopf />
    </>
  );
}

/** jsdom rechnet kein Layout: Unterkante = Kopfzone + sichtbarer Teil des Banners. */
function mockLayout(scrollY: () => number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => {
    const banner = document.querySelector('[data-banner]') ? BANNER : 0;
    return { height: KOPFZONE, bottom: KOPFZONE + Math.max(0, banner - scrollY()) } as DOMRect;
  });
}

const chromeH = () => document.documentElement.style.getPropertyValue('--chrome-h');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useChromeHeight', () => {
  it('rechnet Banner über der Kopfzone ein, auch wenn sie später verschwinden', async () => {
    mockLayout(() => 0);
    const { rerender } = render(<Brett banner />);
    expect(chromeH()).toBe('130px');
    await act(async () => rerender(<Brett banner={false} />));
    expect(chromeH()).toBe('100px');
  });

  it('misst beim Scrollen neu und räumt beim Verlassen auf', () => {
    let y = 0;
    mockLayout(() => y);
    const { unmount } = render(<Brett banner />);
    y = 200;
    fireEvent.scroll(window);
    expect(chromeH()).toBe('100px');
    unmount();
    expect(chromeH()).toBe('');
  });
});
