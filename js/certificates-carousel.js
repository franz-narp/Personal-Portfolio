(function () {
    const carousel = document.querySelector('.certificates-carousel');

    if (!carousel) {
        return;
    }

    const track = carousel.querySelector('.certificates-track');
    const slides = Array.from(carousel.querySelectorAll('[data-certificate-slide]'));
    const prevButton = carousel.querySelector('[data-carousel-prev]');
    const nextButton = carousel.querySelector('[data-carousel-next]');
    const dotsContainer = carousel.querySelector('.carousel-dots');

    if (!track || slides.length === 0) {
        return;
    }

    const numDots = Math.min(Math.max(slides.length, 3), 4);
    const dots = [];

    if (dotsContainer) {
        dotsContainer.innerHTML = '';
        for (let i = 0; i < numDots; i++) {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'carousel-dot';
            dot.setAttribute('data-carousel-dot', String(i));
            dot.setAttribute('role', 'tab');
            dot.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
            dot.setAttribute('aria-label', `Show certificate slide group ${i + 1}`);
            dotsContainer.appendChild(dot);
            dots.push(dot);
        }
    }

    let currentIndex = 0;
    const autoplayDelay = 5000;
    let autoplayTimer = null;

    function updateDots() {
        let activeDotIndex = 0;
        if (slides.length > 1) {
            activeDotIndex = Math.round((currentIndex / (slides.length - 1)) * (numDots - 1));
        }
        dots.forEach((dot, index) => {
            const isActive = index === activeDotIndex;
            dot.classList.toggle('is-active', isActive);
            dot.setAttribute('aria-selected', String(isActive));
        });
    }

    function renderSlide(index) {
        track.style.transform = `translateX(-${index * 100}%)`;
        updateDots();
    }

    function goTo(index) {
        const lastIndex = slides.length - 1;

        if (index < 0) {
            currentIndex = lastIndex;
        } else if (index > lastIndex) {
            currentIndex = 0;
        } else {
            currentIndex = index;
        }

        renderSlide(currentIndex);
    }

    function nextSlide() {
        goTo(currentIndex + 1);
    }

    function prevSlide() {
        goTo(currentIndex - 1);
    }

    function stopAutoplay() {
        if (autoplayTimer) {
            window.clearInterval(autoplayTimer);
            autoplayTimer = null;
        }
    }

    function startAutoplay() {
        stopAutoplay();
        autoplayTimer = window.setInterval(nextSlide, autoplayDelay);
    }

    if (nextButton) {
        nextButton.addEventListener('click', () => {
            nextSlide();
            startAutoplay();
        });
    }

    if (prevButton) {
        prevButton.addEventListener('click', () => {
            prevSlide();
            startAutoplay();
        });
    }

    dots.forEach((dot, index) => {
        dot.addEventListener('click', () => {
            const targetIndex = slides.length > 1 ? Math.round((index / (numDots - 1)) * (slides.length - 1)) : 0;
            goTo(targetIndex);
            startAutoplay();
        });
    });

    carousel.addEventListener('mouseenter', stopAutoplay);
    carousel.addEventListener('mouseleave', startAutoplay);

    carousel.addEventListener('focusin', stopAutoplay);
    carousel.addEventListener('focusout', (event) => {
        if (!carousel.contains(event.relatedTarget)) {
            startAutoplay();
        }
    });

    renderSlide(currentIndex);
    startAutoplay();
})();
