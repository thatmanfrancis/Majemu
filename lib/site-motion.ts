// Scroll motion for the public pages. It writes styles straight to the DOM, because React
// re-rendering on every scroll frame would be too slow. The markup reads fine without it.

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
/** Eased progress through the window from..to. */
const span = (progress: number, from: number, to: number) => {
  const t = clamp((progress - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const naira = (amount: number) => `₦${Math.round(amount).toLocaleString("en-NG")}`;
const all = (selector: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string, root: ParentNode = document) => root.querySelector<HTMLElement>(selector)!;
/** 0 when a pinned section reaches the top of the screen, 1 when it lets go. */
const travel = (section: HTMLElement) => {
  const box = section.getBoundingClientRect();
  return -box.top / (box.height - innerHeight);
};

/** How far the hero invoice leans back, in degrees, and the CSS perspective it is seen from. */
const LEAN = 52, DEPTH = 1800;
const isPhone = () => innerWidth <= 820;

/** The hero invoice: starts under the centred headline, stands up and moves aside, splits, gets paid part by part, then joins up again. */
function invoiceStory(stage: HTMLElement) {
  const pin = one(".pin", stage), wrap = one(".sheet-wrap", stage), sheet = one(".sheet", stage), glow = one(".paper-light", stage), button = one(".hero .btn", stage), balance = one(".balance", stage), hint = one(".hint", stage);
  const slices = all(".slice", stage), steps = all(".step", stage), figures = all("[data-balance]", stage);
  const faces = slices.map((slice) => [...slice.children] as HTMLElement[]);
  // When each piece of copy is on screen, as [in, out] in story progress.
  const windows = [[-1, 0.07], [0.15, 0.27], [0.32, 0.46], [0.5, 0.8], [0.86, 2]];
  const payments = [[0.52, 0.58], [0.61, 0.68], [0.71, 0.78]];
  const amounts = [240_000, 600_000, 360_000];

  return (p: number, tiltX: number, tiltY: number) => {
    const phone = isPhone(), height = pin.clientHeight;
    const flat = span(p, 0.04, 0.14), aside = phone ? 1 : span(p, 0.08, 0.17), join = span(p, 0.83, 0.92), open = span(p, 0.29, 0.39) * (1 - join);
    const face = span(p, 0.31, 0.4) * (1 - span(p, 0.84, 0.91));
    const fit = phone ? Math.min((height * (height > 700 ? 0.55 : 0.49)) / 690, (innerWidth - 40) / 440) : Math.min((height - 150) / 690, (innerWidth * 0.42) / 440, 1.15);
    const scale = fit * mix(phone ? 1.1 : 1.5, 1, flat);
    // At first the sheet leans back, with its top edge just below the button.
    const lean = (LEAN * Math.PI) / 180, half = 310 * scale;
    const top = (half * Math.cos(lean) * DEPTH) / (DEPTH + half * Math.sin(lean));
    const below = button.offsetTop + button.offsetHeight + (phone ? 36 : 44) + top - wrap.offsetTop;
    wrap.style.translate = `${-0.24 * innerWidth * (1 - aside)}px ${below * (1 - flat)}px`;
    glow.style.transform = phone ? "" : `translateX(${-0.24 * innerWidth * (1 - aside)}px)`;
    sheet.style.transform = `scale(${scale}) rotateX(${mix(LEAN, 0, flat) - tiltY * 7}deg) rotateY(${tiltX * 9}deg)`;
    sheet.style.filter = p > 0.8 ? `drop-shadow(0 24px 40px rgb(0 0 0/${0.18 * join}))` : "none";
    // Light runs across the paper as it settles flat, and again once it is paid in full.
    const glint = p < 0.5 ? clamp((p - 0.04) / 0.2) : clamp((p - 0.89) / 0.1);
    sheet.style.setProperty("--shine", String(Math.sin(glint * Math.PI) * 0.8));
    sheet.style.setProperty("--shine-x", `${mix(100, 0, glint)}%`);
    stage.classList.toggle("cut", open > 0.02);

    let left = 1_200_000;
    slices.forEach((slice, index) => {
      const paid = span(p, payments[index][0], payments[index][1]);
      left -= amounts[index] * paid;
      slice.style.transform = `translateY(${(index - 1) * 26 * open}px)`;
      slice.style.setProperty("--f", String(face));
      const [document, due, settled] = faces[index];
      // The document sits on top, so that it fades into the installment below it.
      document.style.zIndex = "1";
      document.style.opacity = String(1 - face);
      due.style.opacity = face > 0 ? "1" : "0";
      settled.style.opacity = paid > 0 && face > 0 ? "1" : "0";
      settled.style.setProperty("--w", `${paid * 100}%`);
    });
    steps.forEach((step, index) => {
      const [from, to] = windows[index], enter = span(p, from, from + 0.04), exit = span(p, to - 0.04, to), opacity = enter * (1 - exit);
      step.style.opacity = String(opacity);
      step.style.visibility = opacity > 0.01 ? "visible" : "hidden";
      step.style.transform = `translateY(${(1 - enter - exit) * (phone ? 16 : index === 0 ? 24 : 50)}px)`;
    });
    balance.style.opacity = String(span(p, 0.34, 0.4) * (1 - span(p, 0.82, 0.86)));
    for (const figure of figures) figure.textContent = naira(left);
    stage.style.setProperty("--bg", String(span(p, 0.8, 0.87)));
    stage.style.setProperty("--done", String(span(p, 0.91, 0.95)));
    hint.style.opacity = String(1 - span(p, 0, 0.04));
  };
}

/** The bank feed: everything fades except the credit with the Majemu reference. */
function matchingFeed(section: HTMLElement) {
  const rows = all(".feed li", section), hit = rows.findIndex((row) => row.classList.contains("hit"));
  return (p: number) => rows.forEach((row, index) => {
    if (index === hit) {
      const matched = span(p, 0.28, 0.62);
      row.style.setProperty("--m", String(matched));
      row.style.transform = `scale(${1 + 0.035 * matched})`;
      return;
    }
    const lag = Math.abs(index - hit) * 0.015;
    row.style.opacity = String(1 - 0.68 * span(p, 0.18 + lag, 0.5 + lag));
    row.style.transform = `translateY(${(1 - span(p, -0.25 + index * 0.02, 0.02 + index * 0.02)) * 60}px)`;
  });
}

/** The client's phone: each screen rests for a while, then rolls to the next. */
function clientPhone(section: HTMLElement) {
  const roll = one(".roll", section), captions = all(".caps li", section);
  return (progress: number) => {
    const p = clamp(progress), at = span(p, 0.24, 0.4) + span(p, 0.62, 0.78);
    roll.style.transform = `translateY(${(-at * 100) / 3}%)`;
    captions.forEach((caption, index) => {
      const distance = at - index, opacity = clamp(1 - Math.abs(distance) * 2.2);
      caption.style.opacity = String(opacity);
      caption.style.visibility = opacity > 0.01 ? "visible" : "hidden";
      caption.style.transform = `translateY(${-distance * 70}px)`;
    });
  };
}

/** The retainer: each month's invoice lands on the last one and fills in, with nothing for the seller to do. */
function monthlyDeck(section: HTMLElement) {
  const cards = all(".month", section), rows = cards.map((card) => all("li", card)), sent = one("[data-sent]", section);
  return (progress: number) => {
    // The first card is already there, and the last one gets time to finish.
    const at = 0.3 + clamp(progress, 0, 0.94) / 0.94 * (cards.length - 0.3);
    const landed = cards.map((_, index) => (index ? span(at, index, index + 0.35) : 1));
    cards.forEach((card, index) => {
      const behind = landed.slice(index + 1).reduce((total, amount) => total + amount, 0);
      card.style.setProperty("--behind", String(behind));
      card.style.setProperty("--off", String(1 - landed[index]));
      card.style.visibility = landed[index] > 0 ? "visible" : "hidden";
      rows[index].forEach((row, line) => row.style.setProperty("--on", String(span(at, index + 0.3 + line * 0.17, index + 0.45 + line * 0.17))));
    });
    sent.textContent = String(landed.filter((amount) => amount > 0.5).length);
  };
}

/** Starts the motion for the page on screen. Returns a function that stops it. */
export function startSiteMotion() {
  const still = matchMedia("(prefers-reduced-motion:reduce)");
  const header = one(".site > header"), bars = all(".progress i", header);
  const stage = document.querySelector<HTMLElement>(".stage"), matching = document.querySelector<HTMLElement>(".matching"), client = document.querySelector<HTMLElement>(".client"), repeat = document.querySelector<HTMLElement>(".repeat");
  const drawInvoice = stage && invoiceStory(stage), drawFeed = matching && matchingFeed(matching), drawPhone = client && clientPhone(client), drawDeck = repeat && monthlyDeck(repeat);
  const statement = document.querySelector<HTMLElement>(".statement p"), words = statement ? all("span", statement) : [];
  const ticker = document.querySelector<HTMLElement>(".ticker"), lanes = ticker ? all(":scope > div", ticker) : [];
  const contents = all(".toc a"), chapters = all(".policy section");
  const toned = all(".site [data-tone]:not(header)"), mark = document.querySelector<HTMLElement>(".mark"), markImage = document.querySelector<HTMLElement>(".mark img");
  // With reduced motion the story moves between finished states instead of tweening.
  const rests = [0, 0.22, 0.42, 0.595, 0.695, 0.8, 1];

  let eased: number | null = null, frame = 0;
  let aimX = 0, aimY = 0, tiltX = 0, tiltY = 0;

  function draw() {
    frame = 0;
    const calm = still.matches;
    let moving = false, light = false;

    if (stage && drawInvoice) {
      const raw = clamp(travel(stage));
      const target = calm ? rests.reduce((best, rest) => (Math.abs(rest - raw) < Math.abs(best - raw) ? rest : best)) : raw;
      // A short lag gives the scroll some weight.
      eased = eased === null || calm || Math.abs(eased - target) < 0.0004 ? target : mix(eased, target, 0.14);
      tiltX = mix(tiltX, aimX, 0.08);
      tiltY = mix(tiltY, aimY, 0.08);
      moving = eased !== target || (raw < 1 && Math.abs(tiltX - aimX) + Math.abs(tiltY - aimY) > 0.002);
      drawInvoice(eased, tiltX, tiltY);
      light = eased > 0.84;
    }
    if (matching && drawFeed) drawFeed(calm ? 1 : travel(matching));
    if (client && drawPhone) drawPhone(calm ? Math.round(clamp(travel(client)) * 2) / 2 : travel(client));
    if (repeat && drawDeck) drawDeck(calm ? 1 : travel(repeat));
    if (chapters.length) {
      const passed = chapters.filter((chapter) => chapter.getBoundingClientRect().top < innerHeight * 0.35).length;
      const current = scrollY + innerHeight >= document.documentElement.scrollHeight - 2 ? chapters.length : Math.max(1, passed);
      contents.forEach((link, index) => link.classList.toggle("on", index === current - 1));
    }
    if (statement) {
      const box = statement.getBoundingClientRect();
      const lit = calm ? words.length : clamp((innerHeight * 0.82 - box.top) / (box.height + innerHeight * 0.28)) * words.length;
      words.forEach((word, index) => word.classList.toggle("on", index < lit));
    }
    if (ticker && !calm) {
      const box = ticker.getBoundingClientRect(), p = clamp((innerHeight - box.top) / (innerHeight + box.height));
      lanes.forEach((lane, index) => {
        const slack = lane.scrollWidth - innerWidth, along = index % 2 ? 1 - p : p;
        lane.style.transform = `translateX(${-slack * mix(0.08, 0.92, along)}px)`;
      });
    }
    if (!calm && mark && markImage) {
      const box = mark.getBoundingClientRect();
      markImage.style.transform = `translateY(${(1 - clamp((innerHeight - box.top) / box.height)) * 70}%)`;
    }
    for (const section of toned) {
      const box = section.getBoundingClientRect();
      if (box.top <= 36 && box.bottom > 36) light = section.dataset.tone === "light";
    }
    header.dataset.tone = light ? "light" : "dark";
    // While the landing page's invoice story is pinned nothing passes under the header, so it stays clear.
    header.toggleAttribute("data-solid", stage ? stage.getBoundingClientRect().bottom < innerHeight - 1 : true);
    // The bar is cut 20/50/30, the same way as the example invoice.
    const read = clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
    [[0, 0.2], [0.2, 0.7], [0.7, 1]].forEach(([from, to], index) => bars[index].style.setProperty("--v", String(clamp((read - from) / (to - from)))));

    if (moving) wake();
  }
  const wake = () => { frame ||= requestAnimationFrame(draw); };

  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.classList.remove("wait");
      reveal.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -12% 0px" });
  // Only things below the fold wait to be revealed, so nothing on screen blinks out.
  if (!still.matches) for (const element of all(".site .in")) if (element.getBoundingClientRect().top > innerHeight * 0.86) {
    element.classList.add("wait");
    reveal.observe(element);
  }

  const aim = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || still.matches || !stage || stage.getBoundingClientRect().bottom < 0) return;
    aimX = event.clientX / innerWidth - 0.5;
    aimY = event.clientY / innerHeight - 0.5;
    wake();
  };
  const events = new AbortController(), { signal } = events;
  addEventListener("scroll", wake, { passive: true, signal });
  addEventListener("resize", wake, { signal });
  addEventListener("pointermove", aim, { passive: true, signal });
  still.addEventListener("change", wake, { signal });
  draw();

  return () => {
    events.abort();
    reveal.disconnect();
    cancelAnimationFrame(frame);
  };
}
