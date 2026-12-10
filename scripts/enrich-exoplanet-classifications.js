const fs = require("node:fs");
const path = require("node:path");

const [classifiedPath, nearbyPath] = process.argv.slice(2);
if (!classifiedPath || !nearbyPath) {
  console.error("Usage: node scripts/enrich-exoplanet-classifications.js <exoplanets_classified.csv> <exoplanets_within_30ly.csv>");
  process.exit(1);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (quoted) {
      if (character === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") { row.push(cell); cell = ""; }
    else if (character === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += character;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  const [headers, ...records] = rows;
  return records.filter(cells => cells.some(value => value !== "")).map(cells =>
    Object.fromEntries(headers.map((header, index) => [header, cells[index] || ""]))
  );
}

function readCsv(file) {
  return parseCsv(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

const root = path.resolve(__dirname, "..");
const dataPath = path.join(root, "data/exoplanets.json");
const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const classes = new Map(readCsv(classifiedPath).map(row => [row.planet, row]));
const habitability = new Map(readCsv(nearbyPath).map(row => [row.pl_name, row]));
let classifiedCount = 0;
let scoredCount = 0;

for (const planets of Object.values(data.planetsBySystem)) {
  for (const planet of planets) {
    const classification = classes.get(planet.archiveName);
    const estimate = habitability.get(planet.archiveName);
    planet.classification = classification?.A_class || null;
    planet.classificationLabels = (classification?.A_all_labels || "")
      .split(";").map(label => label.trim()).filter(label => label && label !== planet.classification);
    planet.classificationConfidence = classification?.A_confidence || null;
    const score = estimate?.habitability_score_100;
    planet.habitabilityScore = score !== undefined && score !== "" && Number.isFinite(Number(score))
      ? Number(score)
      : null;
    if (planet.classification) classifiedCount++;
    if (planet.habitabilityScore !== null) scoredCount++;
  }
}

data.classificationSource = "User-provided exoplanets_classified-v2.csv; thresholds and labels described in the accompanying report";
data.habitabilitySource = "User-provided exoplanets_within_30ly.csv; heuristic score out of 100, not evidence of life";
fs.writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Added classifications to ${classifiedCount} planets and habitability scores to ${scoredCount} planets.`);
