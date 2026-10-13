

document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.classList.remove("is-loading");
});

const onPageRestore = [];
window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
        document.body.classList.remove("fade-out");
    }
    onPageRestore.forEach(fn => fn());
});

document.addEventListener("DOMContentLoaded", () => {

    const scrollObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("visible");
                scrollObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll(".animate-on-scroll")
        .forEach(el => scrollObserver.observe(el));

    const MOBILE_MAX = 840;

    const boutonMenu = document.querySelector(".menu-toggle");
    const menuNavigation = document.querySelector(".main-nav");
    const voileMenu = document.querySelector(".nav-scrim");

    if (boutonMenu && menuNavigation && voileMenu) {

        const mouvementReduit = window.matchMedia("(prefers-reduced-motion: reduce)");

        const REBOND   = 0.18;
        const REPONSE  = 0.42;

        const TAUX_DECELERATION = 0.998;

        const PART_CONGE = 0.42;

        const SEUIL_GESTE     = 8;
        const FENETRE_VITESSE = 90;

        let yCourant = null;
        let arreterRessort = null;
        let menuOuvert = false;

        const hauteurFeuille = () => menuNavigation.offsetHeight;

        const poserFeuille = (y) => {
            const h = hauteurFeuille();
            if (!h) return;
            const dehors = y >= h - 0.5;
            menuNavigation.style.transform = `translate3d(0, ${y}px, 0)`;
            menuNavigation.style.visibility = dehors ? "hidden" : "visible";
            voileMenu.style.opacity = String(Math.max(0, Math.min(1, 1 - y / h)));
            voileMenu.style.visibility = dehors ? "hidden" : "visible";
        };

        const lancerRessort = ({ depart, cible, vitesse, rebond, onFrame, onFin }) => {
            const w = (2 * Math.PI) / REPONSE;
            const k = w * w;
            const c = 2 * (1 - rebond) * w;

            let x = depart - cible;
            let v = vitesse;
            let dernierT = null;
            let frame = 0;

            const pas = (maintenant) => {
                if (dernierT === null) dernierT = maintenant;

                const dt = Math.min((maintenant - dernierT) / 1000, 0.064);
                dernierT = maintenant;

                const n = Math.max(1, Math.ceil(dt / (1 / 240)));
                const h = dt / n;
                for (let i = 0; i < n; i++) {
                    v += (-k * x - c * v) * h;
                    x += v * h;
                }

                onFrame(cible + x);

                if (Math.abs(x) < 0.35 && Math.abs(v) < 6) {
                    onFrame(cible);
                    onFin && onFin();
                    return;
                }
                frame = requestAnimationFrame(pas);
            };

            frame = requestAnimationFrame(pas);
            return () => cancelAnimationFrame(frame);
        };

        const allerVers = (y, vitesse = 0, onArrivee = null) => {
            arreterRessort && arreterRessort();
            arreterRessort = null;

            if (mouvementReduit.matches) {
                yCourant = y;
                poserFeuille(y);
                onArrivee && onArrivee();
                return;
            }

            arreterRessort = lancerRessort({
                depart: yCourant ?? hauteurFeuille(),
                cible: y,
                vitesse,

                rebond: y === 0 ? REBOND : 0,
                onFrame: (val) => { yCourant = val; poserFeuille(val); },
                onFin: () => { arreterRessort = null; onArrivee && onArrivee(); }
            });
        };

        const projeter = (vitesse) =>
            (vitesse / 1000) * TAUX_DECELERATION / (1 - TAUX_DECELERATION);

        const elastique = (depassement, dimension, k = 0.55) =>
            (depassement * dimension * k) / (dimension + k * Math.abs(depassement));

        const marquerOuvert = (actif) => {
            siteHeader?.classList.toggle("menu-open", actif);
            document.body.classList.toggle("menu-open", actif);
        };

        const ouvrirMenu = () => {
            if (menuOuvert) return;
            menuOuvert = true;
            marquerOuvert(true);
            boutonMenu.classList.add("is-active");
            boutonMenu.setAttribute("aria-expanded", "true");
            boutonMenu.setAttribute("aria-label", "Fermer le menu");
            voileMenu.removeAttribute("aria-hidden");
            allerVers(0);
        };

        const fermerMenu = ({ rendreFocus = true, instantane = false } = {}) => {
            if (!menuOuvert) return;
            menuOuvert = false;
            boutonMenu.classList.remove("is-active");
            boutonMenu.setAttribute("aria-expanded", "false");
            boutonMenu.setAttribute("aria-label", "Ouvrir le menu");
            voileMenu.setAttribute("aria-hidden", "true");

            if (instantane) {
                arreterRessort && arreterRessort();
                arreterRessort = null;
                marquerOuvert(false);
            } else {
                allerVers(hauteurFeuille(), 0, () => marquerOuvert(false));
            }
            if (rendreFocus) boutonMenu.focus({ preventScroll: true });
        };

        boutonMenu.addEventListener("click", () => {
            menuOuvert ? fermerMenu() : ouvrirMenu();
        });

        voileMenu.addEventListener("click", () => fermerMenu());

        menuNavigation.querySelectorAll("a").forEach(lien => {
            lien.addEventListener("click", () => fermerMenu({ rendreFocus: false }));
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && menuOuvert) fermerMenu();
        });

        menuNavigation.addEventListener("dragstart", (e) => e.preventDefault());

        let pointeur = null;
        let glisse = false;
        let departDoigtY = 0;
        let departFeuilleY = 0;
        let echantillons = [];

        menuNavigation.addEventListener("pointerdown", (e) => {
            if (pointeur !== null) return;
            pointeur = e.pointerId;
            glisse = false;
            departDoigtY = e.clientY;
            departFeuilleY = yCourant ?? 0;
            echantillons = [{ y: e.clientY, t: performance.now() }];
        });

        menuNavigation.addEventListener("pointermove", (e) => {
            if (e.pointerId !== pointeur) return;
            const dy = e.clientY - departDoigtY;

            if (!glisse) {
                if (Math.abs(dy) < SEUIL_GESTE) return;
                glisse = true;
                menuNavigation.setPointerCapture(pointeur);
                arreterRessort && arreterRessort();
                arreterRessort = null;
                departFeuilleY = yCourant ?? 0;
                departDoigtY = e.clientY;
            }

            const h = hauteurFeuille();
            let y = departFeuilleY + (e.clientY - departDoigtY);
            if (y < 0) y = -elastique(-y, h);
            yCourant = y;
            poserFeuille(y);

            echantillons.push({ y: e.clientY, t: performance.now() });
            if (echantillons.length > 6) echantillons.shift();
        });

        const relacherFeuille = (e) => {
            if (e.pointerId !== pointeur) return;
            pointeur = null;
            if (!glisse) return;
            glisse = false;

            const h = hauteurFeuille();
            const maintenant = performance.now();
            const repere = echantillons.find(s => maintenant - s.t <= FENETRE_VITESSE)
                        || echantillons[0];
            const dt = Math.max(maintenant - repere.t, 1);
            const vitesse = ((e.clientY - repere.y) / dt) * 1000;

            if ((yCourant ?? 0) + projeter(vitesse) > h * PART_CONGE) {
                fermerMenu({ rendreFocus: false });
                allerVers(h, vitesse, () => marquerOuvert(false));
            } else {
                allerVers(0, vitesse);
            }
        };
        menuNavigation.addEventListener("pointerup", relacherFeuille);
        menuNavigation.addEventListener("pointercancel", relacherFeuille);

        const reposerFeuille = () => {
            if (window.innerWidth > MOBILE_MAX) {
                menuNavigation.style.transform = "";
                menuNavigation.style.visibility = "";
                voileMenu.style.opacity = "";
                voileMenu.style.visibility = "";
                yCourant = null;
                return;
            }
            if (menuOuvert) return;
            yCourant = hauteurFeuille();
            poserFeuille(yCourant);
        };

        reposerFeuille();

        window.addEventListener("resize", () => {

            if (window.innerWidth > MOBILE_MAX) {
                fermerMenu({ rendreFocus: false, instantane: true });
            }
            reposerFeuille();
        }, { passive: true });

        window.addEventListener("load", reposerFeuille);

        onPageRestore.push(() => {
            fermerMenu({ rendreFocus: false, instantane: true });
            reposerFeuille();
        });
    }

    const siteHeader = document.querySelector(".site-header");
    const heroCtaBtn = document.querySelector("#hero-start-btn");
    const heroSection = document.querySelector(".hero-section");

    if (siteHeader) {

        if (heroCtaBtn) {
            const ctaObserver = new IntersectionObserver((entries) => {
                entries.forEach(entry => {

                    siteHeader.classList.toggle("show-cta", !entry.isIntersecting);
                });
            }, { threshold: 0 });
            ctaObserver.observe(heroCtaBtn);
        }

        const DELTA_MIN = 6;

        let seuilMasquage  = siteHeader.offsetHeight;
        let dernierY       = Math.max(0, window.scrollY);
        let frameEnAttente = false;

        const majMasquageHeader = () => {

            const y     = Math.max(0, window.scrollY);
            const delta = y - dernierY;

            if (window.innerWidth > MOBILE_MAX
                || siteHeader.classList.contains("menu-open")
                || y <= seuilMasquage) {
                siteHeader.classList.remove("is-hidden");
                document.body.classList.remove("header-hidden");
                dernierY = y;
                return;
            }

            if (Math.abs(delta) < DELTA_MIN) return;

            const masquer = delta > 0;
            siteHeader.classList.toggle("is-hidden", masquer);

            document.body.classList.toggle("header-hidden", masquer);
            dernierY = y;
        };

        window.addEventListener("scroll", () => {
            if (frameEnAttente) return;
            frameEnAttente = true;
            requestAnimationFrame(() => {
                majMasquageHeader();
                frameEnAttente = false;
            });
        }, { passive: true });

        window.addEventListener("resize", () => {
            seuilMasquage = siteHeader.offsetHeight;
            majMasquageHeader();
        }, { passive: true });

        window.addEventListener("load", () => {
            dernierY = Math.max(0, window.scrollY);
        });

        onPageRestore.push(() => {
            dernierY = Math.max(0, window.scrollY);
            siteHeader.classList.remove("is-hidden");
            document.body.classList.remove("header-hidden");
        });

        document.querySelectorAll('.scroll-down-indicator, a.btn[href="#services"]').forEach((lien) => {
            lien.addEventListener("click", (e) => {
                if (window.innerWidth > MOBILE_MAX) return;
                const cible = document.querySelector(lien.getAttribute("href"));
                if (!cible) return;
                e.preventDefault();
                const top = cible.getBoundingClientRect().top + window.scrollY;
                window.scrollTo({ top, behavior: "smooth" });
            });
        });

        if (heroSection) {

            const headerObserver = new IntersectionObserver((entries) => {
                entries.forEach(entry => {

                    siteHeader.classList.toggle("is-scrolled", !entry.isIntersecting);
                });
            }, { threshold: 0 });
            headerObserver.observe(heroSection);

            const SEUIL_FLOTTANT = 24;

            const updateFloatingState = () => {
                siteHeader.classList.toggle("is-floating", window.scrollY <= SEUIL_FLOTTANT);
            };
            window.addEventListener("scroll", updateFloatingState, { passive: true });

            updateFloatingState();
            window.addEventListener("load", updateFloatingState);
            onPageRestore.push(updateFloatingState);
        }

    }
});

const dureeFonduPage = () => {
    const brut = getComputedStyle(document.documentElement)
        .getPropertyValue("--duration-page-fade").trim();
    const ms = brut.endsWith("ms") ? parseFloat(brut) : parseFloat(brut) * 1000;

    return Number.isFinite(ms) ? ms : 250;
};

const normaliserChemin = (chemin) =>
    chemin.replace(/index\.html$/, "").replace(/\/+$/, "") || "/";

document.querySelectorAll(".transition-link").forEach(link => {
    link.addEventListener("click", function (e) {
        const targetUrl = this.getAttribute("href");

        const isSamePageAnchor = targetUrl.startsWith("#");

        const currentPage = normaliserChemin(window.location.pathname);
        const isCurrentPageAnchor =
            targetUrl.includes("#") &&
            normaliserChemin(targetUrl.split("#")[0] || "/") === currentPage;

        if (targetUrl && !isSamePageAnchor && !isCurrentPageAnchor) {
            e.preventDefault();
            document.body.classList.add("fade-out");

            setTimeout(() => { window.location.href = targetUrl; }, dureeFonduPage());
        }
    });
});

document.querySelectorAll(".link-arrow, .link-placeholder").forEach(link => {
    link.addEventListener("click", (e) => {
        e.preventDefault();
        alert("En cours de construction...");
    });
});

const emailInput = document.getElementById("email");

if (emailInput) {
    document.addEventListener("DOMContentLoaded", () => {
        emailInput.focus();
    });
}

const passwordToggle = document.querySelector(".password-toggle");
const passwordInput = document.getElementById("password");

if (passwordToggle && passwordInput) {
    const icon = passwordToggle.querySelector("span");

    passwordToggle.addEventListener("click", (e) => {
        e.preventDefault();
        const isHidden = passwordInput.getAttribute("type") === "password";

        passwordInput.setAttribute("type", isHidden ? "text" : "password");
        icon.textContent = isHidden ? "visibility" : "visibility_off";

        passwordToggle.setAttribute("aria-pressed", isHidden ? "true" : "false");
        passwordInput.focus();
    });
}

const capsWarning = document.getElementById("caps-warning");

if (passwordInput && capsWarning) {
    const updateCapsLock = (e) => {
        const capsOn = e.getModifierState("CapsLock");
        capsWarning.classList.toggle("is-visible", capsOn);
        capsWarning.setAttribute("aria-hidden", capsOn ? "false" : "true");
    };

    passwordInput.addEventListener("keydown", updateCapsLock);
    passwordInput.addEventListener("keyup", updateCapsLock);

    passwordInput.addEventListener("blur", () => {
        capsWarning.classList.remove("is-visible");
        capsWarning.setAttribute("aria-hidden", "true");
    });
}

const submitBtn = document.querySelector(".form-stack .btn-primary[type='submit']");
const errorBanner = document.getElementById("error-banner");

const passInput = document.getElementById("password");

if (submitBtn && errorBanner) {

    submitBtn.addEventListener("click", (e) => {
        e.preventDefault();

        [emailInput, passInput].forEach(i => i.classList.remove("has-error"));
        errorBanner.classList.remove("visible");

        const emailEmpty = !emailInput.value.trim();
        const passEmpty = !passInput.value.trim();

        const emailInvalid = !emailEmpty && !emailInput.validity.valid;

        let message = "";

        if (emailEmpty && passEmpty) {
            emailInput.classList.add("has-error");
            passInput.classList.add("has-error");
            message = "Veuillez remplir tous les champs.";
        } else if (emailEmpty) {
            emailInput.classList.add("has-error");
            message = "Veuillez saisir votre adresse email.";
        } else if (passEmpty) {
            passInput.classList.add("has-error");
            message = "Veuillez saisir votre mot de passe.";
        } else if (emailInvalid) {
            emailInput.classList.add("has-error");
            message = "Adresse email invalide.";
        }

        if (message) {

            errorBanner.innerHTML =
                `<span class="material-symbols-outlined error-icon">error</span> ${message}`;
            errorBanner.classList.add("visible");
            return;
        }

    });

    [emailInput, passInput].forEach(input => {
        input.addEventListener("input", () => {
            input.classList.remove("has-error");

            const stillHasError = [emailInput, passInput].some(i => i.classList.contains("has-error"));
            if (!stillHasError) errorBanner.classList.remove("visible");
        });
    });
}

const channelsRoot = document.querySelector(".contact-channels");

if (channelsRoot) {

    const liveRegion = channelsRoot.querySelector(".channel-copy-live");

    const timers = new WeakMap();

    const fallbackCopy = (text) => {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "absolute";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } finally { ta.remove(); }
    };

    const markCopied = (button) => {
        button.classList.remove("is-copied");

        void button.offsetWidth;
        button.classList.add("is-copied");
        if (liveRegion) liveRegion.textContent = "Copié dans le presse-papiers";

        const previous = timers.get(button);
        if (previous) clearTimeout(previous);
        const t = setTimeout(() => {
            button.classList.remove("is-copied");
            if (liveRegion) liveRegion.textContent = "";
        }, 1800);
        timers.set(button, t);
    };

    channelsRoot.addEventListener("click", (event) => {
        const button = event.target.closest(".channel-copy");
        if (!button) return;
        const text = button.dataset.copy;
        if (!text) return;

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text)
                .then(() => markCopied(button))
                .catch(() => { fallbackCopy(text); markCopied(button); });
        } else {
            fallbackCopy(text);
            markCopied(button);
        }
    });
}

const servicesLayout = document.querySelector(".services-layout");

if (servicesLayout) {
    const serviceBlocks   = document.querySelectorAll(".service-block[id]");
    const sidebarNavLinks = document.querySelectorAll(".services-sidebar .nav-link");
    const sidebar         = document.querySelector(".services-sidebar");

    document.body.classList.add("has-pill-nav");

    let idActifPose = null;

    const activateSidebarLink = (activeId) => {

        if (activeId === idActifPose) return;
        idActifPose = activeId;

        sidebarNavLinks.forEach(link => {
            const isActive = link.getAttribute("href") === `#${activeId}`;
            link.classList.toggle("is-active", isActive);

            if (isActive && window.innerWidth <= 840 && sidebar) {
                const sidebarRect = sidebar.getBoundingClientRect();
                const linkRect    = link.getBoundingClientRect();
                sidebar.scrollTo({
                    left: sidebar.scrollLeft + linkRect.left - sidebarRect.left
                          - (sidebarRect.width / 2) + (linkRect.width / 2),
                    behavior: "smooth"
                });
            }
        });
    };

    const pageHeader = document.querySelector(".site-header");

    const hauteurZoneCollante = () => {
        const headerH = pageHeader?.offsetHeight ?? 80;
        const isMobile = window.innerWidth <= 840;
        return headerH + (isMobile ? (sidebar?.offsetHeight ?? 0) : 0);
    };

    const updateStickyTop = () => {
        const buffer = window.innerWidth <= 840 ? 16 : 32;
        document.documentElement.style.setProperty(
            "--sticky-top",
            `${hauteurZoneCollante() + buffer}px`
        );
    };

    let overhangPose = null;
    let clipPose     = null;

    const syncPillGlass = () => {
        const racine = document.documentElement;
        let overhang = 0;
        let clip     = 0;

        if (sidebar && pageHeader && window.innerWidth <= 840) {
            const barre  = sidebar.getBoundingClientRect();
            const basHdr = pageHeader.getBoundingClientRect().bottom;

            let accostee = barre.top <= basHdr + 1;

            if (!accostee) {
                const topColle = parseFloat(getComputedStyle(sidebar).top) || 0;
                accostee = barre.top <= topColle + 1;
            }

            if (accostee) overhang = Math.max(0, barre.bottom - basHdr);
            clip = Math.max(0, basHdr - barre.top);
        }

        if (overhang !== overhangPose) {
            racine.style.setProperty("--pill-glass-overhang", `${overhang}px`);
            overhangPose = overhang;
        }
        if (clip !== clipPose) {
            racine.style.setProperty("--pill-bar-clip", `${clip}px`);
            clipPose = clip;
        }
    };

    const PART_LECTURE = 0.4;
    const ligneDeLecture = () => {
        const stickyTop = parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue("--sticky-top")
        ) || 112;
        return stickyTop + (window.innerHeight - stickyTop) * PART_LECTURE;
    };

    let rafSommaire = null;

    const syncSidebarScroll = () => {
        rafSommaire = null;
        if (!sidebar || window.innerWidth <= 840) return;

        const course = sidebar.scrollHeight - sidebar.clientHeight;
        if (course <= 0) return;

        const lienActif = sidebar.querySelector(".nav-link.is-active");
        if (!lienActif) return;
        const groupeActif = lienActif.closest(".nav-group");
        const blocActif   = document.getElementById(lienActif.getAttribute("href").slice(1));
        if (!groupeActif || !blocActif) return;

        const bloc = blocActif.getBoundingClientRect();
        const q = Math.min(1, Math.max(0, (ligneDeLecture() - bloc.top) / bloc.height));

        const point = groupeActif.offsetTop + q * groupeActif.offsetHeight;

        const cible = Math.min(course, Math.max(0, point - sidebar.clientHeight / 2));

        if (Math.abs(cible - sidebar.scrollTop) >= 0.5) sidebar.scrollTop = cible;
    };

    const demanderSyncSommaire = () => {
        if (rafSommaire === null) rafSommaire = requestAnimationFrame(syncSidebarScroll);
    };

    const updateStickyMetrics = () => {
        updateStickyTop();
        syncPillGlass();

        idActifPose = null;

        syncSidebarScroll();
    };

    updateStickyMetrics();
    window.addEventListener("resize", updateStickyMetrics, { passive: true });
    window.addEventListener("load", updateStickyMetrics, { once: true });

    onPageRestore.push(updateStickyMetrics);

    const remesurerJointure = (e, boite, propriete) => {
        if (e.target === boite && e.propertyName === propriete) syncPillGlass();
    };

    pageHeader?.addEventListener("transitionend",
        (e) => remesurerJointure(e, pageHeader, "transform"));
    sidebar?.addEventListener("transitionend",
        (e) => remesurerJointure(e, sidebar, "top"));

    let navScrollActive   = false;
    let navScrollDebounce = null;

    const syncSidebar = () => {
        if (navScrollActive) return;
        const ligne = ligneDeLecture();
        let activeId = serviceBlocks[0].id;

        serviceBlocks.forEach(block => {
            if (block.getBoundingClientRect().top <= ligne) {
                activeId = block.id;
            }
        });

        activateSidebarLink(activeId);
    };

    window.addEventListener("scroll", () => {

        syncPillGlass();

        demanderSyncSommaire();

        if (navScrollActive) {

            clearTimeout(navScrollDebounce);
            navScrollDebounce = setTimeout(() => {
                navScrollActive = false;
                syncSidebar();
            }, 150);
        } else {
            syncSidebar();
        }
    }, { passive: true });
    syncSidebar();

    syncSidebarScroll();

    let annulerAttente = null;

    const apresScroll = (fn) => {
        annulerAttente?.();

        let minuteur = setTimeout(terminer, 250);
        const onScroll = () => {
            clearTimeout(minuteur);
            minuteur = setTimeout(terminer, 120);
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        annulerAttente = () => {
            clearTimeout(minuteur);
            window.removeEventListener("scroll", onScroll);
            annulerAttente = null;
        };
        function terminer() { annulerAttente?.(); fn(); }
    };

    sidebarNavLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const targetId = link.getAttribute("href").slice(1);

            navScrollActive = true;
            clearTimeout(navScrollDebounce);
            activateSidebarLink(targetId);

            const targetEl = document.getElementById(targetId);
            if (!targetEl) return;
            const top = targetEl.getBoundingClientRect().top + window.scrollY
                        - hauteurZoneCollante();
            window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });

            apresScroll(() => {
                const ecart = targetEl.getBoundingClientRect().top - hauteurZoneCollante();
                if (Math.abs(ecart) > 1 && Math.abs(ecart) <= 60) {
                    window.scrollBy({ top: ecart, behavior: "auto" });
                }
            });
        });
    });

    document.querySelectorAll(".services-sidebar .sub-nav a, .site-footer a[href^='#']").forEach(link => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const targetId = link.getAttribute("href").slice(1);
            const targetEl = document.getElementById(targetId);
            if (!targetEl) return;

            const grille        = targetEl.closest(".service-sub-grid");
            const premiereFiche = grille?.querySelector(".service-sub-item");
            const enPremiereRangee = premiereFiche
                && Math.abs(targetEl.offsetTop - premiereFiche.offsetTop) < 1;
            const elScroll = (enPremiereRangee && targetEl.closest(".service-block")) || targetEl;

            elScroll.scrollIntoView({ behavior: "smooth", block: "start" });

            apresScroll(() => {

                const marge = parseFloat(getComputedStyle(elScroll).scrollMarginTop) || 0;
                const ecart = elScroll.getBoundingClientRect().top - marge;
                if (Math.abs(ecart) > 1 && Math.abs(ecart) <= 60) {
                    elScroll.scrollIntoView({ behavior: "auto", block: "start" });
                }

                if (!targetEl.classList.contains("service-sub-item")) return;

                targetEl.classList.remove("is-highlighted");
                void targetEl.offsetWidth;
                targetEl.classList.add("is-highlighted");
                targetEl.addEventListener("animationend", () => {
                    targetEl.classList.remove("is-highlighted");
                }, { once: true });
            });
        });
    });
}

const contactForm = document.getElementById("contact-form");

if (contactForm) {
    const contactError   = document.getElementById("contact-error");
    const contactSuccess = document.getElementById("contact-success");
    const nameInput      = document.getElementById("contact-name");
    const mailInput      = document.getElementById("contact-email");
    const msgInput       = document.getElementById("contact-message");
    const requiredFields = [nameInput, mailInput, msgInput];

    const showError = (message) => {
        contactSuccess.classList.remove("visible");
        contactError.innerHTML =
            `<span class="material-symbols-outlined error-icon">error</span> ${message}`;
        contactError.classList.add("visible");
    };

    const clearBanners = () => {
        contactError.classList.remove("visible");
        contactSuccess.classList.remove("visible");
    };

    contactForm.addEventListener("submit", (e) => {
        e.preventDefault();

        requiredFields.forEach(i => i.classList.remove("has-error"));
        clearBanners();

        const nameEmpty = !nameInput.value.trim();
        const mailEmpty = !mailInput.value.trim();
        const msgEmpty  = !msgInput.value.trim();
        const mailInvalid = !mailEmpty && !mailInput.validity.valid;

        if (nameEmpty) nameInput.classList.add("has-error");
        if (mailEmpty || mailInvalid) mailInput.classList.add("has-error");
        if (msgEmpty) msgInput.classList.add("has-error");

        if (nameEmpty || mailEmpty || msgEmpty) {
            showError("Veuillez remplir les champs requis.");
            return;
        }
        if (mailInvalid) {
            showError("Adresse courriel invalide.");
            return;
        }

        contactSuccess.innerHTML =
            `<span class="material-symbols-outlined">check_circle</span> Message reçu — on revient vers vous le plus rapidement possible!`;
        contactSuccess.classList.add("visible");
        contactForm.reset();
        contactSuccess.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    requiredFields.forEach(input => {
        input.addEventListener("input", () => {
            input.classList.remove("has-error");
            const stillHasError = requiredFields.some(i => i.classList.contains("has-error"));
            if (!stillHasError) contactError.classList.remove("visible");
        });
    });

    const serviceDropdown   = document.getElementById("services-dropdown");
    const serviceTrigger    = document.getElementById("services-trigger");
    const tagsContainer     = document.getElementById("services-tags");

    const serviceCheckboxes = serviceDropdown
        ? serviceDropdown.querySelectorAll('.checkbox-input[name="services"]')
        : [];

    const SERVICE_LABELS = {
        "arpentage":     "Arpentage",
        "minier":        "Secteur Minier",
        "civil":         "Génie Civil",
        "architecture":  "Architecture",
        "environnement": "Environnement",
        "territoire":    "Municipalités",
        "autre":         "Autre",
    };

    function updateTrigger() {
        const checked = [...serviceCheckboxes].filter(cb => cb.checked);
        const textEl  = serviceTrigger.querySelector(".services-trigger-text");
        if (checked.length === 0) {
            textEl.textContent = "Sélectionner des services…";
            serviceTrigger.classList.remove("has-selection");
        } else {
            textEl.textContent = checked.length === 1
                ? SERVICE_LABELS[checked[0].value]
                : `${checked.length} services sélectionnés`;
            serviceTrigger.classList.add("has-selection");
        }
    }

    function syncChips() {
        tagsContainer.innerHTML = "";
        [...serviceCheckboxes].filter(cb => cb.checked).forEach(cb => {
            const label = SERVICE_LABELS[cb.value] ?? cb.value;
            const chip  = document.createElement("span");
            chip.className = "service-chip";
            chip.innerHTML = `${label}<button type="button" class="service-chip-remove" aria-label="Retirer ${label}"><span class="material-symbols-outlined">close</span></button>`;
            chip.querySelector(".service-chip-remove").addEventListener("click", () => {
                cb.checked = false;
                syncChips();
                updateTrigger();
            });
            tagsContainer.appendChild(chip);
        });
    }

    function openDropdown() {
        serviceDropdown.classList.add("is-open");
        serviceTrigger.setAttribute("aria-expanded", "true");
    }

    function closeDropdown() {
        serviceDropdown.classList.remove("is-open");
        serviceTrigger.setAttribute("aria-expanded", "false");
    }

    if (serviceDropdown) {
        serviceTrigger.addEventListener("click", () => {
            serviceDropdown.classList.contains("is-open") ? closeDropdown() : openDropdown();
        });

        serviceCheckboxes.forEach(cb => cb.addEventListener("change", () => {
            syncChips();
            updateTrigger();
        }));

        document.addEventListener("click", (e) => {
            if (!serviceDropdown.contains(e.target)) closeDropdown();
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") closeDropdown();
        });

        contactForm.addEventListener("reset", () => requestAnimationFrame(() => {
            syncChips();
            updateTrigger();
        }));

        syncChips();
        updateTrigger();
    }
}
