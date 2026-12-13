import { useLayoutEffect, useRef, useState } from 'react';
import { computeDropdownViewportClamp, computeSubmenuSide } from '../../utils/menuPositioning';

interface UseMenuViewportClampOptions {
  allowFlipVertical?: boolean;
  maxNaturalHeight?: number;
}

export function useMenuViewportClamp<T extends HTMLElement = HTMLDivElement>(
  deps: unknown[],
  options: UseMenuViewportClampOptions = {}
) {
  const { allowFlipVertical = true, maxNaturalHeight = 540 } = options;
  const menuRef = useRef<T>(null);
  const shiftXRef = useRef(0);
  const [shiftX, setShiftX] = useState(0);
  const [openUp, setOpenUp] = useState(false);
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;

    const recalc = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const parentRect = el.parentElement?.getBoundingClientRect() ?? null;
      const rect = el.getBoundingClientRect();
      const naturalHeight = Math.min(el.scrollHeight || rect.height, maxNaturalHeight);

      const next = computeDropdownViewportClamp({
        rect,
        parentRect,
        shiftXCurrent: shiftXRef.current,
        viewportWidth: vw,
        viewportHeight: vh,
        naturalHeight,
        margin: 8,
        allowFlipVertical,
      });

      setOpenUp(next.openUp);
      setMaxHeight(next.maxHeight);

      if (Math.abs(shiftXRef.current - next.shiftX) > 0.5) {
        shiftXRef.current = next.shiftX;
        setShiftX(next.shiftX);
      }
    };

    recalc();
    window.addEventListener('resize', recalc);
    window.addEventListener('scroll', recalc, true);
    return () => {
      window.removeEventListener('resize', recalc);
      window.removeEventListener('scroll', recalc, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { menuRef, shiftX, openUp, maxHeight };
}

export function useSubmenuSide(isOpen: boolean, submenuWidth = 196) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<'left' | 'right'>('right');

  useLayoutEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const el = anchorRef.current;
    if (!el) return;
    const recalc = () => {
      const rect = el.getBoundingClientRect();
      setSide(computeSubmenuSide(rect, submenuWidth, window.innerWidth));
    };
    recalc();
    window.addEventListener('resize', recalc);
    return () => window.removeEventListener('resize', recalc);
  }, [isOpen, submenuWidth]);

  return { anchorRef, side };
}
