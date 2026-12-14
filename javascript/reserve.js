/* =========================================================
   KARL STUDIO — Reservation page (reserve.html?item=chair|table|lamp)
   Form → yellow "are you sure?" dialog → send animation
   (certificate + letter pop out, kraft paper wraps them into an
   envelope, envelope flies off) → "Reserved" check.
   ========================================================= */

(() => {
  const $ = (sel) => document.querySelector(sel);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const KS = window.KS;   // from main.js: reserved set, save(), showToast()

  const ITEMS = {
    chair: { name: "Grid Chair",     cat: "Seating",  price: "8,800",  img: "../images/chair-1.jpg", cert: "../images/certi-chair.jpg", page: "chair.html" },
    table: { name: "Bridge Console", cat: "Tables",   price: "14,500", img: "../images/table-2.jpg", cert: "../images/certi-table.jpg", page: "table.html" },
    lamp:  { name: "Bloom Lamp",     cat: "Lighting", price: "6,200",  img: "../images/lamp-1.jpg",  cert: "../images/certi-lamp.jpg",  page: "lamp.html" },
  };
  const key = new URLSearchParams(location.search).get("item");
  const item = ITEMS[key];
  if (!item) { location.replace("index.html#shop"); return; }

  /* ---------- Saved reservation details (name, address, number) ---------- */
  const ORDERS_KEY = "karlstudio.orders";
  const loadOrders = () => { try { return JSON.parse(localStorage.getItem(ORDERS_KEY)) || {}; } catch { return {}; } };
  const saveOrders = (o) => { try { localStorage.setItem(ORDERS_KEY, JSON.stringify(o)); } catch {} };

  /* ---------- Fill the page for this piece ---------- */
  document.title = `Reserve ${item.name} — KARL STUDIO`;
  $("#rvImg").src = item.img;
  $("#rvImg").alt = item.name;
  $("#rvCat").textContent = item.cat;
  $("#rvName").textContent = item.name;
  $("#rvPrice").innerHTML = `${item.price} <small>KC</small>`;
  $("#rvBack").href = item.page;
  $("#rvModalItem").textContent = item.name;
  $("#rvCert").src = item.cert;
  $("#rvCertLink").href = item.cert;

  const formView = $("#rvForm");
  const doneView = $("#rvDone");
  const form = $("#reserveForm");
  const fName = $("#fName");
  const fAddress = $("#fAddress");

  /* ---------- Done view ---------- */
  const showDone = (order, animate) => {
    $("#rvDoneText").textContent =
      `Your certificate of authenticity and a letter from Karl are on their way. ` +
      `The ${item.name} ships at some point in 2077.`;
    $("#rvDoneItem").textContent = item.name;
    $("#rvDoneName").textContent = order?.name || "—";
    $("#rvDoneAddress").textContent = order?.address || "—";
    $("#rvDoneNo").textContent = order?.no || "—";
    formView.hidden = true;
    doneView.hidden = false;
    doneView.classList.toggle("is-instant", !animate);
    doneView.classList.remove("is-in");
    requestAnimationFrame(() => requestAnimationFrame(() => doneView.classList.add("is-in")));
    window.scrollTo(0, 0);
  };
  const showForm = () => {
    doneView.hidden = true;
    formView.hidden = false;
  };

  // Already reserved this piece? Go straight to the summary.
  if (KS.reserved.has(item.name)) showDone(loadOrders()[key], false);

  $("#rvCancel").addEventListener("click", () => {
    const orders = loadOrders();
    const old = orders[key];
    delete orders[key];
    saveOrders(orders);
    KS.reserved.delete(item.name);
    KS.save();
    KS.paintAll();
    if (old) { fName.value = old.name; fAddress.value = old.address; }
    showForm();
    KS.showToast(`Reservation cancelled: ${item.name}`);
  });

  /* ---------- Form ---------- */
  const check = (input) => {
    const ok = input.value.trim().length > 0;
    input.closest(".field").classList.toggle("is-invalid", !ok);
    return ok;
  };
  [fName, fAddress].forEach((input) =>
    input.addEventListener("input", () => {
      if (input.closest(".field").classList.contains("is-invalid")) check(input);
    })
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const okName = check(fName);
    const okAddress = check(fAddress);
    if (!okName) return fName.focus();
    if (!okAddress) return fAddress.focus();
    openModal();
  });

  /* ---------- Yellow confirm dialog ---------- */
  const modal = $("#rvModal");
  const agree = $("#rvAgree");
  const okBtn = $("#rvModalOk");
  let lastFocus = null;

  const openModal = () => {
    lastFocus = document.activeElement;
    agree.checked = false;
    okBtn.disabled = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add("is-open")));
    agree.focus();
  };
  const closeModal = (restoreFocus = true) => {
    modal.classList.remove("is-open");
    document.body.style.overflow = "";
    setTimeout(() => { modal.hidden = true; }, reduceMotion ? 0 : 250);
    if (restoreFocus && lastFocus) lastFocus.focus();
  };

  agree.addEventListener("change", () => { okBtn.disabled = !agree.checked; });
  $("#rvModalCancel").addEventListener("click", () => closeModal());
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden && modal.classList.contains("is-open")) closeModal();
  });

  okBtn.addEventListener("click", async () => {
    if (!agree.checked) return;
    const order = {
      name: fName.value.trim(),
      address: fAddress.value.trim(),
      no: `KS-2077-${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`,
      date: new Date().toISOString(),
    };
    const orders = loadOrders();
    orders[key] = order;
    saveOrders(orders);
    KS.reserved.add(item.name);
    KS.save();
    KS.paintAll();

    closeModal(false);
    if (!reduceMotion) await playSend();
    showDone(order, true);
  });

  /* =========================================================
     Send animation
     ========================================================= */
  const stage = $("#rvStage");
  const pack = $("#rvPack");
  const cert = $("#rvCert");
  const letter = $("#rvLetter");
  const caption = $("#rvCaption");
  const base = $(".rv-env--base");
  const hinges = {
    l: $(".rv-hinge--l"), r: $(".rv-hinge--r"),
    b: $(".rv-hinge--b"), t: $(".rv-hinge--t"),
  };
  const flaps = [...document.querySelectorAll(".rv-flap")];
  const label = $(".rv-env-label");
  const seal = $(".rv-seal");

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
  const EASE_FOLD = "cubic-bezier(0.65, 0, 0.35, 1)";
  const go = (el, keyframes, opts) =>
    el.animate(keyframes, { fill: "forwards", easing: EASE_OUT, ...opts });
  const say = (text) => {
    caption.classList.remove("is-show");
    setTimeout(() => { caption.textContent = text; caption.classList.add("is-show"); }, 180);
  };
  const T = (x, y, r, s) => `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`;

  async function playSend() {
    // Sizes: the wrapped envelope (with its flaps unfolded) must fit on screen
    const vw = window.innerWidth, vh = window.innerHeight;
    const pw = Math.round(Math.min(vw * 0.4, vh * 0.26, 260));   // paper width when wrapped
    const ph = Math.round(pw * 1.425);                            // A-series paper ratio
    const big = Math.min(vw * 0.42, (vh * 0.66) / 1.425, 420) / pw; // papers are larger when they first pop out
    pack.style.setProperty("--pw", `${pw}px`);
    pack.style.setProperty("--ph", `${ph}px`);
    pack.style.setProperty("--ew", `${Math.round(pw * 1.12)}px`);
    pack.style.setProperty("--eh", `${Math.round(ph * 1.08)}px`);

    await Promise.all([cert, letter].map((img) => (img.decode ? img.decode().catch(() => {}) : null)));

    stage.hidden = false;
    document.body.style.overflow = "hidden";
    const running = [];
    const track = (a) => { running.push(a); return a.finished; };

    await track(go(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: 350 }));

    // 1 — certificate and letter glide in slowly from the left, one after the other
    //     (no bounce: one long, smooth deceleration)
    say("Certificate of authenticity  +  a letter from Karl");
    const dx = pw * big * 0.56;
    const fromLeft = -(vw / 2 + pw * big);   // just off the left edge of the screen
    // a quarter of the way along a straight line (keeps the speed smooth while it fades in)
    const quarter = (to) => fromLeft + (to - fromLeft) * 0.25;
    const GLIDE = { duration: 1600, easing: "cubic-bezier(0.16, 1, 0.3, 1)" };
    cert.style.zIndex = 1;   // the letter travels out from behind the certificate
    track(go(cert, [
      { transform: T(fromLeft, 0, 0, big), opacity: 0 },
      { transform: T(quarter(-dx), 0, 0, big), opacity: 1, offset: 0.25 },
      { transform: T(-dx, 0, 0, big), opacity: 1 },
    ], GLIDE));
    await wait(450);
    await track(go(letter, [
      { transform: T(fromLeft, 0, 0, big), opacity: 0 },
      { transform: T(quarter(dx), 0, 0, big), opacity: 1, offset: 0.25 },
      { transform: T(dx, 0, 0, big), opacity: 1 },
    ], GLIDE));
    cert.style.zIndex = "";  // letter back on top for the stack
    await wait(1400);

    // 2 — papers stack in the centre, the kraft sheet opens out underneath
    say("Wrapping…");
    track(go(cert, [{ transform: T(-dx, 0, 0, big) }, { transform: T(-5, 3, 0, 1) }], { duration: 750, easing: EASE_FOLD }));
    track(go(letter, [{ transform: T(dx, 0, 0, big) }, { transform: T(5, -3, 0, 1) }], { duration: 750, easing: EASE_FOLD }));
    await wait(350);
    track(go(base, [{ opacity: 0, transform: "scale(0.85)" }, { opacity: 1, transform: "scale(1)" }], { duration: 450 }));
    flaps.forEach((f) => track(go(f, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 150 })));
    track(go(hinges.l, [{ transform: "rotateY(-90deg)" }, { transform: "rotateY(0deg)" }], { duration: 550, delay: 150 }));
    track(go(hinges.r, [{ transform: "rotateY(90deg)" }, { transform: "rotateY(0deg)" }], { duration: 550, delay: 150 }));
    track(go(hinges.b, [{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0deg)" }], { duration: 550, delay: 150 }));
    await track(go(hinges.t, [{ transform: "rotateX(90deg)" }, { transform: "rotateX(0deg)" }], { duration: 550, delay: 150 }));
    await wait(250);

    // 3 — the kraft paper folds in around them: left, right, bottom, then the top flap
    const fold = (el, from, to, dur) =>
      track(go(el, [{ transform: from }, { transform: to }], { duration: dur, easing: EASE_FOLD }));
    fold(hinges.l, "rotateY(0deg)", "rotateY(180deg)", 520);
    await wait(260);
    fold(hinges.r, "rotateY(0deg)", "rotateY(-180deg)", 520);
    await wait(300);
    fold(hinges.b, "rotateX(0deg)", "rotateX(180deg)", 520);
    await wait(340);
    await fold(hinges.t, "rotateX(0deg)", "rotateX(-180deg)", 580);

    track(go(label, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }));
    await track(go(seal, [
      { transform: "scale(0) rotate(-30deg)", opacity: 0 },
      { transform: "scale(1.25) rotate(6deg)", opacity: 1, offset: 0.65 },
      { transform: "scale(1) rotate(0deg)", opacity: 1 },
    ], { duration: 420 }));
    await wait(450);

    // 4 — off it goes: straight up and out of the top of the screen
    say("Sent. See you in 2077.");
    const out = vh / 2 + pw * 1.6;   // far enough that the whole envelope has left the screen
    await track(go(pack, [
      { transform: "translateY(0)" },
      { transform: `translateY(${-out}px)` },
    ], { duration: 850, easing: "cubic-bezier(0.55, 0, 0.85, 0.35)" }));
    await wait(450);

    await go(stage, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).finished;

    // Reset so it can play again (e.g. after a cancel)
    stage.hidden = true;
    document.body.style.overflow = "";
    running.forEach((a) => a.cancel());
    stage.getAnimations().forEach((a) => a.cancel());
    caption.textContent = "";
    caption.classList.remove("is-show");
  }
})();
