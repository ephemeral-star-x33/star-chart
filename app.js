(() => {
  const canvas = document.querySelector("#scene");
  const ctx = canvas.getContext("2d");
  const sceneWrap = document.querySelector("#scene-wrap");
  const search = document.querySelector("#search");
  const range = document.querySelector("#distance-range");
  const rangeValue = document.querySelector("#range-value");
  const countLabel = document.querySelector("#visible-count");
  const list = document.querySelector("#catalog-list");
  const empty = document.querySelector("#catalog-empty");
  const loading = document.querySelector("#loading");
  const labelMode = document.querySelector("#label-mode");

  const detailsPanel = document.querySelector(".details-panel");
  const catalogPanel = document.querySelector(".catalog-panel");
  const detailsBackdrop = document.querySelector("main > .details-backdrop");
  const detailsClose = document.querySelector(".details-close");
  const catalogClose = document.querySelector(".catalog-close");
  const catalogFab = document.querySelector("main > .catalog-fab");
  const detailsFab = document.querySelector("main > .details-fab");
  const mobileMedia = window.matchMedia("(max-width: 850px)");
  let isMobile = mobileMedia.matches;

  /* Wrap the two FABs in a centered button group (mobile only) */
  const mainEl = document.querySelector("main");
  const btnGroup = document.createElement("div");
  btnGroup.className = "mobile-button-group";
  const correctCatalogFab = document.querySelector("main > .catalog-fab");
  const correctDetailsFab = document.querySelector("main > .details-fab");
  if (correctCatalogFab && correctDetailsFab) {
    btnGroup.appendChild(correctCatalogFab);
    btnGroup.appendChild(correctDetailsFab);
    mainEl.appendChild(btnGroup);
  }

  const colors = { red: "#fb6f7a", amber: "#dda05e", white: "#e3eaf5", blue: "#72c6dc" };
  const typeLabels = {
    blue: "Main Sequence Star",
    red: "Red Dwarf",
    amber: "Brown Dwarf",
    white: "White Dwarf",
  };
  const constellationNames = {
    and: "Andromeda", ant: "Antlia", aps: "Apus", aqr: "Aquarius", aql: "Aquila", ara: "Ara", ari: "Aries", aur: "Auriga",
    boo: "Boötes", cae: "Caelum", cam: "Camelopardalis", cnc: "Cancer", cvn: "Canes Venatici", cma: "Canis Major", cmi: "Canis Minor",
    cap: "Capricornus", car: "Carina", cas: "Cassiopeia", cen: "Centaurus", cep: "Cepheus", cet: "Cetus", cha: "Chamaeleon",
    cir: "Circinus", col: "Columba", com: "Coma Berenices", cra: "Corona Australis", crb: "Corona Borealis", crv: "Corvus", crt: "Crater",
    cru: "Crux", cyg: "Cygnus", del: "Delphinus", dor: "Dorado", dra: "Draco", equ: "Equuleus", eri: "Eridanus", for: "Fornax",
    gem: "Gemini", gru: "Grus", her: "Hercules", hor: "Horologium", hya: "Hydra", hyi: "Hydrus", ind: "Indus", lac: "Lacerta",
    leo: "Leo", lmi: "Leo Minor", lep: "Lepus", lib: "Libra", lup: "Lupus", lyn: "Lynx", lyr: "Lyra", men: "Mensa",
    mic: "Microscopium", mon: "Monoceros", mus: "Musca", nor: "Norma", oct: "Octans", oph: "Ophiuchus", ori: "Orion", pav: "Pavo",
    peg: "Pegasus", per: "Perseus", phe: "Phoenix", pic: "Pictor", psc: "Pisces", psa: "Piscis Austrinus", pup: "Puppis", pyx: "Pyxis",
    ret: "Reticulum", sge: "Sagitta", sgr: "Sagittarius", sco: "Scorpius", scl: "Sculptor", sct: "Scutum", ser: "Serpens", sex: "Sextans",
    tau: "Taurus", tel: "Telescopium", tri: "Triangulum", tra: "Triangulum Australe", tuc: "Tucana", uma: "Ursa Major", umi: "Ursa Minor",
    vel: "Vela", vir: "Virgo", vol: "Volans", vul: "Vulpecula",
  };
  const camera = { yaw: 0.5, pitch: 0.24, zoom: 1, panX: 0, panY: 0 };
  let systems = [];
  let planetsBySystem = {};
  let searchNamesBySystem = new Map();
  let filtered = [];
  let projected = [];
  let selected = null;
  let hovered = null;
  let labelModeValue = "brightest";
  const anchorLabels = new Set();
  let dpr = 1;
  let dragging = null;
  let lastPointer = null;
  let activeTouches = new Map();
  let pinchStart = null;
  let searchTimer = 0;

  function typeFor(system) {
    const type = (system.spectral || "").trim().toUpperCase();
    if (/^[LTY]/.test(type)) return "amber";
    if (/^(D|WD)/.test(type)) return "white";
    if (/^M/.test(type)) return "red";
    return "blue";
  }

  function fullConstellation(value) {
    const name = (value || "").trim().replace(/\*+$/, "");
    return constellationNames[name.toLocaleLowerCase()] || name || "Unknown constellation";
  }

  function searchNamesFor(system) {
    const components = (system.components || []).flatMap(component => [component.name, component.designation]);
    const planets = (planetsBySystem[system.name] || []).flatMap(planet => [planet.name, planet.archiveName, planet.host]);
    return [system.name, ...components, ...planets].filter(Boolean);
  }

  function matchesSearch(system, query) {
    if (!query) return true;
    const terms = searchNamesBySystem.get(system.name) || [system.name, system.constellation, system.spectral];
    return [...terms, system.constellation, system.spectral].some(value =>
      String(value || "").toLocaleLowerCase().includes(query)
    );
  }

  function labelsFor(items) {
    return items.filter(({ system }) =>
      system.name === selected?.name || system.name === hovered?.name || anchorLabels.has(system.name)
    );
  }

  function chooseAnchorLabels() {
    anchorLabels.clear();
    const labeledSystems = labelModeValue === "exoplanets"
      ? systems.filter(system => (planetsBySystem[system.name] || []).length > 0)
      : [...systems].filter(system => Number.isFinite(system.magnitude)).sort((a, b) => a.magnitude - b.magnitude).slice(0, 11);
    labeledSystems.forEach(system => anchorLabels.add(system.name));
  }

  function labelText(system) {
    const detail = labelModeValue === "exoplanets"
      ? `${(planetsBySystem[system.name] || []).length} planet${(planetsBySystem[system.name] || []).length === 1 ? "" : "s"}`
      : `${Number.isFinite(system.magnitude) ? system.magnitude.toFixed(2) : "n/a"} mag`;
    return `${system.name} · ${detail}`;
  }

  function resize() {
    const rect = sceneWrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  function project(x, y, z) {
    const cosY = Math.cos(camera.yaw), sinY = Math.sin(camera.yaw);
    const cosP = Math.cos(camera.pitch), sinP = Math.sin(camera.pitch);
    const rx = x * cosY - y * sinY;
    const ry = x * sinY + y * cosY;
    const py = ry * cosP - z * sinP;
    const pz = ry * sinP + z * cosP;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const focal = Math.min(w, h) * 1.6 * camera.zoom;
    const scale = focal / (180 - pz);
    return { x: w / 2 + camera.panX + rx * scale, y: h / 2 + camera.panY - py * scale, depth: pz, scale };
  }

  function line3D(a, b, color, width = 1, dash = []) {
    const p1 = project(a[0], a[1], a[2]);
    const p2 = project(b[0], b[1], b[2]);
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function ring(axis, radius, color) {
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const t = (i / 96) * Math.PI * 2;
      let point;
      if (axis === "xy") point = [Math.cos(t) * radius, Math.sin(t) * radius, 0];
      else if (axis === "xz") point = [Math.cos(t) * radius, 0, Math.sin(t) * radius];
      else point = [0, Math.cos(t) * radius, Math.sin(t) * radius];
      const p = project(...point);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = radius === 30 ? 0.8 : 0.65;
    ctx.stroke();
  }

  function drawGrid() {
    const faint = "rgba(103, 133, 171, .115)";
    ring("xy", 10, "rgba(103, 133, 171, .105)");
    ring("xy", 20, "rgba(103, 133, 171, .10)");
    ring("xy", 30, faint);
    ring("xz", 30, "rgba(100, 152, 180, .09)");
    ring("yz", 30, "rgba(127, 125, 170, .08)");

    const axisColors = ["rgba(236, 126, 139, .46)", "rgba(107, 197, 158, .45)", "rgba(105, 166, 218, .48)"];
    line3D([-30, 0, 0], [30, 0, 0], axisColors[0], 0.85);
    line3D([0, -30, 0], [0, 30, 0], axisColors[1], 0.85);
    line3D([0, 0, -30], [0, 0, 30], axisColors[2], 0.85);
    [[30, 0, 0, "+X"], [0, 30, 0, "+Y"], [0, 0, 30, "+Z"]].forEach(([x, y, z, label]) => {
      const p = project(x, y, z);
      ctx.fillStyle = "rgba(166, 188, 214, .82)";
      ctx.font = "10px 'DM Mono', monospace";
      ctx.fillText(label, p.x + 5, p.y - 5);
    });
    const origin = project(0, 0, 0);
    ctx.beginPath(); ctx.arc(origin.x, origin.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = "#e4b46c"; ctx.shadowColor = "rgba(228, 180, 108, .9)"; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = "#dbb97e"; ctx.font = "9px 'DM Mono', monospace"; ctx.fillText("SOL", origin.x + 9, origin.y + 3);
  }

  function drawLabels(items) {
    const occupied = [];
    const fontSize = Math.min(12, 10 + Math.max(0, Math.log2(camera.zoom)) * 0.55);
    ctx.font = `${fontSize}px 'DM Sans', sans-serif`;
    const ordered = [...items].sort((a, b) => {
      if (a.system.name === selected?.name) return 1;
      if (b.system.name === selected?.name) return -1;
      if (a.system.name === hovered?.name) return 1;
      if (b.system.name === hovered?.name) return -1;
      return ctx.measureText(labelText(a.system)).width - ctx.measureText(labelText(b.system)).width;
    });
    const widthLimit = Math.min(250, Math.max(105, canvas.clientWidth * 0.42));
    const height = fontSize + 8;

    ordered.forEach(({ system, point, color }) => {
      if (point.x < -20 || point.x > canvas.clientWidth + 20 || point.y < -20 || point.y > canvas.clientHeight + 20) return;
      const text = labelText(system);
      const boxWidth = Math.min(widthLimit, ctx.measureText(text).width + 16);
      const choices = [
        [point.x + 9, point.y - height - 4], [point.x + 9, point.y + 5],
        [point.x - boxWidth - 9, point.y - height - 4], [point.x - boxWidth - 9, point.y + 5],
        [point.x - boxWidth / 2, point.y - height - 14], [point.x - boxWidth / 2, point.y + 12],
        [point.x + 14, point.y - height * 2 - 5], [point.x - boxWidth - 14, point.y + height + 1],
      ].map(([x, y]) => [
        Math.max(5, Math.min(canvas.clientWidth - boxWidth - 5, x)),
        Math.max(28, Math.min(canvas.clientHeight - height - 8, y)),
      ]);

      let chosen = null, bestScore = Infinity;
      for (const [x, y] of choices) {
        const rect = { x, y, w: boxWidth, h: height };
        let score = 0;
        for (const other of occupied) {
          const overlapX = Math.max(0, Math.min(rect.x + rect.w, other.x + other.w) - Math.max(rect.x, other.x));
          const overlapY = Math.max(0, Math.min(rect.y + rect.h, other.y + other.h) - Math.max(rect.y, other.y));
          score += overlapX * overlapY;
        }
        if (score < bestScore) { bestScore = score; chosen = rect; }
        if (score === 0) break;
      }
      if (!chosen) return;
      occupied.push(chosen);

      const anchorX = Math.max(chosen.x, Math.min(point.x, chosen.x + chosen.w));
      const anchorY = Math.max(chosen.y, Math.min(point.y, chosen.y + chosen.h));
      if (Math.hypot(anchorX - point.x, anchorY - point.y) > 10) {
        ctx.beginPath(); ctx.moveTo(point.x, point.y); ctx.lineTo(anchorX, anchorY);
        ctx.strokeStyle = "rgba(142, 165, 194, .28)"; ctx.lineWidth = 0.7; ctx.stroke();
      }
      ctx.fillStyle = "rgba(8, 15, 26, .94)";
      ctx.strokeStyle = "rgba(133, 159, 191, .32)";
      ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.roundRect(chosen.x, chosen.y, chosen.w, chosen.h, 3); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(chosen.x + 6, chosen.y + height / 2, 1.7, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.fillStyle = "#d8e3f0";
      ctx.font = `${fontSize}px 'DM Sans', sans-serif`;
      ctx.fillText(text, chosen.x + 11, chosen.y + height - 5, chosen.w - 15);
    });
  }

  function render() {
    if (!ctx || !canvas.clientWidth) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    ctx.clearRect(0, 0, width, height);
    drawGrid();
    projected = filtered.map(system => ({ system, point: project(system.x, system.y, system.z), color: colors[typeFor(system)] }));
    projected.sort((a, b) => a.point.depth - b.point.depth);

    const query = search.value.trim().toLocaleLowerCase();

    projected.forEach(({ system, point, color }) => {
      const isSelected = selected && system.name === selected.name;
      const isHovered = hovered && system.name === hovered.name;
      const isMatch = query && matchesSearch(system, query);
      const dimmed = query && !isMatch && !isSelected;
      const radius = Math.max(1.7, Math.min(4.5, 2.1 + (31 - system.distance) * 0.045));
      ctx.globalAlpha = dimmed ? 0.16 : 0.88;
      if (isMatch || isSelected || isHovered) {
        ctx.beginPath(); ctx.arc(point.x, point.y, radius + (isSelected ? 5 : 3), 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? "rgba(230, 190, 122, .8)" : "rgba(103, 200, 220, .75)";
        ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.shadowColor = color; ctx.shadowBlur = isSelected ? 13 : 5;
      ctx.fill(); ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    });
    drawLabels(labelsFor(projected));
    countLabel.textContent = `${filtered.length} SYSTEM${filtered.length === 1 ? "" : "S"} IN VIEW`;
  }

  function raText(hours) {
    const total = hours * 3600;
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${s.toFixed(1).padStart(4, "0")}s`;
  }

  function decText(degrees) {
    const sign = degrees < 0 ? "−" : "+";
    const total = Math.abs(degrees) * 3600;
    const d = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return `${sign}${String(d).padStart(2, "0")}° ${String(m).padStart(2, "0")}′ ${s.toFixed(0).padStart(2, "0")}″`;
  }

  function visibleIndex(system) {
    return systems.findIndex(item => item.name === system.name) + 1;
  }

  function starArtworkFor(system) {
    const name = system.name.toLocaleLowerCase();
    if (name.startsWith("procyon ")) return { key: "procyon", src: "images/stars/procyon-star.png" };
    if (name.startsWith("sirius ")) return { key: "sirius", src: "images/stars/sirius-star.png" };
    if (name.startsWith("vega ")) return { key: "vega", src: "images/stars/vega-star.png" };
    if (name.startsWith("altair ")) return { key: "altair", src: "images/stars/altair-star.png" };
    return null;
  }

  function starGlowFor(spectral) {
    const type = (spectral || "").trim().toUpperCase();
    if (/^(D|WD)/.test(type)) return "#e5edff";
    if (/^M/.test(type)) return "#ff7180";
    if (/^[LTY]/.test(type)) return "#df9f63";
    if (/^F/.test(type)) return "#ffe2a6";
    if (/^G/.test(type)) return "#ffd36d";
    if (/^K/.test(type)) return "#ffad72";
    return "#a9d0ff";
  }

  function renderStarArtwork(system) {
    const figure = document.querySelector("#star-art");
    const image = document.querySelector("#star-art-image");
    const caption = document.querySelector("#star-art-caption");
    const companionMark = document.querySelector("#star-art-companion");
    const artwork = starArtworkFor(system);
    figure.hidden = !artwork;
    if (!artwork) return;

    image.src = artwork.src;
    image.alt = `${system.name} star system${artwork.key === "sirius" ? ", including Sirius B" : ""}`;
    figure.style.setProperty("--star-glow", starGlowFor(system.spectral));
    const companions = (system.components || []).filter(component => !/^A/i.test(component.designation || ""));
    companionMark.hidden = artwork.key !== "procyon" || companions.length === 0;
    if (!companions.length) {
      caption.textContent = `Single star · ${typeLabels[typeFor(system)]}`;
      return;
    }
    const companion = companions[0];
    const isWhiteDwarf = /^(D|WD)/i.test((companion.spectral || "").trim());
    const companionType = isWhiteDwarf ? "white dwarf" : typeLabels[typeFor(companion)].toLocaleLowerCase();
    caption.textContent = `Binary system · ${companion.designation} companion (${companionType})`;
    if (artwork.key === "procyon") {
      companionMark.style.setProperty("--companion-color", isWhiteDwarf ? "#e8f3ff" : colors[typeFor(companion)]);
      companionMark.title = `${companion.designation} companion · ${companionType}`;
    }
  }

  const systemStories = {
    procyon: {
      title: "Binary Evolution: Procyon A and B",
      paragraphs: [
        "Procyon A is an F5 subgiant, a star that has begun to evolve beyond the main sequence. Its companion, Procyon B, is a much fainter white dwarf: the compact remnant of a star that has already exhausted its nuclear fuel.",
        "The two stars complete an orbit every 40.84 years. Measurements of that orbit give Procyon A a mass about 1.48 times the Sun’s and Procyon B about 0.59 solar masses, even though B is only a little larger than Earth.",
        "The companion was first inferred from the small changes in Procyon’s position across the sky. John Schaeberle finally resolved it at Lick Observatory in 1896, after earlier observers had struggled to separate its faint light from the bright primary.",
      ],
    },
    sirius: {
      title: "Sirius A–B: White Dwarf Binary",
      paragraphs: [
        "At about 8.6 light-years away, Sirius is the brightest star in Earth’s night sky. The visible primary, Sirius A, is paired with Sirius B, a white dwarf whose light is easily overwhelmed by its much brighter companion.",
        "Sirius B is only about 7,500 miles across, close to Earth’s diameter, but contains roughly 98% of the Sun’s mass. The pair follow a long orbit of about 50 years, slowly changing their separation and orientation in the sky.",
        "In 1844, Friedrich Bessel deduced an unseen companion from the wavering path of Sirius. Telescope maker Alvan Clark spotted it in 1862 while testing a new lens; later measurements showed that the faint point was a hot, extremely dense white dwarf.",
      ],
    },
    vega: {
      title: "Debris Disk and Axial Precession",
      paragraphs: [
        "Vega is the brightest star in Lyra and one vertex of the Summer Triangle with Altair and Deneb. Its measured brightness helped establish the reference scale astronomers use to compare how bright stars appear.",
        "Earth’s rotation axis slowly traces a circle in the sky, a motion called axial precession. Around 14,000 years ago Vega lay close to the north celestial pole; it is expected to return to that region in roughly 12,000 years.",
        "Hubble and Webb observations reveal a remarkably smooth, nearly face-on debris disk about 100 billion miles wide. Webb detects warm dust while Hubble sees reflected starlight from finer grains, giving astronomers a detailed look at leftover material around a young system.",
      ],
    },
    altair: {
      title: "Rapid Rotation and Stellar Oblateness",
      paragraphs: [
        "Altair rotates once in about 10.4 hours, far faster than the Sun. The spin pushes material outward around its equator, making the star oblate: its equatorial diameter is at least 14% greater than its polar diameter.",
        "The distortion also changes the star’s brightness across its surface. Its poles are hotter and brighter, while the expanded equator is cooler and dimmer, an effect known as gravity darkening.",
        "In 1999, linked telescopes at the Palomar Testbed Interferometer directly measured Altair’s flattened shape. Altair is also one of the three bright stars in the Summer Triangle, together with Vega and Deneb.",
      ],
    },
  };

  function renderSystemStory(system) {
    const name = system.name.toLocaleLowerCase();
    const key = Object.keys(systemStories).find(star => name.startsWith(`${star} `));
    const story = key ? systemStories[key] : null;
    const panel = document.querySelector("#system-story");
    const title = document.querySelector("#system-story-title");
    const copy = document.querySelector("#system-story-copy");
    panel.hidden = !story;
    copy.replaceChildren();
    if (!story) return;

    title.textContent = story.title;
    story.paragraphs.forEach(text => {
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      copy.append(paragraph);
    });
  }

  function openSheet(kind) {
    detailsPanel.classList.remove("is-open");
    catalogPanel.classList.remove("is-open");
    if (kind === "details") {
      detailsPanel.classList.add("is-open");
    } else {
      catalogPanel.classList.add("is-open");
    }
    detailsBackdrop.style.display = "block";
    document.body.classList.add("sheet-open");
    updateFabVisibility();
  }

  function closeSheet() {
    detailsPanel.classList.remove("is-open");
    catalogPanel.classList.remove("is-open");
    detailsBackdrop.style.display = "none";
    document.body.classList.remove("sheet-open");
    updateFabVisibility();
  }

  function updateFabVisibility() {
    if (!isMobile) return;
    const sheetOpen = detailsPanel.classList.contains("is-open") || catalogPanel.classList.contains("is-open");
    catalogFab.style.display = sheetOpen ? "none" : "block";
    detailsFab.style.display = sheetOpen ? "none" : (selected ? "block" : "none");
  }

  function select(system, userInitiated = false) {
    selected = system;
    document.querySelector("#selected-name").textContent = system.name;
    document.querySelector("#selected-subtitle").textContent = `${fullConstellation(system.constellation)} · ${typeLabels[typeFor(system)]}`;
    document.querySelector("#selected-marker").style.background = colors[typeFor(system)];
    document.querySelector("#selection-index").textContent = `${String(visibleIndex(system)).padStart(3, "0")} / ${systems.length}`;
    document.querySelector("#detail-distance").textContent = `${system.distance.toFixed(2)} ly`;
    document.querySelector("#detail-spectral").textContent = system.spectral || "Not listed";
    document.querySelector("#detail-ra").textContent = raText(system.ra);
    document.querySelector("#detail-dec").textContent = decText(system.dec);
    document.querySelector("#detail-position").textContent = `x ${system.x.toFixed(2)}  ·  y ${system.y.toFixed(2)}  ·  z ${system.z.toFixed(2)} ly`;
    renderStarArtwork(system);
    renderSystemStory(system);
    renderStellarProperties(system);
    renderComponents(system);
    renderPlanets(system);
    const coordinate = value => `${value < -0.005 ? "−" : ""}${Math.abs(value) < 0.005 ? "0.00" : Math.abs(value).toFixed(2)}`;
    document.querySelector("#scene-coordinate").textContent = `${system.name} · ${coordinate(system.x)}, ${coordinate(system.y)}, ${coordinate(system.z)} ly`;
    render();
    updateList();
    if (isMobile) {
      detailsFab.classList.add("is-visible");
      if (userInitiated) openSheet("details");
    }
  }

  function renderStellarProperties(system) {
    const section = document.querySelector(".stellar-properties");
    const grid = document.querySelector("#stellar-property-grid");
    const properties = system.stellarProperties || {};
    const estimated = new Set(properties.estimated || []);
    const facts = [
      ["Mass", properties.massSolar, "M☉", "massSolar"],
      ["Apparent Magnitude", properties.apparentMagnitude, properties.apparentMagnitudeBand || "", "apparentMagnitude"],
      ["Absolute Magnitude", properties.absoluteMagnitude, properties.absoluteMagnitudeBand || "", "absoluteMagnitude"],
      ["Temperature", properties.temperatureK, "K", "temperatureK"],
      ["Metallicity", properties.metallicityDex, "dex", "metallicityDex"],
      ["Age", properties.ageGyr, "Gyr", "ageGyr"],
    ];
    const availableFacts = facts.filter(([, value]) => Number.isFinite(value));
    grid.replaceChildren();
    section.hidden = availableFacts.length === 0;
    availableFacts.forEach(([label, value, unit, key]) => {
      const cell = document.createElement("div");
      cell.className = "stellar-property";
      const title = document.createElement("span");
      title.textContent = label;
      const reading = document.createElement("strong");
      if (Number.isFinite(value)) {
        const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 }).format(value);
        reading.textContent = `${estimated.has(key) ? "≈ " : ""}${number}${unit ? ` ${unit}` : ""}`;
        if (properties.sources?.[key]) reading.title = properties.sources[key];
      }
      cell.append(title, reading);
      grid.append(cell);
    });
  }

  function renderComponents(system) {
    const panel = document.querySelector("#component-panel");
    const componentList = document.querySelector("#component-list");
    const allComponents = system.components || [];
    const primaryDesignation = system.classificationComponent ||
      (allComponents.some(component => /^A$/i.test(component.designation || ""))
        ? allComponents.find(component => /^A$/i.test(component.designation || "")).designation
        : allComponents.find(component => /^Aa$/i.test(component.designation || ""))?.designation || allComponents[0]?.designation);
    const components = allComponents.filter(component =>
      (component.designation || "").toLocaleUpperCase() !== (primaryDesignation || "").toLocaleUpperCase()
    );
    componentList.replaceChildren();
    panel.hidden = components.length === 0;
    const systemType = components.length === 1
      ? "BINARY STAR SYSTEM"
      : components.length === 2
        ? "TERTIARY STAR SYSTEM"
        : `${ordinal(components.length + 1)} STAR SYSTEM`;
    document.querySelector("#component-system-type").textContent = systemType;
    components.forEach(component => {
      const row = document.createElement("article");
      row.className = "component-item";
      const designation = document.createElement("span");
      designation.className = "component-designation";
      designation.textContent = component.designation;
      const copy = document.createElement("div");
      copy.className = "component-copy";
      const name = document.createElement("strong");
      name.className = "component-name";
      const baseSystemName = system.name.replace(/\s*\([^)]*\)\s*$/, "");
      const componentLabel = `${baseSystemName} ${component.designation}`;
      name.textContent = component.name ? `${component.name} (${componentLabel})` : componentLabel;
      const subtitle = document.createElement("span");
      subtitle.className = "component-type";
      const spectral = (component.spectral || "").trim();
      if (!spectral) {
        subtitle.textContent = "Spectral type uncertain";
      } else {
        const uncertain = spectral.includes("?");
        const displaySpectral = uncertain ? `${spectral.replace(/\?/g, "")} (Uncertain)` : spectral;
        const category = typeLabels[typeFor({ spectral })];
        subtitle.textContent = `${category} · ${displaySpectral}`;
      }
      copy.append(name, subtitle);
      renderCompanionOrbit(copy, component.orbitalData);
      row.append(designation, copy);
      componentList.append(row);
    });
  }

  function renderCompanionOrbit(container, orbit) {
    if (!orbit) return;
    const facts = [
      ["Orbital Period", orbit.period, orbit.periodUnit === "d" ? "d" : "yr"],
      ["Semi-major Axis", orbit.semiMajorAxisAu, "AU"],
      ["Eccentricity", orbit.eccentricity, ""],
      ["Inclination", orbit.inclinationDeg, "°"],
    ].filter(([, value]) => Number.isFinite(value));
    if (!facts.length) return;

    const panel = document.createElement("div");
    panel.className = "component-orbit";
    if (orbit.reference) {
      const reference = document.createElement("span");
      reference.className = "component-orbit-reference";
      reference.textContent = `ORBIT · ${orbit.reference}`;
      panel.append(reference);
    }
    const grid = document.createElement("div");
    grid.className = "component-orbit-grid";
    facts.forEach(([label, value, unit]) => {
      const fact = document.createElement("div");
      fact.className = "component-orbit-fact";
      const title = document.createElement("span");
      title.textContent = label;
      const reading = document.createElement("strong");
      const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 }).format(value);
      reading.textContent = `${orbit.approximate ? "≈ " : ""}${number}${unit ? ` ${unit}` : ""}`;
      if (orbit.source) reading.title = orbit.source;
      fact.append(title, reading);
      grid.append(fact);
    });
    panel.append(grid);
    container.append(panel);
  }

  function ordinal(value) {
    const remainder100 = value % 100;
    const suffix = remainder100 >= 11 && remainder100 <= 13 ? "TH" : ({ 1: "ST", 2: "ND", 3: "RD" }[value % 10] || "TH");
    return `${value}${suffix}`;
  }

  function renderPlanets(system) {
    const panel = document.querySelector("#planet-panel");
    const planetList = document.querySelector("#planet-list");
    const planets = planetsBySystem[system.name] || [];
    planetList.replaceChildren();
    panel.hidden = planets.length === 0;
    function hostSpectralType(planet) {
      const hostName = (planet.host || "").trim().toLocaleLowerCase();
      const components = system.components || [];
      const namedComponent = components.find(component =>
        component.name && component.name.trim().toLocaleLowerCase() === hostName
      );
      const hostComponentMatch = (planet.host || "").match(/\s+(Aa|Ab|Ba|Bb|[A-F])$/i);
      const designatedComponent = hostComponentMatch
        ? components.find(component => (component.designation || "").toUpperCase() === hostComponentMatch[1].toUpperCase())
        : null;
      return namedComponent?.spectral || designatedComponent?.spectral || system.spectral || "";
    }

    function labelsForPlanet(planet) {
      return (planet.classificationLabels || []).flatMap(label => {
        const normalized = label.trim().toLocaleLowerCase();
        if (["likely rocky composition", "directly imaged", "multi-planet system"].includes(normalized)) return [];
        if (normalized === "low-mass-star host") {
          const spectral = hostSpectralType(planet).trim().toUpperCase();
          if (/^M/.test(spectral)) return ["Red dwarf planet"];
          if (/^[LTY]/.test(spectral)) return ["Brown dwarf planet"];
        }
        return [label];
      });
    }

    planets.forEach(planet => {
      const item = document.createElement("article");
      item.className = "planet-item";
      const name = document.createElement("strong");
      name.className = "planet-name";
      name.textContent = planet.name;
      const host = document.createElement("span");
      host.className = "planet-host";
      const credits = [planet.host ? `Orbits ${planet.host}` : "Host star not listed"];
      if (planet.discoveryYear) credits.push(`Discovered ${planet.discoveryYear}`);
      if (planet.discoveryMethod) credits.push(planet.discoveryMethod);
      host.textContent = credits.join(" · ");
      item.append(name, host);

      const facts = [
        ["Planet Mass", planet.massEarth, planet.massLimit, "M⊕"],
        ["Planet Radius", planet.radiusEarth, planet.radiusLimit, "R⊕"],
        ["Orbital Period", planet.orbitalPeriodDays, 0, "days"],
        ["Orbital Distance", planet.semiMajorAxisAu, 0, "AU"],
        ["Equilibrium Temperature", planet.equilibriumTemperatureK, 0, "K"],
      ].filter(([, value]) => Number.isFinite(value));
      const factGrid = document.createElement("div");
      factGrid.className = "planet-facts";
      facts.forEach(([label, value, limit, unit]) => {
        const fact = document.createElement("div");
        fact.className = "planet-fact";
        const factLabel = document.createElement("span");
        factLabel.textContent = label;
        const factValue = document.createElement("strong");
        const limitMark = limit === 1 ? "≤ " : limit === -1 ? "≥ " : "";
        const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 3 }).format(value);
        if (unit === "K") {
          const celsius = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value - 273.15);
          factValue.textContent = `${number} K (${celsius} °C)`;
        } else {
          factValue.textContent = `${limitMark}${number} ${unit}`;
        }
        fact.append(factLabel, factValue);
        factGrid.append(fact);
      });

      const classification = document.createElement("div");
      classification.className = "planet-fact";
      const classificationLabel = document.createElement("span");
      classificationLabel.textContent = "TYPE / CLASSIFICATION";
      const classificationValue = document.createElement("strong");
      classificationValue.textContent = planet.classification || "Not classified";
      classification.append(classificationLabel, classificationValue);
      factGrid.append(classification);

      const habitability = document.createElement("div");
      habitability.className = "planet-fact";
      const habitabilityLabel = document.createElement("span");
      habitabilityLabel.textContent = "HABITABILITY ESTIMATE";
      const habitabilityValue = document.createElement("strong");
      const giantClassification = /^(gas giant|ice giant)\b/i.test(planet.classification || "");
      habitabilityValue.textContent = giantClassification
        ? "Not habitable"
        : Number.isFinite(planet.habitabilityScore)
          ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(planet.habitabilityScore)} / 100`
          : "Not available";
      habitability.append(habitabilityLabel, habitabilityValue);
      factGrid.append(habitability);

      const labels = document.createElement("div");
      labels.className = "planet-fact";
      const labelsLabel = document.createElement("span");
      labelsLabel.textContent = "Labels";
      const labelsValue = document.createElement("strong");
      labelsValue.textContent = labelsForPlanet(planet).join(" · ") || "None listed";
      labels.append(labelsLabel, labelsValue);
      factGrid.append(labels);

      item.append(factGrid);
      planetList.append(item);
    });
  }

  function updateList() {
    const query = search.value.trim().toLocaleLowerCase();
    const limit = Number(range.value);
    filtered = systems.filter(system => system.distance <= limit && matchesSearch(system, query));
    list.replaceChildren();
    const shown = filtered;
    shown.forEach(system => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "catalog-item";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", selected && selected.name === system.name ? "true" : "false");
      const dot = document.createElement("i"); dot.className = "item-dot"; dot.style.background = colors[typeFor(system)];
      const copy = document.createElement("span"); copy.className = "item-copy";
      const name = document.createElement("span"); name.className = "item-name"; name.textContent = system.name;
      const starCount = Math.max(1, (system.components || []).length);
      const planetCount = (planetsBySystem[system.name] || []).length;
      const countLabels = [`${starCount} star${starCount === 1 ? "" : "s"}`];
      if (planetCount > 0) countLabels.push(`${planetCount} planet${planetCount === 1 ? "" : "s"}`);
      const type = document.createElement("span"); type.className = "item-type"; type.textContent = `${system.spectral || "Star"} · ${fullConstellation(system.constellation)} · ${countLabels.join(" · ")}`;
      const distance = document.createElement("span"); distance.className = "item-distance"; distance.textContent = `${system.distance.toFixed(1)} ly`;
      copy.append(name, type); button.append(dot, copy, distance);
      button.addEventListener("click", () => select(system, true));
      list.append(button);
    });
    empty.hidden = filtered.length !== 0;
    render();
  }

  function resetView() {
    camera.yaw = 0.5; camera.pitch = 0.24; camera.zoom = 1; camera.panX = 0; camera.panY = 0;
    render();
  }

  function findNearest(x, y) {
    let nearest = null, best = 18;
    projected.forEach(item => {
      const dx = item.point.x - x, dy = item.point.y - y;
      const distance = Math.hypot(dx, dy);
      if (distance < best) { best = distance; nearest = item.system; }
    });
    return nearest;
  }

  canvas.addEventListener("pointerdown", event => {
    canvas.setPointerCapture(event.pointerId);
    hovered = null;
    canvas.classList.remove("has-star-hover");
    activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Pinch-to-zoom: second finger down on touch
    if (event.pointerType === "touch" && activeTouches.size === 2) {
      const [p1, p2] = [...activeTouches.values()];
      pinchStart = {
        distance: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        zoom: camera.zoom
      };
      dragging = null;
      lastPointer = null;
      canvas.classList.remove("dragging");
      return;
    }

    dragging = event.shiftKey || event.button === 1 || event.button === 2 ? "pan" : "orbit";
    lastPointer = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false };
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", event => {
    activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Pinch-to-zoom: adjust zoom based on finger distance change
    if (pinchStart && activeTouches.size === 2) {
      const [p1, p2] = [...activeTouches.values()];
      const distance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const scale = distance / pinchStart.distance;
      camera.zoom = Math.max(0.55, Math.min(8, pinchStart.zoom * scale));
      render();
      return;
    }

    if (!dragging || !lastPointer) {
      if (event.pointerType === "mouse") {
        const rect = canvas.getBoundingClientRect();
        const nextHovered = findNearest(event.clientX - rect.left, event.clientY - rect.top);
        if (nextHovered?.name !== hovered?.name) {
          hovered = nextHovered;
          canvas.classList.toggle("has-star-hover", Boolean(hovered));
          render();
        }
      }
      return;
    }
    const dx = event.clientX - lastPointer.x, dy = event.clientY - lastPointer.y;
    if (Math.hypot(event.clientX - lastPointer.startX, event.clientY - lastPointer.startY) > 3) lastPointer.moved = true;
    if (dragging === "orbit") { camera.yaw += dx * 0.006; camera.pitch = Math.max(-1.48, Math.min(1.48, camera.pitch + dy * 0.006)); }
    else { camera.panX += dx; camera.panY += dy; }
    lastPointer.x = event.clientX; lastPointer.y = event.clientY;
    render();
  });
  function endDrag(event) {
    activeTouches.delete(event.pointerId);
    if (pinchStart && activeTouches.size < 2) pinchStart = null;
    if (lastPointer && !lastPointer.moved && event.type === "pointerup") {
      const rect = canvas.getBoundingClientRect();
      const target = findNearest(event.clientX - rect.left, event.clientY - rect.top);
      if (target) select(target, true);
    }
    dragging = null; lastPointer = null; canvas.classList.remove("dragging");
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    if (!dragging && hovered) {
      hovered = null;
      canvas.classList.remove("has-star-hover");
      render();
    }
  });
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    camera.zoom = Math.max(0.55, Math.min(8, camera.zoom * Math.exp(-event.deltaY * 0.001)));
    render();
  }, { passive: false });
  canvas.addEventListener("dblclick", resetView);
  window.addEventListener("resize", resize);
  mobileMedia.addEventListener("change", () => {
    isMobile = mobileMedia.matches;
    if (!isMobile) {
      closeSheet();
      detailsFab.style.display = "none";
      catalogFab.style.display = "none";
    } else {
      updateFabVisibility();
    }
  });
  document.querySelector("#reset-view").addEventListener("click", resetView);

  detailsClose.addEventListener("click", closeSheet);
  catalogClose.addEventListener("click", closeSheet);
  detailsBackdrop.addEventListener("click", closeSheet);
  catalogFab.addEventListener("click", () => openSheet("catalog"));
  detailsFab.addEventListener("click", () => openSheet("details"));

  range.addEventListener("input", () => { rangeValue.textContent = `${range.value} ly`; updateList(); });
  labelMode.addEventListener("change", () => {
    labelModeValue = labelMode.value;
    chooseAnchorLabels();
    render();
  });
  search.addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      updateList();
      const query = search.value.trim().toLocaleLowerCase();
      const exact = filtered.find(system => searchNamesBySystem.get(system.name)?.some(name => name.toLocaleLowerCase() === query) || system.name.toLocaleLowerCase() === query);
      if (exact) select(exact, true);
    }, 60);
  });
  window.addEventListener("keydown", event => {
    if (event.key === "/" && document.activeElement !== search && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) { event.preventDefault(); search.focus(); }
    if (event.key === "Escape" && document.activeElement === search) { search.value = ""; search.blur(); updateList(); }
  });

  Promise.all(["data/star-systems.json?v=companion-orbits-1", "data/exoplanets.json?v=classification-data-1"].map(file =>
    fetch(file).then(response => { if (!response.ok) throw new Error(`${file} request failed (${response.status})`); return response.json(); })
  ))
    .then(([data, exoplanetData]) => {
      systems = data.map(system => ({ ...system, type: typeFor(system) }));
      planetsBySystem = exoplanetData.planetsBySystem || {};
      searchNamesBySystem = new Map(systems.map(system => [system.name, searchNamesFor(system)]));
      chooseAnchorLabels();
      loading.remove();
      resize();
      updateList();
      const nearest = systems.find(system => system.name === "Proxima Centauri") || systems[0];
      select(nearest, false);
    })
    .catch(error => {
      loading.textContent = "Could not load the star catalog. Run this site through a local web server.";
      console.error(error);
    });
})();
