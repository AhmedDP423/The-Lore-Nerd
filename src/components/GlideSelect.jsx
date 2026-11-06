import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, Tick02Icon } from '@hugeicons/core-free-icons';

import './GlideSelect.css';

// GlideSelect — من React Bits (JavaScript + CSS).
// تعديلات على الأصل:
//  1) القائمة مفيهاش scroll داخلي خالص: بتظهر بحجمها الكامل وثابتة في مكانها تحت الزرار،
//     حتى لو أغلب عناصرها خارج الشاشة. وبتتعرض جوّه أقرب حاوية بتتمرر (position: absolute)
//     فبتمشي مع محتوى الحاوية بالـscroll الأصلي (سلس) وبتظهر فوق باقي الكروت (z-index عالي).
//     لو مفيش حاوية بتتمرر بتتعرض في الـbody (position: fixed) وبتختار الجهة الأوسع.
//  2) الـpadding في الـCSS بقى logical عشان RTL.
//  3) وضع multiple: تعدد اختيار (القائمة بتفضل مفتوحة) — selectedValues + onToggle + triggerLabel.

const SIZES = {
  sm: { chip: 28, row: 26, font: 12 },
  md: { chip: 32, row: 30, font: 13 },
  lg: { chip: 44, row: 40, font: 14 }
};
const PAD = 4;
const GAP = 1;
const MENU_GAP = 6;
const EDGE = 8;
const DEFAULT_OPTIONS = ['One', 'Two', 'Three'];

const hostLocks = new WeakMap();
function lockHost(host) {
  let lock = hostLocks.get(host);
  if (!lock) {
    lock = { count: 0, wasStatic: getComputedStyle(host).position === 'static' };
    hostLocks.set(host, lock);
    if (lock.wasStatic) host.style.position = 'relative';
  }
  lock.count += 1;
  return () => {
    lock.count -= 1;
    if (lock.count === 0) {
      if (lock.wasStatic) host.style.position = '';
      hostLocks.delete(host);
    }
  };
}

const norm = o => (typeof o === 'string' ? { value: o, label: o } : o);
const textOf = it => (typeof it.label === 'string' ? it.label : it.value);
const typeaheadIndex = (items, from, ch) => {
  const c = ch.toLowerCase();
  const n = items.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (textOf(items[i]).toLowerCase().startsWith(c)) return i;
  }
  return from;
};

export default function GlideSelect({
  options = DEFAULT_OPTIONS,
  value,
  defaultValue,
  onChange,
  placeholder = 'Select…',
  showTags = true,
  accentColor = '#f5f5f5',
  surfaceColor = '#27272a',
  highlightColor = '#3f3f46',
  textColor = '#f5f5f5',
  size = 'md',
  radius = 10,
  menuWidth = 176,
  placement = 'bottom',
  align = 'left',
  popDuration = 180,
  glideDuration = 220,
  rememberPosition = true,
  fullWidth = false,
  multiple = false,
  selectedValues = [],
  onToggle,
  triggerLabel,
  disabled = false,
  ariaLabel = 'Select',
  className = ''
}) {
  const items = options.map(norm);
  const [inner, setInner] = useState(defaultValue ?? '');
  const current = value ?? inner;
  const selected = items.findIndex(it => it.value === current);
  const [phase, setPhase] = useState('closed');
  const [active, setActive] = useState(null);
  const [side, setSide] = useState(placement);
  const [host, setHost] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const pillRef = useRef(null);
  const instant = useRef(false);
  const closeTimer = useRef(undefined);
  const scrub = useRef(null);
  const suppressHover = useRef(0);
  const id = useId();
  const S = SIZES[size] ?? SIZES.md;
  const step = S.row + GAP;
  const popOut = Math.round((popDuration * 2) / 3);
  const isSel = i => (multiple ? selectedValues.includes(items[i]?.value) : i === selected);

  // أقرب حاوية بتتمرر فوق الزرار (لو موجودة)
  const findHost = () => {
    for (let p = rootRef.current?.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll') return p;
    }
    return null;
  };

  // الحاوية لازم تكون positioned عشان القائمة (absolute) تتحسب جواها وتمشي مع المحتوى
  // (بنعدّ كام قائمة شايفة الحاوية دي: لو قائمة قديمة بتقفل وقائمة جديدة اتفتحت،
  //  القديمة ما تشيلش الـposition من تحت الجديدة.)
  useLayoutEffect(() => {
    if (!host || phase === 'closed') return undefined;
    return lockHost(host);
  }, [host, phase === 'closed']);

  // بيحسب مكان القائمة من مكان الزرار. fixedSide: لو اتحدد نثبّت الجهة بدل ما نعيد القرار.
  const place = fixedSide => {
    const el = menuRef.current;
    const root = rootRef.current;
    if (!el || !root) return null;
    const r = root.getBoundingClientRect();
    const width = fullWidth ? r.width : Math.max(menuWidth, r.width);
    const h = el.offsetHeight;
    let next = fixedSide;
    if (host) {
      // قائمة جوه الحاوية: بتمشي مع المحتوى، فمفيش قلب ولا تحديد ارتفاع
      next = next || placement;
      const hr = host.getBoundingClientRect();
      const baseTop = r.top - hr.top - host.clientTop + host.scrollTop;
      const baseLeft = r.left - hr.left - host.clientLeft + host.scrollLeft;
      const left = align === 'right' ? baseLeft + r.width - width : baseLeft;
      el.style.position = 'absolute';
      el.style.width = `${width}px`;
      el.style.left = `${left}px`;
      el.style.bottom = 'auto';
      el.style.top = `${next === 'bottom' ? baseTop + r.height + MENU_GAP : baseTop - h - MENU_GAP}px`;
      return next;
    }
    // مفيش حاوية بتتمرر: fixed على الـbody، وبنختار الجهة الأوسع
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!next) {
      const below = vh - r.bottom;
      const above = r.top;
      next = placement;
      if (placement === 'bottom' && below < h + MENU_GAP && above > below) next = 'top';
      else if (placement === 'top' && above < h + MENU_GAP && below > above) next = 'bottom';
    }
    let left = align === 'right' ? r.right - width : r.left;
    left = Math.min(Math.max(EDGE, left), Math.max(EDGE, vw - width - EDGE));
    el.style.position = 'fixed';
    el.style.width = `${width}px`;
    el.style.left = `${left}px`;
    if (next === 'bottom') {
      el.style.top = `${r.bottom + MENU_GAP}px`;
      el.style.bottom = 'auto';
    } else {
      el.style.bottom = `${vh - r.top + MENU_GAP}px`;
      el.style.top = 'auto';
    }
    return next;
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  const sideRef = useRef(placement);

  useLayoutEffect(() => {
    if (phase !== 'open') return;
    const el = menuRef.current;
    const root = rootRef.current;
    if (!el || !root) return;
    const next = place(null);
    sideRef.current = next;
    setSide(next);
    el.style.transitionDuration = instant.current ? '0ms' : '';
    el.dataset.state = 'closed';
    void el.offsetHeight;
    el.dataset.state = 'open';
    const p = pillRef.current;
    if (p) {
      p.style.transition = 'none';
      p.style.transform = `translateY(${Math.max(0, selected) * step}px)`;
      p.style.opacity = '0';
      void p.offsetHeight;
      p.style.transition = '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useLayoutEffect(() => {
    const p = pillRef.current;
    if (!p || phase !== 'open') return;
    if (active === null) {
      p.style.opacity = '0';
      return;
    }
    const jump = instant.current || p.style.opacity !== '1';
    p.style.transitionDuration = jump ? '0ms, 150ms' : '';
    p.style.transform = `translateY(${active * step}px)`;
    p.style.opacity = '1';
    instant.current = false;
  }, [active, phase, step]);

  const open = viaKey => {
    if (disabled) return;
    clearTimeout(closeTimer.current);
    instant.current = true;
    setHost(findHost());
    setActive(selected >= 0 ? selected : viaKey ? 0 : null);
    setPhase('open');
  };
  const close = mode => {
    setActive(null);
    clearTimeout(closeTimer.current);
    const el = menuRef.current;
    if (mode === 'instant' || !el) {
      setPhase('closed');
      return;
    }
    el.style.transitionDuration = '';
    el.dataset.state = 'closed';
    setPhase('closing');
    closeTimer.current = setTimeout(() => setPhase('closed'), popOut + 20);
  };
  const pick = (i, viaKey) => {
    const it = items[i];
    if (!it) {
      if (!multiple) close('instant');
      return;
    }
    if (multiple) {
      onToggle?.(it.value, it);
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }
    if (it.value !== current) {
      if (value === undefined) setInner(it.value);
      onChange?.(it.value, it);
      if (!viaKey && rootRef.current) rootRef.current.dataset.swap = '';
    }
    close('instant');
    triggerRef.current?.focus({ preventScroll: true });
  };

  const onTriggerKey = e => {
    const k = e.key;
    const n = items.length;
    const cur = active ?? Math.max(0, selected);
    if (phase !== 'open') {
      if (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        open(true);
      }
      return;
    }
    const go = i => {
      e.preventDefault();
      instant.current = true;
      setActive(Math.min(n - 1, Math.max(0, i)));
    };
    if (k === 'ArrowDown' || k === 'ArrowUp') go(active === null ? cur : cur + (k === 'ArrowDown' ? 1 : -1));
    else if (k === 'Home' || k === 'End') go(k === 'Home' ? 0 : n - 1);
    else if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      pick(cur, true);
    } else if (k === 'Escape' || k === 'Tab') {
      if (k === 'Escape') e.preventDefault();
      close('instant');
    } else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) go(typeaheadIndex(items, cur, k));
  };

  useEffect(() => {
    if (phase === 'closed') return undefined;
    const onDown = e => {
      const t = e.target;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      close('pop');
    };
    // القائمة بتفضل مفتوحة لحد ما المستخدم يقفلها؛ بنعيد تثبيتها على الزرار لو الشاشة اتغيّر حجمها
    // (أو لو هي fixed والصفحة اتمررت).
    const onScroll = e => {
      if (host || menuRef.current?.contains(e.target)) return; // جوه حاوية: بتمشي مع المحتوى لوحدها
      placeRef.current(sideRef.current);
    };
    const onResize = () => placeRef.current(sideRef.current);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, host]);
  useEffect(() => {
    if (disabled && phase !== 'closed') close('instant');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // أثناء الـscroll (بتاع الحاوية اللي ورا) الصفوف بتعدّي تحت الماوس؛ بنوقّف تحديث الـhover
  // وقتها عشان ما يحصلش re-render لكل صف. الـscroll نفسه أصلي بالكامل ومش بنتدخل فيه.
  useEffect(() => {
    if (phase === 'closed') return undefined;
    const el = menuRef.current;
    if (!el) return undefined;
    const bump = () => {
      suppressHover.current = performance.now() + 160;
    };
    el.addEventListener('wheel', bump, { passive: true });
    host?.addEventListener('scroll', bump, { passive: true });
    return () => {
      el.removeEventListener('wheel', bump);
      host?.removeEventListener('scroll', bump);
    };
  }, [phase, host]);

  const rowAt = y => {
    const s = scrub.current;
    if (!s) return null;
    const i = Math.floor((y - s.top - PAD) / step);
    return i >= 0 && i < items.length ? i : null;
  };
  const onListDown = e => {
    if (scrub.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    scrub.current = { id: e.pointerId, top: e.currentTarget.getBoundingClientRect().top };
    instant.current = true;
    setActive(rowAt(e.clientY));
  };
  const onListMove = e => {
    if (!scrub.current) {
      // hover بالماوس: نحدّد الصف من مكان المؤشر (بعد ما الـscroll يوقف)
      if (e.pointerType === 'touch' || performance.now() < suppressHover.current) return;
      const top = e.currentTarget.getBoundingClientRect().top;
      const i = Math.floor((e.clientY - top - PAD) / step);
      if (i >= 0 && i < items.length && i !== active) setActive(i);
      return;
    }
    if (scrub.current.id !== e.pointerId) return;
    const i = rowAt(e.clientY);
    if (i !== active) setActive(i);
  };
  const onListUp = e => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return;
    const i = e.type === 'pointerup' ? rowAt(e.clientY) : null;
    scrub.current = null;
    if (i !== null) pick(i, false);
    else if (!rememberPosition) setActive(null);
  };
  const onListOver = e => {
    if (e.pointerType === 'touch' || scrub.current || performance.now() < suppressHover.current) return;
    const row = e.target.closest('[data-index]');
    if (!row) return;
    const i = Number(row.dataset.index);
    if (i !== active) setActive(i);
  };

  const origin = `${side === 'bottom' ? 'top' : 'bottom'} ${align}`;
  const vars = {
    '--gs-accent': accentColor,
    '--gs-surface': surfaceColor,
    '--gs-highlight': highlightColor,
    '--gs-text': textColor,
    '--gs-radius': `${radius}px`,
    '--gs-inner-radius': `${Math.max(3, radius - 4)}px`,
    '--gs-chip': `${S.chip}px`,
    '--gs-row': `${S.row}px`,
    '--gs-font': `${S.font}px`,
    '--gs-menu-w': `${menuWidth}px`,
    '--gs-pop': `${popDuration}ms`,
    '--gs-pop-out': `${popOut}ms`,
    '--gs-glide': `${glideDuration}ms`,
    '--gs-origin': origin
  };
  return (
    <div
      ref={rootRef}
      className={`glide-select${className ? ` ${className}` : ''}`}
      data-size={size}
      data-disabled={disabled ? '' : undefined}
      style={vars}
      onAnimationEnd={e => {
        if (e.animationName === 'gs-swap' && rootRef.current) delete rootRef.current.dataset.swap;
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={phase === 'open'}
        aria-controls={`${id}-list`}
        aria-activedescendant={active !== null ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className="glide-select__trigger"
        onPointerDown={e => {
          if (e.button !== 0 || disabled) return;
          e.currentTarget.focus({ preventScroll: true });
          if (phase === 'open') close('pop');
          else open(false);
        }}
        onKeyDown={onTriggerKey}
      >
        <span
          className="glide-select__label"
          key={multiple ? 'multi' : current}
          data-empty={!multiple && selected < 0 ? '' : undefined}
        >
          {triggerLabel !== undefined ? triggerLabel : selected >= 0 ? items[selected].label : placeholder}
        </span>
        <span className="glide-select__chevron" aria-hidden="true">
          <HugeiconsIcon icon={ArrowDown01Icon} size={12} strokeWidth={2.5} />
        </span>
      </button>
      {phase !== 'closed'
        ? createPortal(
        <div
          ref={menuRef}
          className={`glide-select__menu${fullWidth ? ' glide-select__menu--block' : ''}`}
          style={vars}
          data-state="open"
          data-side={side}
          data-align={align}
        >
          <div
            id={`${id}-list`}
            role="listbox"
            aria-multiselectable={multiple || undefined}
            aria-label={ariaLabel}
            className="glide-select__list"
            data-live={active !== null ? '' : undefined}
            onPointerOver={onListOver}
            onPointerLeave={() => {
              if (!scrub.current && !rememberPosition) setActive(null);
            }}
            onPointerDown={onListDown}
            onPointerMove={onListMove}
            onPointerUp={onListUp}
            onPointerCancel={onListUp}
            onLostPointerCapture={onListUp}
          >
            <span ref={pillRef} className="glide-select__pill" aria-hidden="true" />
            {items.map((it, i) => (
              <div
                key={it.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={isSel(i)}
                data-index={i}
                className="glide-select__option"
              >
                <span className="glide-select__name">{it.label}</span>
                {showTags && it.tag ? <span className="glide-select__tag">{it.tag}</span> : null}
                <span className="glide-select__check" data-on={isSel(i) ? '' : undefined} aria-hidden="true">
                  <HugeiconsIcon icon={Tick02Icon} size={13} strokeWidth={2.5} />
                </span>
              </div>
            ))}
          </div>
        </div>,
            host || document.body
          )
        : null}
    </div>
  );
}
