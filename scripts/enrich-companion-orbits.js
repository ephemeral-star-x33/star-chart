const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const systems = JSON.parse(fs.readFileSync(path.join(root, "data/star-systems.json"), "utf8"));

// Published visual/spectroscopic binary orbit solutions. Orbit values describe
// the named pair; `reference` makes that relationship explicit in the panel.
const orbitData = {
  "Alpha Centauri": {
    B: { period: 79.762, periodUnit: "yr", semiMajorAxisAu: 23.299, eccentricity: 0.51947, inclinationDeg: 79.243, reference: "Alpha Centauri A", source: "https://en.wikipedia.org/wiki/Alpha_Centauri" },
    C: { period: 511000, periodUnit: "yr", semiMajorAxisAu: 8200, eccentricity: 0.5, reference: "Alpha Centauri AB", approximate: true, source: "https://en.wikipedia.org/wiki/Alpha_Centauri" },
  },
  "Luhman 16 (WISE 1049−5319)": {
    B: { period: 26.55, periodUnit: "yr", semiMajorAxisAu: 3.52, eccentricity: 0.344, inclinationDeg: 79.92, reference: "Luhman 16 A", source: "https://en.wikipedia.org/wiki/Luhman_16" },
  },
  "Sirius (Alpha Canis Majoris)": {
    B: { period: 50.1284, periodUnit: "yr", semiMajorAxisAu: 19.8, eccentricity: 0.59142, inclinationDeg: 136.336, reference: "Sirius A", source: "https://en.wikipedia.org/wiki/Sirius" },
  },
  "EZ Aquarii (Gliese 866, Luyten 789-6)": {
    B: { period: 2.2506, periodUnit: "yr", semiMajorAxisAu: 1.18, eccentricity: 0.437, inclinationDeg: 112.4, reference: "EZ Aquarii A (Aa–Ab pair)", source: "https://en.wikipedia.org/wiki/EZ_Aquarii" },
    C: { period: 3.78652, periodUnit: "d", semiMajorAxisAu: 0.03, eccentricity: 0, inclinationDeg: 117, reference: "EZ Aquarii Aa", source: "https://en.wikipedia.org/wiki/EZ_Aquarii" },
  },
  "61 Cygni": {
    B: { period: 707.1, periodUnit: "yr", semiMajorAxisAu: 86.76, eccentricity: 0.4424, inclinationDeg: 52.99, reference: "61 Cygni A", source: "https://en.wikipedia.org/wiki/61_Cygni" },
  },
  "Procyon (Alpha Canis Minoris)": {
    B: { period: 40.84, periodUnit: "yr", semiMajorAxisAu: 15.137, eccentricity: 0.39785, inclinationDeg: 31.408, reference: "Procyon A", source: "https://en.wikipedia.org/wiki/Procyon" },
  },
  "Struve 2398 (Gliese 725, BD+59°1915)": {
    B: { period: 1166, periodUnit: "yr", semiMajorAxisAu: 63, eccentricity: 0.4396, inclinationDeg: 73.8, reference: "Struve 2398 A", source: "https://en.wikipedia.org/wiki/Struve_2398" },
  },
  "Groombridge 34 (Gliese 15)": {
    B: { period: 1065, periodUnit: "yr", semiMajorAxisAu: 93, eccentricity: 0.73, inclinationDeg: 36.7, reference: "Groombridge 34 A", source: "https://en.wikipedia.org/wiki/Groombridge_34" },
  },
  "Epsilon Indi (CPD−57°10015)": {
    Ba: { period: 11.0197, periodUnit: "yr", semiMajorAxisAu: 2.4058, eccentricity: 0.54042, inclinationDeg: 77.082, reference: "Epsilon Indi Ba–Bb pair", source: "https://en.wikipedia.org/wiki/Epsilon_Indi" },
    Bb: { period: 11.0197, periodUnit: "yr", semiMajorAxisAu: 2.4058, eccentricity: 0.54042, inclinationDeg: 77.082, reference: "Epsilon Indi Ba–Bb pair", source: "https://en.wikipedia.org/wiki/Epsilon_Indi" },
  },
  "Kruger 60 (BD+56°2783)": {
    B: { period: 45.13, periodUnit: "yr", semiMajorAxisAu: 9.82, eccentricity: 0.4131, inclinationDeg: 165.41, reference: "Kruger 60 A", source: "https://en.wikipedia.org/wiki/Kr%C3%BCger_60" },
  },
  "Wolf 424 (FL Virginis, LHS 333, Gliese 473)": {
    B: { period: 15.811, periodUnit: "yr", semiMajorAxisAu: 4.062, eccentricity: 0.301, inclinationDeg: 102.8, reference: "Wolf 424 A", source: "https://en.wikipedia.org/wiki/Wolf_424" },
  },
  "Omicron2 Eridani (40 Eridani, Gliese 166)": {
    B: { period: 8000, periodUnit: "yr", semiMajorAxisAu: 400, reference: "40 Eridani A–(BC) pair", approximate: true, source: "https://en.wikipedia.org/wiki/40_Eridani" },
    C: { period: 233.2, periodUnit: "yr", semiMajorAxisAu: 34.5, eccentricity: 0.4141, inclinationDeg: 107.98, reference: "40 Eridani B", source: "https://en.wikipedia.org/wiki/40_Eridani" },
  },
  "70 Ophiuchi (Gliese 702)": {
    B: { period: 88.126, periodUnit: "yr", semiMajorAxisAu: 23.232, eccentricity: 0.50015, inclinationDeg: 121.144, reference: "70 Ophiuchi A", source: "https://en.wikipedia.org/wiki/70_Ophiuchi" },
  },
  "36 Ophiuchi (Gliese 663)": {
    B: { period: 501, periodUnit: "yr", semiMajorAxisAu: 74.9, eccentricity: 0.8999, reference: "36 Ophiuchi A", source: "https://en.wikipedia.org/wiki/36_Ophiuchi" },
  },
  "Xi Boötis": {
    B: { period: 152.292, periodUnit: "yr", semiMajorAxisAu: 33.21, eccentricity: 0.51037, inclinationDeg: 140.611, reference: "Xi Boötis A", source: "https://en.wikipedia.org/wiki/Xi_Bo%C3%B6tis" },
  },
  "Gliese 229 (HD 42581)": {
    Ba: { period: 12.1346, periodUnit: "d", semiMajorAxisAu: 0.0429, eccentricity: 0.2317, reference: "Gliese 229 Ba–Bb pair", source: "https://doi.org/10.3847/1538-3881/adb4f2" },
    Bb: { period: 12.1346, periodUnit: "d", semiMajorAxisAu: 0.0429, eccentricity: 0.2317, reference: "Gliese 229 Ba–Bb pair", source: "https://doi.org/10.3847/1538-3881/adb4f2" },
  },
  "Gliese 570 (Lalande 27173, 33 G. Librae)": {
    B: { period: 308.86, periodUnit: "d", semiMajorAxisAu: 0.8758, eccentricity: 0.758, reference: "Gliese 570 B–C pair", source: "https://en.wikipedia.org/wiki/Gliese_570" },
    C: { period: 308.86, periodUnit: "d", semiMajorAxisAu: 0.8758, eccentricity: 0.758, reference: "Gliese 570 B–C pair", source: "https://en.wikipedia.org/wiki/Gliese_570" },
    D: { period: 2130, periodUnit: "yr", semiMajorAxisAu: 190.7, eccentricity: 0.2, reference: "Gliese 570 A–BC pair", approximate: true, source: "https://en.wikipedia.org/wiki/Gliese_570" },
  },
  "Gliese 623": {
    B: { period: 1367.4, periodUnit: "d", semiMajorAxisAu: 1.894, eccentricity: 0.629, inclinationDeg: 152.5, reference: "Gliese 623 A–B pair", source: "https://en.wikipedia.org/wiki/Gliese_623" },
  },
  "EQ Pegasi (Gliese 896, BD+19 5116)": {
    B: { period: 229.0613, periodUnit: "yr", semiMajorAxisAu: 31.635, eccentricity: 0.108047, inclinationDeg: 130.065, reference: "EQ Pegasi A", source: "https://en.wikipedia.org/wiki/EQ_Pegasi" },
  },
  "V1054 Ophiuchi (HD 152751)": {
    Ba: { period: 2.965509, periodUnit: "d", semiMajorAxisAu: 0.04432, eccentricity: 0.0209, inclinationDeg: 164.18, reference: "V1054 Ophiuchi Ba–Bb pair", source: "https://en.wikipedia.org/wiki/V1054_Ophiuchi" },
    Bb: { period: 2.965509, periodUnit: "d", semiMajorAxisAu: 0.04432, eccentricity: 0.0209, inclinationDeg: 164.18, reference: "V1054 Ophiuchi Ba–Bb pair", source: "https://en.wikipedia.org/wiki/V1054_Ophiuchi" },
  },
};

let updated = 0;
for (const system of systems) {
  const systemOrbits = orbitData[system.name];
  if (!systemOrbits) continue;
  for (const component of system.components || []) {
    const orbit = systemOrbits[component.designation];
    if (!orbit) continue;
    component.orbitalData = { ...orbit };
    updated++;
  }
}

const missingTargets = Object.entries(orbitData).filter(([name, byDesignation]) => {
  const system = systems.find(item => item.name === name);
  return !system || Object.keys(byDesignation).some(designation => !system.components?.some(component => component.designation === designation));
});
if (missingTargets.length) throw new Error(`Orbit data target not found: ${missingTargets.map(([name]) => name).join(", ")}`);

fs.writeFileSync(path.join(root, "data/star-systems.json"), `${JSON.stringify(systems, null, 2)}\n`);
console.log(`Added orbital properties to ${updated} companion entries across ${Object.keys(orbitData).length} systems.`);
