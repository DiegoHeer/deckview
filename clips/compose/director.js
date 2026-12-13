// The main clip's director: plays the laptop, TV and phone recordings inside device frames,
// moved by the times in window.MANIFEST (see clips/lib/manifest.ts). The TV and the phone
// follow one clock, so a tap on the phone and the slide change on the TV stay together.
(() => {
  const M = window.MANIFEST;
  const $ = (id) => document.getElementById(id);
  const lap = $("lap");
  const tvv = $("tvv");
  const phv = $("phv");

  // The same seed gives the same typing rhythm on every run.
  let seed = 7;
  const rnd = (a, b) => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a);
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(r));

  function tween(ms, fn, ease = easeIO) {
    return new Promise((resolve) => {
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / ms);
        fn(ease(t));
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  const fadeTo = (el, to, ms) => {
    const from = +getComputedStyle(el).opacity;
    return tween(ms, (t) => {
      el.style.opacity = lerp(from, to, t);
    });
  };
  const place = (el, x, y) =>
    Object.assign(el.style, { left: `${x}px`, top: `${y}px` });

  // Waits until a playing video reaches `t` seconds.
  async function until(video, t) {
    while (video.currentTime < t && !video.ended) await frame();
  }

  // --- Layout, from the approved prototype ---
  const A = { x: 36, y: 400, s: 0.28 }; // the laptop, small, bottom left
  const T = { x: 440, y: 70 }; // the TV in the meeting room
  const T2 = { x: 70, y: 110 }; // the TV once the phone is in
  const P = { x: 960, y: 70 }; // the phone
  const TV_SCALE = 800 / 1280;

  async function laptopPlays() {
    await lap.play();
    await new Promise((r) => lap.addEventListener("ended", r, { once: true }));
  }

  async function toMeetingRoom() {
    const w = 1280 * A.s;
    const h = 720 * A.s;
    Object.assign($("bzA").style, {
      left: `${A.x - 12}px`,
      top: `${A.y - 12}px`,
      width: `${w + 24}px`,
      height: `${h + 24}px`,
    });
    Object.assign($("baseA").style, {
      left: `${A.x - 40}px`,
      top: `${A.y + h + 12}px`,
      width: `${w + 80}px`,
    });
    await tween(1100, (t) => {
      $("screen").style.transform =
        `translate(${A.x * t}px, ${A.y * t}px) scale(${lerp(1, A.s, t)})`;
      $("screen").style.borderRadius = `${6 * t}px`;
      $("bzA").style.opacity = t;
      $("baseA").style.opacity = t;
      place($("tv"), lerp(1400, T.x, t), T.y);
    });
    place($("chipA"), A.x, A.y - 62);
    place($("chipT"), T.x, T.y - 52);
    fadeTo($("chipA"), 1, 250);
    fadeTo($("chipT"), 1, 250);
  }

  async function typeAddress() {
    const bar = $("tvaddr");
    let typed = "";
    bar.innerHTML = '<span class="caret"></span>';
    await sleep(120);
    for (const ch of M.link) {
      typed += ch;
      bar.innerHTML = `${typed}<span class="caret"></span>`;
      await sleep(rnd(22, 48) + (/[./]/.test(ch) ? rnd(30, 70) : 0));
    }
    await sleep(250);
    bar.textContent = M.link;
  }

  // The TV video plays from its start: the page, the click on full screen, R, the QR code.
  async function tvOpensLink() {
    await tvv.play();
    fadeTo($("tvblank"), 0, 200);
    await until(tvv, M.tv.full);
    await tween(350, (t) => {
      $("tvchrome").style.transform = `translateY(${-30 * t}px)`;
    });
    await until(tvv, M.tv.key);
    const key = $("key");
    await fadeTo(key, 1, 120);
    key.style.transform = "translateY(3px)";
    key.style.boxShadow = "0 1px 0 #a1a1aa, 0 6px 16px rgba(0,0,0,.5)";
    await sleep(160);
    key.style.transform = "";
    key.style.boxShadow = "";
    await sleep(120);
    fadeTo(key, 0, 250);
  }

  async function phoneComesIn() {
    fadeTo($("chipA"), 0, 200);
    await tween(900, (t) => {
      const shift = lerp(0, -500, t);
      $("screen").style.transform =
        `translate(${A.x + shift}px, ${A.y}px) scale(${A.s})`;
      $("bzA").style.left = `${A.x - 12 + shift}px`;
      $("baseA").style.left = `${A.x - 40 + shift}px`;
      for (const id of ["screen", "bzA", "baseA"]) $(id).style.opacity = 1 - t;
      place($("tv"), lerp(T.x, T2.x, t), lerp(T.y, T2.y, t));
      place($("chipT"), lerp(T.x, T2.x, t), lerp(T.y, T2.y, t) - 52);
      $("phone").style.top = `${lerp(780, P.y, t)}px`;
    });
  }

  // The phone's camera shows the TV's real QR code, live from the TV video.
  function cameraFeed() {
    const ctx = $("cam").getContext("2d");
    const pad = 16;
    const { x, y, w, h } = M.qrBox;
    let on = true;
    const draw = () => {
      if (!on) return;
      // The QR box closes once the phone pairs; keep its last frame.
      if (tvv.currentTime < M.tv.paired - 0.1)
        ctx.drawImage(
          tvv,
          x - pad,
          y - pad,
          w + 2 * pad,
          h + 2 * pad,
          0,
          0,
          400,
          400,
        );
      requestAnimationFrame(draw);
    };
    draw();
    return () => {
      on = false;
    };
  }

  async function tap(x, y) {
    const f = $("finger");
    place(f, 10 + x, 34 + y);
    await fadeTo(f, 1, 110);
    await sleep(120);
    await fadeTo(f, 0, 160);
  }

  async function phoneScans() {
    const view = $("view");
    const cam = $("cam");
    const brk = $("brk");
    view.style.display = "block";
    const stop = cameraFeed();
    cam.style.filter = "blur(3px)";
    cam.style.transform = "rotate(4deg) scale(.9)";
    place($("chipP"), P.x - 40, P.y - 50);
    fadeTo($("chipP"), 1, 250);
    const qx = T2.x + (M.qrBox.x + M.qrBox.w / 2) * TV_SCALE;
    const qy = T2.y + (M.qrBox.y + M.qrBox.h / 2) * TV_SCALE;
    $("beamPath").setAttribute(
      "d",
      `M ${qx} ${qy} Q ${(qx + P.x) / 2} ${qy - 160} ${P.x + 30} ${P.y + 250}`,
    );
    fadeTo($("beam"), 1, 300);
    await tween(650, (t) => {
      cam.style.filter = `blur(${3 - 3 * t}px)`;
      cam.style.transform = `rotate(${4 - 4 * t}deg) scale(${0.9 + 0.1 * t})`;
    });
    await tween(300, (t) => {
      Object.assign(brk.style, {
        left: `${lerp(8, 16, t)}px`,
        top: `${lerp(120, 144, t)}px`,
        width: `${lerp(228, 212, t)}px`,
        height: `${lerp(260, 212, t)}px`,
      });
      brk.style.borderColor = t > 0.6 ? "#4ade80" : "rgba(255,255,255,.85)";
    });
    await fadeTo($("pill"), 1, 220);
    // The tap lands as the TV pairs (its QR box closes); a slow phone holds the banner.
    await until(tvv, M.tv.paired - 0.39);
    await tap(122, 404);
    fadeTo($("beam"), 0, 300);
    stop();
  }

  // One clock: phone time = TV time - phoneStart. The phone recording starts a moment
  // after pairing, so its first frame shows until then. If the scan scene ran late, the
  // phone starts a little into its recording instead of the TV going back.
  async function phoneIsRemote(phoneStart) {
    await fadeTo(phv, 1, 200);
    $("view").style.display = "none";
    await until(tvv, phoneStart);
    phv.currentTime = Math.max(0, tvv.currentTime - phoneStart);
    await phv.play();
    await until(phv, M.phone.next.at(-1) + 0.75);
  }

  async function sequence() {
    await laptopPlays();
    const pullBack = toMeetingRoom();
    await sleep(700);
    await typeAddress();
    await pullBack;
    await tvOpensLink();
    await until(tvv, M.tv.qr + 0.4);
    await phoneComesIn();
    await phoneScans();
    await phoneIsRemote((M.phone.startedAt - M.tv.startedAt) / 1000);
  }

  window.play = () =>
    sequence().then(
      () => {
        window.__done = true;
      },
      (e) => {
        window.__error = String(e);
      },
    );

  const videos = [
    [lap, M.laptop.file],
    [tvv, M.tv.file],
    [phv, M.phone.file],
  ];
  Promise.all(
    videos.map(
      ([video, src]) =>
        new Promise((resolve, reject) => {
          video.addEventListener("canplaythrough", resolve, { once: true });
          video.addEventListener(
            "error",
            () => reject(new Error(`cannot load ${src}`)),
            { once: true },
          );
          video.src = src;
          video.load();
        }),
    ),
  ).then(
    () => {
      window.__ready = true;
    },
    (e) => {
      window.__error = String(e);
    },
  );
})();
