/* =========================================================
   KARL STUDIO — Interactions
   ========================================================= */

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Nav: solid background after scrolling ---------- */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  const toggle = $("#navToggle");
  const links = $("#navLinks");
  const setMenu = (open) => {
    toggle.classList.toggle("is-open", open);
    links.classList.toggle("is-open", open);
    document.body.style.overflow = open ? "hidden" : "";
  };
  toggle.addEventListener("click", () => setMenu(!links.classList.contains("is-open")));
  $$("a", links).forEach((a) => a.addEventListener("click", () => setMenu(false)));

  /* ---------- Reveal on scroll (staggered per parent) ---------- */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const siblings = $$(":scope > .reveal", el.parentElement);
        el.style.transitionDelay = `${Math.max(0, siblings.indexOf(el)) * 80}ms`;
        el.classList.add("is-visible");
        revealObserver.unobserve(el);
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );
  $$(".reveal").forEach((el) => revealObserver.observe(el));

  /* ---------- Hero product slider (homepage only) ----------
     Native scroll-snap handles touch swipes and trackpads;
     we add arrows, dots, keyboard, mouse-drag and autoplay. */
  const track = $("#sliderTrack");
  if (track) (() => {
  const slides = $$(".slide", track);
  const panels = $$(".hero__panel");
  const dotsWrap = $("#sliderDots");
  let current = 0;
  let autoplay = null;
  const stopAutoplay = () => { clearInterval(autoplay); autoplay = null; };

  const setActive = (i) => {
    current = i;
    const product = slides[i].dataset.product;
    dots.forEach((d, j) => d.classList.toggle("is-active", j === i));
    panels.forEach((p) => p.classList.toggle("is-active", p.dataset.product === product));
  };

  const goTo = (i) => {
    const n = (i + slides.length) % slides.length;
    track.scrollTo({ left: n * track.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
    setActive(n);
  };

  // One dot per image; a gap separates each product's group
  const dots = slides.map((slide, i) => {
    const dot = document.createElement("button");
    dot.className = "slider__dot";
    if (i === 0 || slide.dataset.product !== slides[i - 1].dataset.product) dot.classList.add("group-start");
    dot.setAttribute("aria-label", `Show image ${i + 1}`);
    dot.addEventListener("click", () => { goTo(i); stopAutoplay(); });
    dotsWrap.appendChild(dot);
    return dot;
  });

  // Sync state after a swipe / trackpad scroll settles
  let scrollTimer;
  track.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      if (i !== current) setActive(i);
    }, 80);
  }, { passive: true });

  $("#prevBtn").addEventListener("click", () => { goTo(current - 1); stopAutoplay(); });
  $("#nextBtn").addEventListener("click", () => { goTo(current + 1); stopAutoplay(); });
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1); stopAutoplay(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1); stopAutoplay(); }
  });

  // Mouse drag (touch already swipes natively)
  let dragging = false, dragStartX = 0, dragStartScroll = 0;
  track.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") return;
    dragging = true;
    dragStartX = e.clientX;
    dragStartScroll = track.scrollLeft;
    track.classList.add("is-dragging");
    track.setPointerCapture(e.pointerId);
    stopAutoplay();
  });
  track.addEventListener("pointermove", (e) => {
    if (dragging) track.scrollLeft = dragStartScroll - (e.clientX - dragStartX);
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    track.classList.remove("is-dragging");
    const delta = e.clientX - dragStartX;
    const threshold = track.clientWidth * 0.15;
    goTo(delta < -threshold ? current + 1 : delta > threshold ? current - 1 : current);
  };
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", endDrag);
  track.addEventListener("touchstart", stopAutoplay, { passive: true });
  track.addEventListener("wheel", stopAutoplay, { passive: true });

  // Keep the current image in place when the window resizes
  window.addEventListener("resize", () => { track.scrollLeft = current * track.clientWidth; });

  // Autoplay every 5s until the visitor interacts
  if (!reduceMotion) autoplay = setInterval(() => goTo(current + 1), 5000);
  setActive(0);
  })();

  /* ---------- Product page gallery (detail pages only) ---------- */
  const pdMain = $("#pdMain");
  const thumbs = $$(".pd-thumb");
  thumbs.forEach((thumb) =>
    thumb.addEventListener("click", () => {
      if (thumb.classList.contains("is-active")) return;
      thumbs.forEach((t) => t.classList.toggle("is-active", t === thumb));
      pdMain.classList.add("is-swapping");               // fade out…
      setTimeout(() => {
        pdMain.src = thumb.dataset.src;
        pdMain.alt = thumb.dataset.alt;
        pdMain.onload = () => pdMain.classList.remove("is-swapping"); // …fade in once loaded
        if (pdMain.complete) pdMain.classList.remove("is-swapping");
      }, reduceMotion ? 0 : 200);
    })
  );

  /* ---------- Product filter ---------- */
  const filters = $$(".filter");
  const products = $$(".product");
  const applyFilter = (cat) => {
    filters.forEach((b) => b.classList.toggle("is-active", b.dataset.filter === cat));
    products.forEach((p) => {
      const show = cat === "all" || p.dataset.cat === cat;
      p.classList.toggle("is-hidden", !show);
      if (show) p.classList.add("is-visible");
    });
  };
  filters.forEach((btn) => btn.addEventListener("click", () => applyFilter(btn.dataset.filter)));

  /* ---------- Toast ---------- */
  const toast = $("#toast");
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-show"), 2400);
  };

  /* ---------- Reservations (remembered in localStorage) ----------
     Each piece can be reserved once. After that it is sold out everywhere:
     its photos turn black & white and its Reserve buttons read "Sold out".
     Ctrl+R (Cmd+R on Mac) clears every reservation and reloads. */
  const STORE_KEY = "karlstudio.reservations";
  const ORDERS_KEY = "karlstudio.orders";
  let reserved;
  try { reserved = new Set(JSON.parse(localStorage.getItem(STORE_KEY)) || []); }
  catch { reserved = new Set(); }

  const save = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify([...reserved])); } catch {}
  };

  const ITEM_KEYS = { "Grid Chair": "chair", "Bridge Console": "table", "Bloom Lamp": "lamp" };
  const PHOTO_RE = /images\/(chair|table|lamp)-/;   // product photos (not the certificates)

  const paint = (btn) => {
    const soldOut = reserved.has(btn.dataset.name);
    btn.classList.toggle("is-soldout", soldOut);
    btn.disabled = soldOut;
    btn.textContent = soldOut ? "Sold out" : "Reserve";
    // the price line, the product card and the detail-page hero get the sold-out look too
    btn.closest(".hero__buy, .product__foot")?.classList.toggle("is-soldout", soldOut);
    btn.closest(".product, .pd-hero")?.classList.toggle("is-soldout", soldOut);
  };
  const paintAll = () => {
    const soldKeys = new Set([...reserved].map((n) => ITEM_KEYS[n]));
    $$("img").forEach((img) => {
      const m = (img.getAttribute("src") || "").match(PHOTO_RE);
      img.classList.toggle("is-soldout", !!m && soldKeys.has(m[1]));
    });
    $$(".add").forEach(paint);
  };

  // Reserve opens the reservation page for that piece
  $$(".add").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = ITEM_KEYS[btn.dataset.name];
      if (key && !reserved.has(btn.dataset.name)) window.location.href = `reserve.html?item=${key}`;
    });
  });
  paintAll();

  // Coming back with the Back button (page restored from cache): re-read reservations
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    try {
      reserved.clear();
      (JSON.parse(localStorage.getItem(STORE_KEY)) || []).forEach((n) => reserved.add(n));
    } catch {}
    paintAll();
  });

  // Ctrl+R / Cmd+R: reset everything (every piece back in stock) and reload
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "r") {
      e.preventDefault();
      try { localStorage.removeItem(STORE_KEY); localStorage.removeItem(ORDERS_KEY); } catch {}
      window.location.reload();
    }
  });

  // Shared with reserve.js
  window.KS = { reserved, save, showToast, paintAll };
})();

/* ---------- Touch "hover" (iOS / Android) ----------
   Phones have no hover, and iOS Safari barely shows :active on a quick tap.
   On touch, mark the pressed control with .is-pressed and keep it long
   enough (300ms) for the shrink + blue-clip animation to be seen. */
(() => {
  const PRESSABLE = ".btn, .add, .filter, .icon-btn, .nav__toggle, .swatch, .slider__tab, .pd-thumb, .product__link";
  const HOLD = 300;
  document.addEventListener("touchstart", (e) => {
    const el = e.target.closest(PRESSABLE);
    if (!el) return;
    clearTimeout(el._pressTimer);
    el.classList.add("is-pressed");
    const release = () => {
      el.removeEventListener("touchend", release);
      el.removeEventListener("touchcancel", release);
      el._pressTimer = setTimeout(() => el.classList.remove("is-pressed"), HOLD);
    };
    el.addEventListener("touchend", release);
    el.addEventListener("touchcancel", release);
  }, { passive: true });
  // Coming back with the browser's Back button: clear any leftover pressed state
  window.addEventListener("pageshow", () => {
    document.querySelectorAll(".is-pressed").forEach((el) => el.classList.remove("is-pressed"));
  });
})();
