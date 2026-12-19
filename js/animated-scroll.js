(function () {
    if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') {
        return;
    }

    window.__anantaScrollManaged = true;

    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);

    const STORAGE_KEY = 'portfolio-animations-disabled';
    const SECTION_META = [
        { id: 'home', label: '01 // HOME' },
        { id: 'about', label: '02 // ABOUT' },
        { id: 'skills', label: '03 // SKILLS' },
        { id: 'certificates', label: '04 // CERTIFICATES' },
        { id: 'project', label: '05 // PROJECTS' },
        { id: 'contact', label: '06 // CONTACT' },
    ];
    const sectionLabelMap = new Map(SECTION_META.map((item) => [item.id, item.label]));

    const root = document.documentElement;
    const topbar = document.getElementById('topbar') || document.querySelector('header.topbar');
    const cornerHud = document.querySelector('.ananta-corner-hud');
    const activeSectionLabelEl = document.querySelector('[data-active-section-label]');
    const menuToggleBtn =
        document.querySelector('button.ananta-menu-toggle[data-side-nav-open]') ||
        document.querySelector('[data-side-nav-open]');
    const openTriggers = Array.from(document.querySelectorAll('[data-side-nav-open]'));
    const closeTriggers = Array.from(document.querySelectorAll('[data-side-nav-close]'));
    const sideNav = document.getElementById('ananta-side-nav') || document.querySelector('.ananta-side-nav');
    const toggleBtn = document.querySelector('[data-animations-toggle]');
    const progressRail = document.querySelector('.ananta-progress-rail');
    const progressDots = Array.from(document.querySelectorAll('button.progress-rail-dot[data-scroll-target]'));
    const mainNavLinks = Array.from(document.querySelectorAll('.main-nav a[href^="#"]'));
    const sideNavLinks = Array.from(document.querySelectorAll('a.side-nav-link'));
    const projectSublinks = Array.from(document.querySelectorAll('button.side-nav-sublink[data-project-jump]'));
    const heroTitle = document.querySelector('.hero-title');
    const certProgressBar = document.querySelector('.certificates-progress-bar');
    const projectsViewport = document.querySelector('.projects-viewport');
    const projectList = document.querySelector('.project-list');
    const projectItems = Array.from(document.querySelectorAll('article.project-item[data-project-index]'));
    const projectsRuler = document.querySelector('.projects-ruler');
    const projectCounterEl = document.querySelector('[data-project-counter]');
    const projectActiveTitleEl = document.querySelector('[data-project-active-title]');
    const rulerTicks = Array.from(document.querySelectorAll('button.ruler-tick[data-project-jump]'));
    const sections = SECTION_META.map((item) => document.getElementById(item.id)).filter(Boolean);

    const ANIMATED_SELECTORS = [
        '.hero-scroll-cue',
        '.hero-copy',
        '.portrait-wrap',
        '.hero-fade-curtain',
        '.about-wordmark span',
        '.about-stage-content',
        '.skills-header',
        '.skill-card-reveal',
        '.certificates-header',
        '.certificates-carousel',
        '.contact-stage-inner',
    ];

    let lenis = null;
    let lenisTickerCallback = null;
    let mm = null;
    let aboutScrollTrigger = null;
    let projectHorizontalST = null;
    let isSideNavOpen = false;
    let hudTicking = false;
    let animationsDisabled = readAnimationsPreference();

    function readAnimationsPreference() {
        try {
            const saved = window.localStorage.getItem(STORAGE_KEY);
            if (saved === '1') {
                return true;
            }
            if (saved === '0') {
                return false;
            }
        } catch (_err) {
            // Storage may be unavailable in private browsing or restricted contexts.
        }

        if (typeof window.matchMedia === 'function') {
            return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        }

        return false;
    }

    function saveAnimationsPreference(disabled) {
        try {
            window.localStorage.setItem(STORAGE_KEY, disabled ? '1' : '0');
        } catch (_err) {
            // Ignore storage write failures.
        }
    }

    function syncAnimationsUI() {
        root.classList.toggle('animations-disabled', animationsDisabled);
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-checked', String(!animationsDisabled));
        }
    }

    function clearAnimatedProps() {
        const targets = [];
        ANIMATED_SELECTORS.forEach((selector) => {
            document.querySelectorAll(selector).forEach((el) => targets.push(el));
        });
        if (projectList) {
            targets.push(projectList);
        }
        if (targets.length > 0) {
            gsap.set(targets, { clearProps: 'transform,opacity,filter,clipPath' });
        }
        if (projectsRuler) {
            projectsRuler.style.removeProperty('--project-progress');
        }
        if (certProgressBar) {
            certProgressBar.style.removeProperty('--cert-progress');
        }
        const wordmarkSpan = document.querySelector('.about-wordmark span');
        if (wordmarkSpan) {
            wordmarkSpan.style.removeProperty('--wordmark-sheen');
            wordmarkSpan.style.removeProperty('--wordmark-sheen-opacity');
            wordmarkSpan.style.removeProperty('--wordmark-glow');
        }
    }

    function updateProjectHUD(progress) {
        const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

        if (projectsRuler) {
            projectsRuler.style.setProperty('--project-progress', `${(clamped * 100).toFixed(2)}%`);
        }

        const count = projectItems.length;
        if (count === 0) {
            return;
        }

        const activeIndex = Math.max(0, Math.min(count - 1, Math.round(clamped * (count - 1))));
        const pad = (value) => String(value).padStart(2, '0');

        if (projectCounterEl) {
            projectCounterEl.textContent = `${pad(activeIndex + 1)} / ${pad(count)}`;
        }

        const activeItem = projectItems[activeIndex];
        if (projectActiveTitleEl && activeItem) {
            const shortTitle = activeItem.getAttribute('data-project-short') || '';
            if (shortTitle) {
                projectActiveTitleEl.textContent = shortTitle;
            }
        }

        rulerTicks.forEach((tick) => {
            const jumpIdx = parseInt(tick.getAttribute('data-project-jump'), 10);
            tick.classList.toggle('is-active', jumpIdx === activeIndex);
            tick.classList.toggle('is-passed', !Number.isNaN(jumpIdx) && jumpIdx <= activeIndex);
        });

        projectSublinks.forEach((sublink) => {
            const jumpIdx = parseInt(sublink.getAttribute('data-project-jump'), 10);
            sublink.classList.toggle('is-active', jumpIdx === activeIndex);
        });
    }

    function onLenisScroll() {
        ScrollTrigger.update();
        scheduleHudUpdate();
    }

    function initLenis() {
        if (lenis || animationsDisabled || typeof window.Lenis === 'undefined') {
            return;
        }

        lenis = new window.Lenis({
            duration: 1.2,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            smoothWheel: true,
            wheelMultiplier: 0.95,
            touchMultiplier: 1.4,
        });

        lenis.on('scroll', onLenisScroll);

        lenisTickerCallback = (time) => {
            if (lenis) {
                lenis.raf(time * 1000);
            }
        };

        gsap.ticker.add(lenisTickerCallback);
        gsap.ticker.lagSmoothing(0);

        if (isSideNavOpen) {
            lenis.stop();
        }
    }

    function destroyLenis() {
        if (lenisTickerCallback) {
            gsap.ticker.remove(lenisTickerCallback);
            lenisTickerCallback = null;
        }

        if (lenis) {
            if (typeof lenis.off === 'function') {
                lenis.off('scroll', onLenisScroll);
            }
            lenis.destroy();
            lenis = null;
        }

        root.classList.remove('lenis', 'lenis-smooth', 'lenis-stopped', 'lenis-scrolling');
    }

    function setupAnimations() {
        if (mm) {
            mm.revert();
            mm = null;
        }

        root.classList.remove('ananta-scroll-active');
        aboutScrollTrigger = null;
        projectHorizontalST = null;
        clearAnimatedProps();

        if (animationsDisabled) {
            return;
        }

        mm = gsap.matchMedia();

        mm.add('(min-width: 901px)', () => {
            root.classList.add('ananta-scroll-active');

            // 1. Pinned Hero Dissolve (#home) — tight distance so there is no dead blank screen
            const homeEl = document.getElementById('home');
            if (homeEl) {
                const heroTl = gsap.timeline({
                    scrollTrigger: {
                        trigger: homeEl,
                        start: 'top top',
                        end: '+=35%',
                        pin: true,
                        scrub: 0.6,
                        anticipatePin: 1,
                    },
                });

                const scrollCue = homeEl.querySelector('.hero-scroll-cue');
                const heroCopy = homeEl.querySelector('.hero-copy');
                const portraitWrap = homeEl.querySelector('.portrait-wrap');
                const fadeCurtain = homeEl.querySelector('.hero-fade-curtain');

                if (scrollCue) {
                    heroTl.to(scrollCue, { opacity: 0, y: 12, duration: 0.3 }, 0);
                }
                if (heroCopy) {
                    heroTl.to(heroCopy, { y: -42, opacity: 0, filter: 'blur(8px)', duration: 0.9 }, 0.05);
                }
                if (portraitWrap) {
                    heroTl.to(portraitWrap, { y: -18, scale: 1.07, opacity: 0.2, duration: 0.9 }, 0.05);
                }
                if (fadeCurtain) {
                    heroTl.to(fadeCurtain, { opacity: 0.68, duration: 0.95 }, 0.05);
                }
            }

            // 2. About Outlined-Wordmark Slow Fade-In (bridges Home -> About) + Staggered Pinned Interstitial
            const aboutEl = document.getElementById('about');
            if (aboutEl) {
                const wordmarkSpan = aboutEl.querySelector('.about-wordmark span');
                const aboutContent = aboutEl.querySelector('.about-stage-content');

                if (wordmarkSpan) {
                    gsap.fromTo(
                        wordmarkSpan,
                        { opacity: 0, clipPath: 'inset(0% 0% 45% 0%)', scale: 1.06 },
                        {
                            opacity: 1,
                            clipPath: 'inset(0% 0% 0% 0%)',
                            scale: 1,
                            ease: 'none',
                            scrollTrigger: {
                                trigger: aboutEl,
                                start: 'top 98%',
                                end: 'top 15%',
                                scrub: 0.6,
                            },
                        }
                    );

                    // Subtle blade-unsheathing gleam sweeping across FRANZ as you scroll down
                    ScrollTrigger.create({
                        trigger: aboutEl,
                        start: 'top 78%',
                        end: '+=155%',
                        scrub: 0.5,
                        onUpdate: (self) => {
                            const p = Math.max(0, Math.min(1, self.progress));
                            const sheenPos = (115 - p * 130).toFixed(2);
                            const glint = Math.sin(p * Math.PI);
                            const sheenOpacity = (glint * 0.78).toFixed(3);
                            const glowAlpha = (glint * 0.34).toFixed(3);
                            wordmarkSpan.style.setProperty('--wordmark-sheen', `${sheenPos}%`);
                            wordmarkSpan.style.setProperty('--wordmark-sheen-opacity', sheenOpacity);
                            wordmarkSpan.style.setProperty('--wordmark-glow', glowAlpha);
                        },
                    });
                }

                const aboutTl = gsap.timeline({
                    scrollTrigger: {
                        trigger: aboutEl,
                        start: 'top top',
                        end: '+=110%',
                        pin: true,
                        scrub: 0.85,
                        anticipatePin: 1,
                    },
                });

                aboutScrollTrigger = aboutTl.scrollTrigger;

                if (aboutContent) {
                    aboutTl.fromTo(
                        aboutContent,
                        { opacity: 0, y: 36, filter: 'blur(12px)' },
                        { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.36, ease: 'power2.out' },
                        0.18
                    );
                    aboutTl.to(
                        aboutContent,
                        { opacity: 0.15, y: -24, duration: 0.2, ease: 'power1.in' },
                        0.8
                    );
                }

                if (wordmarkSpan) {
                    aboutTl.fromTo(
                        wordmarkSpan,
                        { opacity: 1 },
                        { opacity: 0.15, duration: 0.2, immediateRender: false },
                        0.8
                    );
                }
            }

            // 3. Skills Scrubbed Entrance (#skills)
            const skillsEl = document.getElementById('skills');
            if (skillsEl) {
                const skillsHeader = skillsEl.querySelector('.skills-header');
                if (skillsHeader) {
                    gsap.fromTo(
                        skillsHeader,
                        { opacity: 0, y: 28, filter: 'blur(8px)' },
                        {
                            opacity: 1,
                            y: 0,
                            filter: 'blur(0px)',
                            scrollTrigger: {
                                trigger: skillsEl,
                                start: 'top 82%',
                                end: 'top 45%',
                                scrub: 0.6,
                            },
                        }
                    );
                }

                const skillsGrid = skillsEl.querySelector('.skills-grid');
                const skillCardReveals = skillsEl.querySelectorAll('.skill-card-reveal');
                if (skillsGrid && skillCardReveals.length > 0) {
                    gsap.fromTo(
                        skillCardReveals,
                        { y: 44, opacity: 0 },
                        {
                            y: 0,
                            opacity: 1,
                            stagger: 0.14,
                            ease: 'power2.out',
                            scrollTrigger: {
                                trigger: skillsGrid,
                                start: 'top 82%',
                                end: 'top 35%',
                                scrub: 0.6,
                            },
                        }
                    );
                }
            }

            // 4. Certificates Frame Reveal (#certificates)
            const certsEl = document.getElementById('certificates');
            if (certsEl) {
                const certsHeader = certsEl.querySelector('.certificates-header');
                if (certsHeader) {
                    gsap.fromTo(
                        certsHeader,
                        { opacity: 0, y: 26, filter: 'blur(8px)' },
                        {
                            opacity: 1,
                            y: 0,
                            filter: 'blur(0px)',
                            scrollTrigger: {
                                trigger: certsEl,
                                start: 'top 84%',
                                end: 'top 50%',
                                scrub: 0.6,
                            },
                        }
                    );
                }

                const certsCarousel = certsEl.querySelector('.certificates-carousel');
                if (certsCarousel) {
                    gsap.fromTo(
                        certsCarousel,
                        { scale: 0.94, y: 36, opacity: 0.25 },
                        {
                            scale: 1,
                            y: 0,
                            opacity: 1,
                            scrollTrigger: {
                                trigger: certsCarousel,
                                start: 'top 88%',
                                end: 'top 45%',
                                scrub: 0.6,
                            },
                        }
                    );
                }

                if (certProgressBar) {
                    certProgressBar.style.setProperty('--cert-progress', '0%');
                    ScrollTrigger.create({
                        trigger: certsEl,
                        start: 'top 75%',
                        end: 'bottom 35%',
                        scrub: true,
                        onUpdate: (self) => {
                            const pct = (Math.max(0, Math.min(1, self.progress)) * 100).toFixed(2);
                            certProgressBar.style.setProperty('--cert-progress', `${pct}%`);
                        },
                    });
                }
            }

            // 5. Projects Pinned Horizontal Filmstrip (#project)
            const projectEl = document.getElementById('project');
            if (projectEl && projectsViewport && projectList && projectItems.length > 0) {
                const getDistance = () => Math.max(0, projectList.scrollWidth - projectsViewport.clientWidth);

                const projectTween = gsap.to(projectList, {
                    x: () => -getDistance(),
                    ease: 'none',
                    scrollTrigger: {
                        trigger: projectEl,
                        start: 'top top',
                        end: () => '+=' + Math.max(getDistance(), window.innerHeight * 1.4),
                        pin: true,
                        scrub: 0.9,
                        invalidateOnRefresh: true,
                        anticipatePin: 1,
                        onUpdate: (self) => updateProjectHUD(self.progress),
                    },
                });

                projectHorizontalST = projectTween.scrollTrigger;
                updateProjectHUD(0);
            }

            // 6. Contact Fade-from-Black Finale (#contact)
            const contactEl = document.getElementById('contact');
            if (contactEl) {
                const contactInner = contactEl.querySelector('.contact-stage-inner');
                if (contactInner) {
                    gsap.fromTo(
                        contactInner,
                        { opacity: 0, y: 40, filter: 'blur(10px)' },
                        {
                            opacity: 1,
                            y: 0,
                            filter: 'blur(0px)',
                            scrollTrigger: {
                                trigger: contactEl,
                                start: 'top 86%',
                                end: 'top 52%',
                                scrub: 0.6,
                            },
                        }
                    );
                }
            }

            return () => {
                root.classList.remove('ananta-scroll-active');
                aboutScrollTrigger = null;
                projectHorizontalST = null;
                clearAnimatedProps();
            };
        });
    }

    function updateHudAndScrollspy() {
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const vh = window.innerHeight || 1;
        const docHeight = document.documentElement.scrollHeight;
        const shouldHideTopbar = scrollY > 200;

        if (topbar) {
            topbar.classList.toggle('is-hidden', shouldHideTopbar);
        }
        if (cornerHud) {
            cornerHud.classList.toggle('is-visible', shouldHideTopbar);
        }

        if (progressRail) {
            const maxScroll = Math.max(1, docHeight - vh);
            const pageProgress = Math.max(0, Math.min(1, scrollY / maxScroll));
            progressRail.style.setProperty('--page-scroll-progress', pageProgress.toFixed(4));
        }

        if (sections.length === 0) {
            return;
        }

        let activeId = sections[0].id;
        const contactExists = sections.some((section) => section.id === 'contact');

        if (contactExists && scrollY + vh >= docHeight - 40) {
            activeId = 'contact';
        } else {
            const probeY = vh * 0.35;
            let closestAboveId = null;

            for (const section of sections) {
                const rect = section.getBoundingClientRect();
                if (rect.top <= probeY && rect.bottom > probeY) {
                    activeId = section.id;
                    closestAboveId = section.id;
                    break;
                }
                if (rect.top <= probeY) {
                    closestAboveId = section.id;
                }
            }

            if (closestAboveId) {
                activeId = closestAboveId;
            }
        }

        const activeHash = `#${activeId}`;

        mainNavLinks.forEach((link) => {
            link.classList.toggle('active', link.getAttribute('href') === activeHash);
        });

        sideNavLinks.forEach((link) => {
            const target = link.getAttribute('data-scroll-target') || link.getAttribute('href');
            link.classList.toggle('is-active', target === activeHash);
        });

        progressDots.forEach((dot) => {
            dot.classList.toggle('is-active', dot.getAttribute('data-scroll-target') === activeHash);
        });

        if (activeSectionLabelEl) {
            activeSectionLabelEl.textContent = sectionLabelMap.get(activeId) || '';
        }
    }

    function scheduleHudUpdate() {
        if (hudTicking) {
            return;
        }

        hudTicking = true;
        window.requestAnimationFrame(() => {
            updateHudAndScrollspy();
            hudTicking = false;
        });
    }

    function setSideNavOpen(open) {
        isSideNavOpen = Boolean(open);
        root.classList.toggle('side-nav-open', isSideNavOpen);

        if (sideNav) {
            sideNav.classList.toggle('is-open', isSideNavOpen);
            sideNav.setAttribute('aria-hidden', String(!isSideNavOpen));
        }

        if (menuToggleBtn) {
            menuToggleBtn.setAttribute('aria-expanded', String(isSideNavOpen));
        }

        if (lenis) {
            if (isSideNavOpen) {
                lenis.stop();
            } else {
                lenis.start();
            }
        }
    }

    function scrollToPosition(destY) {
        const clampedY = Math.max(0, Math.round(destY));
        if (lenis) {
            lenis.scrollTo(clampedY, { duration: 1.1 });
        } else {
            window.scrollTo({
                top: clampedY,
                behavior: animationsDisabled ? 'auto' : 'smooth',
            });
        }
    }

    function getSectionScrollY(targetId, targetEl) {
        if (targetId === 'home') {
            return 0;
        }

        if (targetId === 'about' && aboutScrollTrigger) {
            return aboutScrollTrigger.start + (aboutScrollTrigger.end - aboutScrollTrigger.start) * 0.58;
        }

        if (targetId === 'project' && projectHorizontalST) {
            return projectHorizontalST.start;
        }

        const scrollY = window.scrollY || window.pageYOffset || 0;
        const rectTop = targetEl.getBoundingClientRect().top + scrollY;
        const isDesktopChoreo = root.classList.contains('ananta-scroll-active');
        const offset = !isDesktopChoreo || (topbar && !topbar.classList.contains('is-hidden')) ? 72 : 0;

        return Math.max(0, rectTop - offset);
    }

    function handleProjectJump(rawIndex) {
        if (projectItems.length === 0) {
            return;
        }

        const idx = Math.max(0, Math.min(projectItems.length - 1, rawIndex));

        if (isSideNavOpen) {
            setSideNavOpen(false);
        }

        if (projectHorizontalST && projectItems.length > 1) {
            const progress = idx / (projectItems.length - 1);
            const dest =
                projectHorizontalST.start + (projectHorizontalST.end - projectHorizontalST.start) * progress;
            scrollToPosition(dest);
        } else {
            const targetItem =
                document.querySelector(`.project-item[data-project-index="${idx}"]`) || projectItems[idx];
            if (targetItem) {
                const scrollY = window.scrollY || window.pageYOffset || 0;
                const rectTop = targetItem.getBoundingClientRect().top + scrollY;
                scrollToPosition(Math.max(0, rectTop - 72));
            }
        }
    }

    function bindEvents() {
        openTriggers.forEach((btn) => {
            btn.addEventListener('click', () => setSideNavOpen(true));
        });

        closeTriggers.forEach((el) => {
            el.addEventListener('click', () => setSideNavOpen(false));
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && isSideNavOpen) {
                setSideNavOpen(false);
            }
        });

        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                animationsDisabled = !animationsDisabled;
                saveAnimationsPreference(animationsDisabled);
                syncAnimationsUI();

                if (animationsDisabled) {
                    destroyLenis();
                    setupAnimations();
                } else {
                    setupAnimations();
                    initLenis();
                }

                ScrollTrigger.refresh();
                if (projectHorizontalST) {
                    updateProjectHUD(projectHorizontalST.progress);
                }
                updateHudAndScrollspy();
            });
        }

        document.addEventListener('click', (event) => {
            const target = event.target;
            if (!target || typeof target.closest !== 'function') {
                return;
            }

            if (target.closest('[data-wip-link]')) {
                event.preventDefault();
                return;
            }

            const jumpTrigger = target.closest('[data-project-jump]');
            if (jumpTrigger) {
                event.preventDefault();
                const idx = parseInt(jumpTrigger.getAttribute('data-project-jump'), 10);
                if (!Number.isNaN(idx)) {
                    handleProjectJump(idx);
                }
                return;
            }

            const navTrigger = target.closest('[data-scroll-target], a[href^="#"]');
            if (!navTrigger) {
                return;
            }

            const selector = navTrigger.getAttribute('data-scroll-target') || navTrigger.getAttribute('href');
            if (!selector || selector === '#' || !selector.startsWith('#')) {
                return;
            }

            const targetId = selector.slice(1);
            const targetEl = document.getElementById(targetId);
            if (!targetEl) {
                return;
            }

            event.preventDefault();
            if (isSideNavOpen) {
                setSideNavOpen(false);
            }

            scrollToPosition(getSectionScrollY(targetId, targetEl));
        });

        window.addEventListener('scroll', scheduleHudUpdate, { passive: true });
        window.addEventListener('resize', scheduleHudUpdate);

        window.addEventListener('load', () => {
            ScrollTrigger.refresh();
            if (projectHorizontalST) {
                updateProjectHUD(projectHorizontalST.progress);
            }
            updateHudAndScrollspy();
        });

        if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
            document.fonts.ready.then(() => {
                ScrollTrigger.refresh();
                if (projectHorizontalST) {
                    updateProjectHUD(projectHorizontalST.progress);
                }
                updateHudAndScrollspy();
            });
        }
    }

    // Boot
    syncAnimationsUI();
    if (heroTitle) {
        heroTitle.classList.add('is-animated');
    }
    setupAnimations();
    initLenis();
    bindEvents();
    updateHudAndScrollspy();

    window.__anantaScroll = {
        refresh: () => ScrollTrigger.refresh(),
    };
})();
