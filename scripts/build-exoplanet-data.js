const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sourcePath = process.argv[2];
if (!sourcePath) {
  console.error("Usage: node scripts/build-exoplanet-data.js <PSCompPars CSV path>");
  process.exit(1);
}

function parseCsvRow(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const character = line[i];
    if (quoted) {
      if (character === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      cells.push(cell);
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell);
  return cells;
}

function normalize(value) {
  return value
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[α]/g, " alpha ").replace(/[β]/g, " beta ").replace(/[γ]/g, " gamma ")
    .replace(/[δ]/g, " delta ").replace(/[ε]/g, " epsilon ").replace(/[ζ]/g, " zeta ")
    .replace(/[η]/g, " eta ").replace(/[μµ]/g, " mu ").replace(/[ξ]/g, " xi ")
    .replace(/[ο]/g, " omicron ").replace(/[π]/g, " pi ").replace(/[σ]/g, " sigma ")
    .replace(/[τ]/g, " tau ").replace(/[φ]/g, " phi ").replace(/[χ]/g, " chi ")
    .replace(/[ψ]/g, " psi ").replace(/[ω]/g, " omega ")
    .replace(/\bgl\s*(\d+(?:\.\d+)?)\b/g, "gliese $1")
    .replace(/\bgj\s*(\d+(?:\.\d+)?)\b/g, "gliese $1")
    .replace(/\beps\b/g, "epsilon")
    .replace(/\beri\b/g, "eridani").replace(/\bcet\b/g, "ceti")
    .replace(/\bvir\b/g, "virginis").replace(/\bcen\b/g, "centauri")
    .replace(/\bind\b/g, "indi").replace(/\bmic\b/g, "microscopii")
    .replace(/\bori\b/g, "orionis").replace(/\baqr\b/g, "aquarii")
    .replace(/\bcap\b/g, "capricorni").replace(/\bsco\b/g, "scorpii")
    .replace(/\bdra\b/g, "draconis").replace(/\bpsa\b/g, "piscis austrini")
    .replace(/\b's\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function aliasesFor(system) {
  const name = system.name.replace(/&$/, "");
  const aliases = [name, name.replace(/\s*\([^)]*\)\s*$/, "")];
  const parenthetical = name.match(/\(([^)]*)\)/);
  if (parenthetical) aliases.push(...parenthetical[1].split(/,\s*/));
  for (const component of system.components || []) {
    if (component.name) aliases.push(component.name);
  }
  return aliases;
}

function hostCandidates(hostname) {
  const candidates = [hostname];
  const component = hostname.match(/\s+(Aa|Ab|Ba|Bb|[A-F])$/i);
  if (component) candidates.push(hostname.slice(0, component.index).trim());
  return { candidates, component: component?.[1] || "" };
}

const systems = JSON.parse(fs.readFileSync(path.join(root, "data/star-systems.json"), "utf8"));
const aliasMap = new Map();
for (const system of systems) {
  for (const alias of aliasesFor(system)) aliasMap.set(normalize(alias), system);
}

const csv = fs.readFileSync(sourcePath, "utf8");
const lines = csv.split(/\r?\n/);
const headerIndex = lines.findIndex(line => line.startsWith("rowid,pl_name,hostname,"));
if (headerIndex < 0) throw new Error("Could not find the NASA Exoplanet Archive CSV header.");
const headers = parseCsvRow(lines[headerIndex]);
const fields = [
  "pl_name", "hostname", "pl_letter", "pl_controv_flag", "discoverymethod", "disc_year",
  "pl_orbper", "pl_orbsmax", "pl_rade", "pl_radelim", "pl_bmasse", "pl_bmasselim", "pl_eqt",
];
const indexes = Object.fromEntries(fields.map(field => [field, headers.indexOf(field)]));
for (const [field, index] of Object.entries(indexes)) {
  if (index < 0) throw new Error(`Missing expected CSV column: ${field}`);
}

function numberOrNull(value) {
  if (value === undefined || value === "" || !Number.isFinite(Number(value))) return null;
  return Number(value);
}

const planetsBySystem = {};
for (const line of lines.slice(headerIndex + 1)) {
  if (!line || line.startsWith("#")) continue;
  const cells = parseCsvRow(line);
  const row = Object.fromEntries(fields.map(field => [field, cells[indexes[field]] || ""]));
  if (!row.pl_name || row.pl_controv_flag !== "0") continue;

  const { candidates, component } = hostCandidates(row.hostname);
  let system = null;
  let matchedAlias = "";
  for (const candidate of candidates) {
    system = aliasMap.get(normalize(candidate));
    if (system) { matchedAlias = candidate; break; }
  }
  if (!system) {
    continue;
  }

  const namedComponent = (system.components || []).find(item =>
    item.name && normalize(item.name) === normalize(matchedAlias)
  );
  const host = namedComponent?.name || `${system.name.replace(/\s*\([^)]*\)\s*$/, "")}${component ? ` ${component}` : ""}`;
  const planetLetter = row.pl_letter || row.pl_name.slice(row.hostname.length).trim().replace(/^\s+/, "");
  const planet = {
    name: planetLetter ? `${host} ${planetLetter}` : row.pl_name,
    host,
    archiveName: row.pl_name,
    discoveryMethod: row.discoverymethod || null,
    discoveryYear: numberOrNull(row.disc_year),
    orbitalPeriodDays: numberOrNull(row.pl_orbper),
    semiMajorAxisAu: numberOrNull(row.pl_orbsmax),
    radiusEarth: numberOrNull(row.pl_rade),
    radiusLimit: numberOrNull(row.pl_radelim),
    massEarth: numberOrNull(row.pl_bmasse),
    massLimit: numberOrNull(row.pl_bmasselim),
    equilibriumTemperatureK: numberOrNull(row.pl_eqt),
  };
  (planetsBySystem[system.name] ||= []).push(planet);
}

for (const planets of Object.values(planetsBySystem)) planets.sort((a, b) => a.name.localeCompare(b.name));
const result = {
  source: "NASA Exoplanet Archive, PSCompPars composite-parameters CSV",
  sourceUrl: "https://exoplanetarchive.ipac.caltech.edu/",
  generatedFrom: path.basename(sourcePath),
  planetsBySystem,
};
fs.writeFileSync(path.join(root, "data/exoplanets.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(`Matched ${Object.values(planetsBySystem).reduce((sum, items) => sum + items.length, 0)} planets across ${Object.keys(planetsBySystem).length} catalog systems.`);
