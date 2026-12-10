const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const [nearbyCatalogPath, exoplanetCsvPath] = process.argv.slice(2);
if (!nearbyCatalogPath || !exoplanetCsvPath) {
  console.error("Usage: node scripts/enrich-stellar-properties.js <AT-HYG-30ly.csv> <PSCompPars.csv>");
  process.exit(1);
}

function parseCsvRow(line) {
  const cells = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const character = line[i];
    if (quoted) {
      if (character === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") { cells.push(cell); cell = ""; }
    else cell += character;
  }
  cells.push(cell);
  return cells;
}

function csvObjects(filePath) {
  const lines = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const headers = parseCsvRow(lines.shift());
  return lines.map(line => Object.fromEntries(parseCsvRow(line).map((value, index) => [headers[index], value])));
}

function number(value) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function catalogNumber(row, field) {
  const value = number(row?.[field]);
  // AT-HYG uses zero as a missing-data marker for its physical and magnitude fields.
  return value === 0 ? null : value;
}

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[α]/g, " alpha ").replace(/[β]/g, " beta ").replace(/[γ]/g, " gamma ")
    .replace(/[δ]/g, " delta ").replace(/[ε]/g, " epsilon ").replace(/[ζ]/g, " zeta ")
    .replace(/[η]/g, " eta ").replace(/[μµ]/g, " mu ").replace(/[ξ]/g, " xi ")
    .replace(/[ο]/g, " omicron ").replace(/[π]/g, " pi ").replace(/[σ]/g, " sigma ")
    .replace(/[τ]/g, " tau ").replace(/[φ]/g, " phi ").replace(/[χ]/g, " chi ")
    .replace(/[ψ]/g, " psi ").replace(/[ω]/g, " omega ")
    .replace(/\bgl\s*(\d+(?:\.\d+)?)\b/g, " gliese $1 ")
    .replace(/\bgj\s*(\d+(?:\.\d+)?)\b/g, " gliese $1 ")
    .replace(/\b(eps|alf|bet|gam|del|zet|eta|the|iot|kap|lam|mu|nu|ksi|omi|pi|rho|sig|tau|ups|phi|chi|psi|ome)\b/g, (_, key) => ({ eps:"epsilon", alf:"alpha", bet:"beta", gam:"gamma", del:"delta", zet:"zeta", eta:"eta", the:"theta", iot:"iota", kap:"kappa", lam:"lambda", mu:"mu", nu:"nu", ksi:"xi", omi:"omicron", pi:"pi", rho:"rho", sig:"sigma", tau:"tau", ups:"upsilon", phi:"phi", chi:"chi", psi:"psi", ome:"omega" })[key])
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function aliasesFor(system) {
  const names = [system.name, system.name.replace(/\s*\([^)]*\)\s*$/, "")];
  const parentheses = system.name.match(/\(([^)]*)\)/);
  if (parentheses) names.push(...parentheses[1].split(/[,;/]+/));
  for (const component of system.components || []) {
    if (/^A(?:a|b)?\d*$/i.test(component.designation || "") && component.name) names.push(component.name);
  }
  return [...new Set(names.map(normalize).filter(Boolean))];
}

function skySeparationDegrees(system, row) {
  // The AT-HYG file stores RA in hours despite its schema describing degrees.
  const ra1 = system.ra * 15 * Math.PI / 180;
  const dec1 = system.dec * Math.PI / 180;
  const ra2 = number(row.ra) * 15 * Math.PI / 180;
  const dec2 = number(row.declination) * Math.PI / 180;
  if (![ra1, dec1, ra2, dec2].every(Number.isFinite)) return Infinity;
  const cosine = Math.sin(dec1) * Math.sin(dec2) + Math.cos(dec1) * Math.cos(dec2) * Math.cos(ra1 - ra2);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
}

const systems = JSON.parse(fs.readFileSync(path.join(root, "data/star-systems.json"), "utf8"));
const nearby = csvObjects(nearbyCatalogPath).filter(row => row.realStar?.trim().toLowerCase() !== "false");
const exoplanetLines = fs.readFileSync(exoplanetCsvPath, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
const headerIndex = exoplanetLines.findIndex(line => line.startsWith("rowid,pl_name,hostname,"));
if (headerIndex < 0) throw new Error("Could not find NASA Exoplanet Archive CSV header.");
const exoHeaders = parseCsvRow(exoplanetLines[headerIndex]);
const exoFields = ["hostname", "st_mass", "st_teff", "st_met", "st_age", "sy_vmag"];
const exoIndex = Object.fromEntries(exoFields.map(field => [field, exoHeaders.indexOf(field)]));
if (Object.values(exoIndex).some(index => index < 0)) throw new Error("Required stellar parameter column missing from PSCompPars CSV.");

const primaryAliases = new Map();
for (const system of systems) for (const alias of aliasesFor(system)) primaryAliases.set(alias, system);
const nasaBySystem = new Map();
for (const line of exoplanetLines.slice(headerIndex + 1)) {
  if (!line || line.startsWith("#")) continue;
  const cells = parseCsvRow(line);
  const hostname = cells[exoIndex.hostname] || "";
  const component = hostname.match(/\s+(Aa|Ab|Ba|Bb|[A-F])$/i)?.[1] || "";
  if (component && !/^A/i.test(component)) continue;
  const hostKey = normalize(hostname.replace(/\s+(Aa|Ab|Ba|Bb|[A-F])$/i, ""));
  const system = primaryAliases.get(hostKey);
  if (!system) continue;
  const values = Object.fromEntries(["massSolar", "temperatureK", "metallicityDex", "ageGyr", "apparentMagnitude"].map((key, index) => [key, number(cells[exoIndex[exoFields[index + 1]]])]));
  const previous = nasaBySystem.get(system.name) || {};
  for (const [key, value] of Object.entries(values)) if (previous[key] === undefined && value !== null) previous[key] = value;
  nasaBySystem.set(system.name, previous);
}

let matched = 0;
for (const system of systems) {
  const aliases = new Set(aliasesFor(system));
  const identityRows = nearby.filter(row => {
    const values = [row.displayName, row.commonName, row.systemName, ...(row.catalogIdList || "").split("|")];
    return values.some(value => aliases.has(normalize(value)));
  });
  const candidates = identityRows.length ? identityRows : nearby;
  const closest = candidates.map(row => ({ row, angle: skySeparationDegrees(system, row) })).sort((a, b) => a.angle - b.angle)[0];
  const row = closest && (identityRows.length || closest.angle <= 0.25) ? closest.row : null;
  const nasa = nasaBySystem.get(system.name) || {};
  const props = {
    massSolar: nasa.massSolar ?? catalogNumber(row, "mass"),
    apparentMagnitude: nasa.apparentMagnitude ?? catalogNumber(row, "magv"),
    apparentMagnitudeBand: "V",
    absoluteMagnitude: catalogNumber(row, "absoluteMagnitude"),
    absoluteMagnitudeBand: "V",
    temperatureK: nasa.temperatureK ?? catalogNumber(row, "temperature"),
    metallicityDex: nasa.metallicityDex ?? catalogNumber(row, "metallicity"),
    ageGyr: nasa.ageGyr ?? catalogNumber(row, "age"),
    estimated: [],
    sources: {},
  };
  const fromNasa = {
    massSolar: "NASA Exoplanet Archive PSCompPars",
    temperatureK: "NASA Exoplanet Archive PSCompPars",
    metallicityDex: "NASA Exoplanet Archive PSCompPars",
    ageGyr: "NASA Exoplanet Archive PSCompPars",
    apparentMagnitude: "NASA Exoplanet Archive PSCompPars",
  };
  for (const key of ["massSolar", "temperatureK", "metallicityDex", "ageGyr", "apparentMagnitude"]) {
    if (nasa[key] !== undefined) props.sources[key] = fromNasa[key];
    else if (row && Number.isFinite(props[key])) {
      if (key === "massSolar" && /estim|photometr/i.test(`${row.notes || ""} ${row.source || ""}`)) {
        props.sources[key] = `AT-HYG catalog: ${row.notes?.trim() || row.source}`;
        props.estimated.push(key);
      } else if (key === "temperatureK") {
        props.sources[key] = row.source?.trim() ? `AT-HYG catalog: ${row.source.trim()}` : "AT-HYG catalog";
        if (/estim|photometr|bp-rp/i.test(`${row.notes || ""} ${row.source || ""}`)) props.estimated.push(key);
      } else {
        props.sources[key] = "AT-HYG catalog";
      }
    }
  }
  if (row && Number.isFinite(props.absoluteMagnitude)) props.sources.absoluteMagnitude = "AT-HYG catalog (V band)";
  // The AT-HYG catalog uses zero as a missing-value marker for age and metallicity.
  if (!nasa.ageGyr && props.ageGyr === 0) props.ageGyr = null;
  if (!nasa.metallicityDex && props.metallicityDex === 0) props.metallicityDex = null;

  // Component-specific Wikipedia values: use the named A/primary star for these systems.
  const wikipediaPrimary = {
    "alpha centauri": {
      massSolar: 1.0788, apparentMagnitude: 0.01, absoluteMagnitude: 4.38,
      temperatureK: 5748, metallicityDex: 0.26, ageGyr: 6.22,
      source: "https://en.wikipedia.org/wiki/Alpha_Centauri",
    },
    "epsilon indi (cpd−57°10015)": {
      massSolar: 0.782, apparentMagnitude: 4.674, absoluteMagnitude: 6.885,
      temperatureK: 4649, metallicityDex: -0.17, ageGyr: 3.5,
      source: "https://en.wikipedia.org/wiki/Epsilon_Indi",
    },
    "barnard's star (bd+04°3561a)": {
      massSolar: 0.1602, apparentMagnitude: 9.54, absoluteMagnitude: 13.23,
      temperatureK: 3339, metallicityDex: -0.56, ageGyr: 10,
      source: "https://en.wikipedia.org/wiki/Barnard%27s_Star",
    },
  };
  const primaryOverride = wikipediaPrimary[system.name.toLocaleLowerCase()];
  if (primaryOverride) {
    for (const key of ["massSolar", "apparentMagnitude", "absoluteMagnitude", "temperatureK", "metallicityDex", "ageGyr"]) {
      props[key] = primaryOverride[key];
      props.sources[key] = primaryOverride.source;
    }
    props.estimated = props.estimated.filter(key => !["massSolar", "temperatureK"].includes(key));
  }
  system.stellarProperties = props;
  if (row) matched++;
}

fs.writeFileSync(path.join(root, "data/star-systems.json"), `${JSON.stringify(systems, null, 2)}\n`);
console.log(`Matched nearby catalog properties for ${matched}/${systems.length} systems; NASA stellar values for ${nasaBySystem.size} primary hosts.`);
