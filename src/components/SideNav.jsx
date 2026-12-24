import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLocale } from './useLocale.js';

const DOT_SIZE = 16;
const GAP_SIZE = 36;
const DOT_SPACING = DOT_SIZE + GAP_SIZE;
const PAD_TOP = 4;
const FIRST_DOT_CENTER = PAD_TOP + DOT_SIZE / 2;

// Over the hero the nav is hidden, so the hero stays symmetrical. It answers
// the navbar's wordmark: the moment that has folded shut into "MD", the nav
// slides in from the right, and it leaves as soon as the wordmark starts to
// open again.

const SideNav = () => {
  const locale = useLocale();
  const [activeSection, setActiveSection] = useState('home');
  const [hoveredId, setHoveredId] = useState(null);
  const [isVisible, setIsVisible] = useState(false);
  // A reload in a tab that has already seen the intro (see Layout) shows the
  // nav as it ends up: no staggered arrival, and no glide from Home to the
  // section the page was reloaded on. Every transition inside is cut for that
  // first moment, until the scroll spy has caught up with the restored
  // position. Set in an effect, not as initial state, so the server and the
  // first client render still agree.
  const [settling, setSettling] = useState(false);
  // The navbar's wordmark folds into "MD" over the first half of the
  // viewport's height, scrolled (see Navbar); how far along that is, 0–1.
  const [progress, setProgress] = useState(0);
  const activeSectionRef = useRef('home');
  // While a click-driven scroll is travelling, the dot already shows where it
  // is going and the scroll spy must not drag it back through every section the
  // page passes on the way. `lock` holds that window open; `sync` is the spy's
  // own update, run once the lock lifts so the dot settles on the real position.
  const lockRef = useRef(null);
  const syncRef = useRef(() => {});

  const release = () => {
    if (!lockRef.current) return;
    clearTimeout(lockRef.current);
    lockRef.current = null;
    syncRef.current();
  };

  const links = useMemo(() => [
    { id: 'home', label: locale === 'fr' ? 'Accueil' : 'Home' },
    { id: 'about', label: locale === 'fr' ? 'À propos' : 'About' },
    { id: 'projects', label: locale === 'fr' ? 'Projets' : 'Projects' },
    { id: 'contact', label: 'Contact' }
  ], [locale]);

  const activeIndex = links.findIndex(l => l.id === activeSection);

  useEffect(() => {
    activeSectionRef.current = activeSection;
  }, [activeSection]);

  useEffect(() => {
    // The range is measured as the wordmark's is: from innerHeight, and only
    // again when the width changes, so the two stay together while a phone's
    // bar retracts.
    let r = window.innerHeight * 0.5;
    let lastWidth = window.innerWidth;
    let ticking = false;
    const update = () => {
      ticking = false;
      setProgress(Math.min(1, Math.max(0, window.scrollY / r)));
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };
    const onResize = () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      r = window.innerHeight * 0.5;
      onScroll();
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // In once the wordmark has closed, out as soon as it opens.
  const closed = progress >= 1;
  const heroStyle = {
    opacity: closed ? 1 : 0,
    transform: closed ? 'none' : 'translateX(14px)',
    pointerEvents: closed ? undefined : 'none',
    transition: closed
      ? 'opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1), transform 0.9s cubic-bezier(0.16, 1, 0.3, 1)'
      : 'opacity 0.35s ease, transform 0.35s ease',
  };

  useEffect(() => {
    if (!document.body.classList.contains('is-loading')) {
      let t;
      if (window.__introSkipped === true) {
        setSettling(true);
        t = setTimeout(() => setSettling(false), 400);
      }
      setIsVisible(true);
      return () => clearTimeout(t);
    }
    let t;
    const observer = new MutationObserver(() => {
      if (!document.body.classList.contains('is-loading')) {
        observer.disconnect();
        t = setTimeout(() => setIsVisible(true), 50);
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => { observer.disconnect(); clearTimeout(t); };
  }, []);

  useEffect(() => {
    // Cache section boundaries so the scroll handler never touches layout
    // (offsetTop/offsetHeight force a synchronous reflow, which on mobile
    // interrupts momentum scrolling and makes it stutter/stop). Recompute
    // only on resize and after images/layout settle.
    let sections = [];
    const measure = () => {
      sections = links.map(link => {
        const element = document.getElementById(link.id);
        if (!element) return null;
        return { id: link.id, top: element.offsetTop, bottom: element.offsetTop + element.offsetHeight };
      }).filter(Boolean);
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      if (lockRef.current) return;
      const scrollPosition = window.scrollY;
      const current = sections.find(section =>
        scrollPosition >= section.top - 200 && scrollPosition < section.bottom - 200
      );
      if (current) {
        if (activeSectionRef.current !== current.id) setActiveSection(current.id);
      } else if (scrollPosition < 100) {
        setActiveSection('home');
      }
    };
    const handleScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };

    syncRef.current = update;
    // The reader taking the scroll back — a wheel, a swipe, a key — ends the
    // click's claim on the dot at once, so it follows them from there.
    const takeBack = () => { if (lockRef.current) release(); };

    measure();
    update();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', measure);
    // Re-measure once everything has loaded (fonts/images can shift offsets)
    window.addEventListener('load', measure);
    window.addEventListener('wheel', takeBack, { passive: true });
    window.addEventListener('touchstart', takeBack, { passive: true });
    window.addEventListener('keydown', takeBack);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', measure);
      window.removeEventListener('load', measure);
      window.removeEventListener('wheel', takeBack);
      window.removeEventListener('touchstart', takeBack);
      window.removeEventListener('keydown', takeBack);
    };
  }, [links]);

  const NAVBAR_OFFSET = 35;

  const handleClick = (e, id) => {
    e.preventDefault();
    const element = id === 'home' ? null : document.getElementById(id);
    if (id !== 'home' && !element) return;

    // Light the target now rather than when the 1.5s scroll lands: the scroll
    // spy only recognises a section once its top has nearly reached the top of
    // the screen, which is the last stretch of the glide, so the dot used to
    // turn pink well over a second after the click. The timer is a backstop
    // for a glide whose completion callback never fires.
    setActiveSection(id);
    activeSectionRef.current = id;
    clearTimeout(lockRef.current);
    lockRef.current = setTimeout(release, 1700);

    if (id === 'home') {
      if (window.lenis) window.lenis.scrollTo(0, { duration: 1.5, onComplete: release });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (window.lenis) {
      window.lenis.scrollTo(element, { offset: -NAVBAR_OFFSET, duration: 1.5, onComplete: release });
    } else {
      const top = element.getBoundingClientRect().top + window.scrollY - NAVBAR_OFFSET;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  const totalTrackHeight = (links.length - 1) * DOT_SPACING;
  const progressHeight = activeIndex * DOT_SPACING;
  const hoveredIndex = links.findIndex(l => l.id === hoveredId);
  const hoverPreviewHeight = hoveredIndex >= 0 ? hoveredIndex * DOT_SPACING : progressHeight;

  return (
    <div className={`fixed right-6 top-1/2 -translate-y-1/2 z-50 hidden md:flex ${settling ? 'sidenav-settling' : ''}`}>
      <div
        className="relative flex flex-col items-center py-1 px-2"
        style={{
          ...heroStyle,
        }}
      >
        <div
          style={{
            position: 'absolute', left: '50%', transform: 'translateX(-50%)',
            top: `${FIRST_DOT_CENTER}px`,
            height: isVisible ? `${totalTrackHeight}px` : '0px',
            width: '1px', borderRadius: '1px',
            transition: 'height 0.8s linear, background-color 0.3s ease',
          }}
          className="bg-neutral-300 dark:bg-neutral-500"
        />
        <div
          style={{
            position: 'absolute', left: '50%', transform: 'translateX(-50%)',
            top: `${FIRST_DOT_CENTER}px`,
            height: `${hoverPreviewHeight}px`,
            width: '1px', borderRadius: '1px',
            opacity: hoveredId ? 1 : 0,
            transition: 'height 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease',
          }}
          className="bg-neutral-400 dark:bg-neutral-300"
        />
        <div
          style={{
            position: 'absolute', left: '50%', transform: 'translateX(-50%)',
            top: `${FIRST_DOT_CENTER}px`,
            height: `${progressHeight}px`,
            width: '1px', borderRadius: '1px',
            transition: 'height 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
            background: 'linear-gradient(to bottom, rgba(236,72,153,0.4), rgba(236,72,153,0.8))',
            boxShadow: '0 0 6px rgba(236,72,153,0.3)',
          }}
        />
        <div className="flex flex-col items-center" style={{ gap: `${GAP_SIZE}px` }}>
          {links.map((link, i) => {
            const isActive = activeSection === link.id;
            const isHovered = hoveredId === link.id;
            const isPassed = i <= activeIndex;
            const isInHoverPath = hoveredIndex > activeIndex && i > activeIndex && i <= hoveredIndex;
            return (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={(e) => handleClick(e, link.id)}
                onMouseEnter={() => setHoveredId(link.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="group relative flex items-center justify-center w-4 h-4 focus:outline-none"
                aria-label={`Scroll to ${link.label}`}
                style={{
                  opacity: isVisible ? 1 : 0,
                  transform: isVisible ? 'scale(1)' : 'scale(0.4)',
                  transition: `opacity 0.3s cubic-bezier(0.22, 1, 0.36, 1) ${(i * 0.27).toFixed(2)}s, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1) ${(i * 0.27).toFixed(2)}s`,
                }}
              >
                <span
                  style={{
                    transform: isHovered ? 'translateX(0) scale(1)' : 'translateX(8px) scale(0.9)',
                    opacity: isHovered ? 1 : 0,
                    transition: 'all 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
                    pointerEvents: 'none', position: 'absolute', right: '28px',
                    whiteSpace: 'nowrap', fontSize: '12px',
                    fontWeight: isActive ? 600 : 400, letterSpacing: '0.05em',
                    padding: '4px 10px', borderRadius: '8px',
                    backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
                  }}
                  className="bg-black/70 dark:bg-white/90 text-white dark:text-black"
                >
                  {link.label}
                </span>
                <div
                  style={{
                    position: 'absolute',
                    width: isActive ? '16px' : '0px', height: isActive ? '16px' : '0px',
                    borderRadius: '50%', border: '1.5px solid rgba(236,72,153,0.4)',
                    transition: 'all 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                    opacity: isActive ? 1 : 0,
                  }}
                />
                <div
                  style={{
                    width: isActive ? '8px' : isHovered ? '7px' : '5px',
                    height: isActive ? '8px' : isHovered ? '7px' : '5px',
                    borderRadius: '50%',
                    transition: 'all 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
                    boxShadow: isActive ? '0 0 12px rgba(244,114,182,0.8), 0 0 4px rgba(244,114,182,0.4)' : 'none',
                  }}
                  className={
                    isPassed ? 'bg-pink-400'
                      : (isHovered || isInHoverPath) ? 'bg-neutral-400 dark:bg-neutral-300' : 'bg-neutral-300 dark:bg-neutral-500'
                  }
                />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SideNav;
