/* ============================================================
   MAXIME REYNAUD - PORTFOLIO SCRIPTS
   Three.js Particle Network + GSAP ScrollTrigger Animations
   ============================================================ */

(function () {
    "use strict";

    /* ---------- Constants ---------- */
    const PARTICLE_COUNT = window.innerWidth < 768 ? 60 : 120;
    const CONNECTION_DIST_SQ = 150 * 150; // squared distance, avoids sqrt
    const MAX_LINE_VERTICES = PARTICLE_COUNT * (PARTICLE_COUNT - 1) * 3;

    const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ---------- DOM References ---------- */
    const particleCanvas = document.getElementById("particleCanvas");
    const matrixCanvas = document.getElementById("matrixCanvas");
    const scrollProgress = document.getElementById("scrollProgress");
    const nav = document.getElementById("nav");
    const navToggle = document.getElementById("navToggle");
    const mobileNav = document.getElementById("mobileNav");

    /* ---------- Visibility gating ---------- */
    let isTabVisible = !document.hidden;
    let particleRafId = null;
    let matrixRafId = null;
    let matrixLastDraw = 0;
    const MATRIX_INTERVAL = 50; // ms between matrix draws

    document.addEventListener("visibilitychange", () => {
        isTabVisible = !document.hidden;
        if (isTabVisible) {
            if (!particleRafId) startParticleLoop();
            if (!matrixRafId) startMatrixLoop();
        }
    });

    /* ==========================================================
       1. THREE.JS PARTICLE NETWORK BACKGROUND
       ========================================================== */
    let particleAnimate = null;

    function initParticleNetwork() {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        camera.position.z = 300;

        const renderer = new THREE.WebGLRenderer({
            canvas: particleCanvas,
            antialias: true,
            alpha: true,
        });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        // Particles
        const particlesGeometry = new THREE.BufferGeometry();
        const positions = new Float32Array(PARTICLE_COUNT * 3);
        const velocities = new Float32Array(PARTICLE_COUNT * 3);

        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const i3 = i * 3;
            positions[i3] = (Math.random() - 0.5) * 600;
            positions[i3 + 1] = (Math.random() - 0.5) * 600;
            positions[i3 + 2] = (Math.random() - 0.5) * 200;
            velocities[i3] = (Math.random() - 0.5) * 0.3;
            velocities[i3 + 1] = (Math.random() - 0.5) * 0.3;
            velocities[i3 + 2] = (Math.random() - 0.5) * 0.1;
        }

        particlesGeometry.setAttribute(
            "position",
            new THREE.BufferAttribute(positions, 3)
        );

        const particlesMaterial = new THREE.PointsMaterial({
            color: 0x00ff41,
            size: 2,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending,
        });

        const particles = new THREE.Points(particlesGeometry, particlesMaterial);
        scene.add(particles);

        // Pre-allocated line buffer (avoids per-frame GC)
        const linePositionsArray = new Float32Array(MAX_LINE_VERTICES);
        const linesGeometry = new THREE.BufferGeometry();
        const linesPosAttr = new THREE.BufferAttribute(linePositionsArray, 3);
        linesPosAttr.setUsage(THREE.DynamicDrawUsage);
        linesGeometry.setAttribute("position", linesPosAttr);
        linesGeometry.setDrawRange(0, 0);

        const linesMaterial = new THREE.LineBasicMaterial({
            color: 0x00ff41,
            transparent: true,
            opacity: 0.08,
            blending: THREE.AdditiveBlending,
        });

        const lines = new THREE.LineSegments(linesGeometry, linesMaterial);
        scene.add(lines);

        // Mouse tracking
        const mouse = { x: 0, y: 0 };
        document.addEventListener("mousemove", (e) => {
            mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        });

        // Resize handler
        function onResize() {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        }
        window.addEventListener("resize", onResize);

        // Animation frame
        particleAnimate = function () {
            if (!isTabVisible) {
                particleRafId = null;
                return;
            }
            particleRafId = requestAnimationFrame(particleAnimate);

            const pos = particlesGeometry.attributes.position.array;

            // Update particle positions
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                const i3 = i * 3;
                pos[i3] += velocities[i3];
                pos[i3 + 1] += velocities[i3 + 1];
                pos[i3 + 2] += velocities[i3 + 2];

                if (Math.abs(pos[i3]) > 300) velocities[i3] *= -1;
                if (Math.abs(pos[i3 + 1]) > 300) velocities[i3 + 1] *= -1;
                if (Math.abs(pos[i3 + 2]) > 100) velocities[i3 + 2] *= -1;
            }

            particlesGeometry.attributes.position.needsUpdate = true;

            // Update connection lines using squared distance (no sqrt)
            let lineIdx = 0;
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                const i3 = i * 3;
                for (let j = i + 1; j < PARTICLE_COUNT; j++) {
                    const j3 = j * 3;
                    const dx = pos[i3] - pos[j3];
                    const dy = pos[i3 + 1] - pos[j3 + 1];
                    const dz = pos[i3 + 2] - pos[j3 + 2];
                    const distSq = dx * dx + dy * dy + dz * dz;

                    if (distSq < CONNECTION_DIST_SQ) {
                        linePositionsArray[lineIdx++] = pos[i3];
                        linePositionsArray[lineIdx++] = pos[i3 + 1];
                        linePositionsArray[lineIdx++] = pos[i3 + 2];
                        linePositionsArray[lineIdx++] = pos[j3];
                        linePositionsArray[lineIdx++] = pos[j3 + 1];
                        linePositionsArray[lineIdx++] = pos[j3 + 2];
                    }
                }
            }

            linesPosAttr.needsUpdate = true;
            linesGeometry.setDrawRange(0, lineIdx / 3);

            // Subtle camera movement following mouse
            camera.position.x += (mouse.x * 30 - camera.position.x) * 0.02;
            camera.position.y += (mouse.y * 30 - camera.position.y) * 0.02;
            camera.lookAt(scene.position);

            renderer.render(scene, camera);
        };
    }

    function startParticleLoop() {
        if (particleAnimate && isTabVisible) {
            particleRafId = requestAnimationFrame(particleAnimate);
        }
    }

    /* ==========================================================
       2. MATRIX RAIN EFFECT (requestAnimationFrame, not setInterval)
       ========================================================== */
    let matrixDraw = null;

    function initMatrixRain() {
        const ctx = matrixCanvas.getContext("2d");
        let width = (matrixCanvas.width = window.innerWidth);
        let height = (matrixCanvas.height = window.innerHeight);

        const columns = Math.floor(width / 16);
        const drops = Array(columns).fill(1);
        const chars =
            "01アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン";

        matrixDraw = function (timestamp) {
            if (!isTabVisible) {
                matrixRafId = null;
                return;
            }
            matrixRafId = requestAnimationFrame(matrixDraw);

            // Throttle to ~20fps (50ms interval)
            if (timestamp - matrixLastDraw < MATRIX_INTERVAL) return;
            matrixLastDraw = timestamp;

            ctx.fillStyle = "rgba(10, 10, 15, 0.05)";
            ctx.fillRect(0, 0, width, height);

            ctx.fillStyle = "#00ff41";
            ctx.font = "12px monospace";

            for (let i = 0; i < drops.length; i++) {
                const text = chars[Math.floor(Math.random() * chars.length)];
                ctx.fillText(text, i * 16, drops[i] * 16);

                if (drops[i] * 16 > height && Math.random() > 0.98) {
                    drops[i] = 0;
                }
                drops[i]++;
            }
        };

        window.addEventListener("resize", () => {
            width = matrixCanvas.width = window.innerWidth;
            height = matrixCanvas.height = window.innerHeight;
        });
    }

    function startMatrixLoop() {
        if (matrixDraw && isTabVisible) {
            matrixRafId = requestAnimationFrame(matrixDraw);
        }
    }

    /* ==========================================================
       3. TYPING EFFECT
       ========================================================== */
    function initTypingEffect() {
        const commandEl = document.getElementById("heroCommand");
        if (!commandEl) return;

        const commands = [
            "whoami",
            "cat /etc/profile",
            "nmap -sV target.local",
            "python3 exploit.py",
            "hashcat -m 0 hash.txt",
        ];

        if (REDUCED_MOTION) {
            commandEl.textContent = commands[0];
            return;
        }

        let cmdIndex = 0;
        let charIndex = 0;
        let isDeleting = false;
        let typingSpeed = 80;

        function type() {
            const currentCmd = commands[cmdIndex];

            if (isDeleting) {
                commandEl.textContent = currentCmd.substring(0, charIndex - 1);
                charIndex--;
                typingSpeed = 40;
            } else {
                commandEl.textContent = currentCmd.substring(0, charIndex + 1);
                charIndex++;
                typingSpeed = 80 + Math.random() * 40;
            }

            if (!isDeleting && charIndex === currentCmd.length) {
                typingSpeed = 2000;
                isDeleting = true;
            } else if (isDeleting && charIndex === 0) {
                isDeleting = false;
                cmdIndex = (cmdIndex + 1) % commands.length;
                typingSpeed = 500;
            }

            setTimeout(type, typingSpeed);
        }

        type();
    }

    /* ==========================================================
       4. GSAP SCROLL ANIMATIONS
       ========================================================== */
    function initScrollAnimations() {
        gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

        // Counters animate up from 0 (the HTML holds the real values)
        document.querySelectorAll(".hero-stat-value").forEach((el) => {
            el.textContent = "0";
        });

        // --- Hero Entrance ---
        const heroTl = gsap.timeline({ delay: 0.5 });
        heroTl
            .to(".hero-name-line", {
                opacity: 1,
                y: 0,
                duration: 0.8,
                stagger: 0.2,
                ease: "power3.out",
            })
            .to(
                ".hero-titles",
                { opacity: 1, duration: 0.6, ease: "power2.out" },
                "-=0.3"
            )
            .to(
                ".hero-stats",
                { opacity: 1, duration: 0.6, ease: "power2.out" },
                "-=0.2"
            )
            .to(
                ".hero-scroll-indicator",
                { opacity: 1, duration: 0.6, ease: "power2.out" },
                "-=0.1"
            );

        // --- Counter Animation ---
        heroTl.add(() => {
            document.querySelectorAll(".hero-stat-value").forEach((el) => {
                const target = parseInt(el.dataset.count, 10);
                gsap.to(el, {
                    textContent: target,
                    duration: 1.5,
                    ease: "power2.out",
                    snap: { textContent: 1 },
                });
            });
        }, "-=0.6");

        // --- Nav visibility ---
        if (nav) {
            ScrollTrigger.create({
                trigger: "#about",
                start: "top 80%",
                onEnter: () => nav.classList.add("visible"),
                onLeaveBack: () => nav.classList.remove("visible"),
            });
        }

        // --- Active nav link highlighting ---
        const sections = [
            "about", "journey", "experience", "projects",
            "competitions", "education", "skills", "contact",
        ];
        sections.forEach((id) => {
            ScrollTrigger.create({
                trigger: `#${id}`,
                start: "top center",
                end: "bottom center",
                onEnter: () => setActiveNav(id),
                onEnterBack: () => setActiveNav(id),
            });
        });

        // --- Reveal text animations ---
        gsap.utils.toArray(".reveal-text").forEach((el) => {
            gsap.to(el, {
                scrollTrigger: {
                    trigger: el,
                    start: "top 85%",
                    toggleActions: "play none none none",
                },
                opacity: 1,
                y: 0,
                duration: 0.8,
                ease: "power3.out",
            });
        });

        // --- Reveal items with stagger ---
        const revealGroups = [
            ".about-highlights",
            ".journey-path",
            ".timeline",
            ".projects-grid",
            ".competitions-grid",
            ".education-main",
            ".certifications",
            ".skills-grid",
            ".contact-links",
        ];

        revealGroups.forEach((groupSelector) => {
            const group = document.querySelector(groupSelector);
            if (!group) return;
            const items = group.querySelectorAll(".reveal-item");
            if (items.length === 0) return;

            gsap.to(items, {
                scrollTrigger: {
                    trigger: group,
                    start: "top 85%",
                    toggleActions: "play none none none",
                },
                opacity: 1,
                y: 0,
                duration: 0.7,
                stagger: 0.12,
                ease: "power3.out",
            });
        });

        // Also handle standalone reveal-items (like contact terminal)
        gsap.utils.toArray(".reveal-item").forEach((el) => {
            if (el.closest(".about-highlights, .journey-path, .timeline, .projects-grid, .competitions-grid, .education-main, .certifications, .skills-grid, .contact-links")) return;
            gsap.to(el, {
                scrollTrigger: {
                    trigger: el,
                    start: "top 85%",
                    toggleActions: "play none none none",
                },
                opacity: 1,
                y: 0,
                duration: 0.7,
                ease: "power3.out",
            });
        });

        // --- Section title parallax ---
        gsap.utils.toArray(".section-title").forEach((title) => {
            gsap.from(title, {
                scrollTrigger: {
                    trigger: title,
                    start: "top 90%",
                    end: "top 40%",
                    scrub: 1,
                },
                y: 30,
                opacity: 0.3,
            });
        });

        // --- Section line grow ---
        gsap.utils.toArray(".section-line").forEach((line) => {
            gsap.from(line, {
                scrollTrigger: {
                    trigger: line,
                    start: "top 85%",
                    toggleActions: "play none none none",
                },
                width: 0,
                duration: 0.8,
                ease: "power2.out",
            });
        });

        // --- Journey line draw ---
        const journeyLine = document.querySelector(".journey-line");
        if (journeyLine) {
            gsap.from(journeyLine, {
                scrollTrigger: {
                    trigger: ".journey-path",
                    start: "top 80%",
                    end: "bottom 40%",
                    scrub: 1,
                },
                scaleY: 0,
                transformOrigin: "top center",
            });
        }

        // --- Timeline line draw ---
        const timelineLine = document.querySelector(".timeline-line");
        if (timelineLine) {
            gsap.from(timelineLine, {
                scrollTrigger: {
                    trigger: ".timeline",
                    start: "top 80%",
                    end: "bottom 40%",
                    scrub: 1,
                },
                scaleY: 0,
                transformOrigin: "top center",
            });
        }

        // --- Skill bars animation ---
        gsap.utils.toArray(".skill-fill, .lang-fill").forEach((bar) => {
            const targetWidth = bar.dataset.width;
            if (!targetWidth) return;

            ScrollTrigger.create({
                trigger: bar,
                start: "top 90%",
                once: true,
                onEnter: () => {
                    bar.style.width = targetWidth;
                },
            });
        });

        // --- Project cards hover glow follow ---
        document.querySelectorAll(".project-card").forEach((card) => {
            card.addEventListener("mousemove", (e) => {
                const rect = card.getBoundingClientRect();
                const glow = card.querySelector(".project-card-glow");
                if (glow) {
                    const x = e.clientX - rect.left;
                    const y = e.clientY - rect.top;
                    glow.style.left = x - rect.width + "px";
                    glow.style.top = y - rect.height + "px";
                }
            });
        });

        // --- Parallax backgrounds on sections ---
        gsap.utils.toArray(".section").forEach((section) => {
            gsap.to(section, {
                scrollTrigger: {
                    trigger: section,
                    start: "top bottom",
                    end: "bottom top",
                    scrub: true,
                },
                backgroundPositionY: "50%",
            });
        });

        // --- Hero parallax on scroll ---
        gsap.fromTo(".hero-content",
            { y: 0, opacity: 1 },
            {
                scrollTrigger: {
                    trigger: ".hero",
                    start: "top top",
                    end: "bottom top",
                    scrub: true,
                    invalidateOnRefresh: true,
                },
                y: 150,
                opacity: 0,
                immediateRender: false,
            }
        );

        // --- About card float effect ---
        gsap.to(".about-card", {
            scrollTrigger: {
                trigger: ".about-card",
                start: "top bottom",
                end: "bottom top",
                scrub: true,
            },
            y: -20,
        });
    }

    /* ==========================================================
       5. SCROLL PROGRESS BAR
       ========================================================== */
    function initScrollProgress() {
        if (!scrollProgress) return;
        window.addEventListener("scroll", () => {
            const scrollTop = window.scrollY;
            const docHeight =
                document.documentElement.scrollHeight - window.innerHeight;
            const scrollPercent = (scrollTop / docHeight) * 100;
            scrollProgress.style.width = scrollPercent + "%";
        });
    }

    /* ==========================================================
       6. NAV ACTIVE LINK
       ========================================================== */
    function setActiveNav(sectionId) {
        document.querySelectorAll(".nav-link").forEach((link) => {
            link.classList.toggle(
                "active",
                link.getAttribute("data-section") === sectionId
            );
        });
    }

    /* ==========================================================
       7. SMOOTH SCROLL FOR NAV LINKS
       ========================================================== */
    function initSmoothScroll() {
        document
            .querySelectorAll('.nav-link, .mobile-nav-link')
            .forEach((link) => {
                link.addEventListener("click", (e) => {
                    const targetId = link.getAttribute("href");
                    if (!targetId.startsWith("#")) return;
                    e.preventDefault();
                    const target = document.querySelector(targetId);
                    if (target && !animationsReady) {
                        window.scrollTo({ top: target.offsetTop - 64, behavior: REDUCED_MOTION ? "auto" : "smooth" });
                    } else if (target) {
                        gsap.to(window, {
                            scrollTo: { y: target, offsetY: 64 },
                            duration: 1,
                            ease: "power3.inOut",
                        });
                    }
                    // Close mobile nav if open
                    setMobileNav(false);
                });
            });
    }

    /* ==========================================================
       8. MOBILE NAV TOGGLE
       ========================================================== */
    function setMobileNav(isOpen) {
        if (!navToggle || !mobileNav) return;
        mobileNav.classList.toggle("open", isOpen);
        navToggle.classList.toggle("active", isOpen);
        navToggle.setAttribute("aria-expanded", isOpen);
        const spans = navToggle.querySelectorAll("span");
        spans[0].style.transform = isOpen ? "rotate(45deg) translate(5px, 5px)" : "none";
        spans[1].style.opacity = isOpen ? "0" : "1";
        spans[2].style.transform = isOpen ? "rotate(-45deg) translate(5px, -5px)" : "none";
    }

    function initMobileNav() {
        if (!navToggle || !mobileNav) return;
        navToggle.addEventListener("click", () => {
            setMobileNav(!mobileNav.classList.contains("open"));
        });
    }

    /* ==========================================================
       9. GLITCH ON SCROLL (section titles)
       ========================================================== */
    function initGlitchOnScroll() {
        const glitchTexts = document.querySelectorAll(".glitch-text");
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("glitch-active");
                    }
                });
            },
            { threshold: 0.5 }
        );

        glitchTexts.forEach((el) => observer.observe(el));
    }

    /* ==========================================================
       INIT
       ========================================================== */
    // Backgrounds are decorative: a failure (e.g. no WebGL) must not stop the page
    function initBackground(name, initFn) {
        try {
            initFn();
        } catch (err) {
            console.warn(name + " background disabled:", err);
        }
    }

    // Without GSAP or with reduced motion, show everything in its final state
    function showStaticContent() {
        document.documentElement.classList.remove("anim");
        if (nav) nav.classList.add("visible");
        document.querySelectorAll(".hero-stat-value").forEach((el) => {
            el.textContent = el.dataset.count;
        });
        document.querySelectorAll(".skill-fill, .lang-fill").forEach((bar) => {
            if (bar.dataset.width) bar.style.width = bar.dataset.width;
        });
    }

    let animationsReady = false;

    function init() {
        if (!REDUCED_MOTION) {
            initBackground("Particle", initParticleNetwork);
            initBackground("Matrix", initMatrixRain);
        }
        initTypingEffect();
        initScrollProgress();
        initSmoothScroll();
        initMobileNav();
        initGlitchOnScroll();

        // Start animation loops
        startParticleLoop();
        startMatrixLoop();

        // GSAP is undefined if the CDN is blocked or fails
        try {
            if (REDUCED_MOTION) {
                showStaticContent();
            } else {
                initScrollAnimations();
                animationsReady = true;
            }
        } catch (err) {
            console.warn("Scroll animations disabled:", err);
            showStaticContent();
        }
        clearTimeout(window.animFallback);
    }

    // Start when DOM is ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
