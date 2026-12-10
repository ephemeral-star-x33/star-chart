# The Sol Neighborhood

An interactive 3D map of 260 star systems within 30 light-years of the Solar System. The Sun sits at the origin; orbit the view to explore the stellar neighborhood from different angles.

![The Sol Neighborhood star chart](sol-neighborhood-star-chart.png)

## Open the web app

From the repository directory, start a local web server:

```bash
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000).


## Catalog and coordinates

`data/star-systems.json` contains the 260 plotted systems. The data was extracted from the included nearest-star and 20–25 / 25–30 light-year catalog PDFs. Each entry includes its catalog distance, J2000 right ascension and declination, spectral type, and constellation. Where the source lists components of a multiple-star system, those component names and spectral types are available in the selected system's details panel. The selected system also shows available stellar mass, apparent and absolute V-band magnitudes, effective temperature, metallicity, and age. Values marked with `≈` are catalog estimates; hover a value to see its source. Unavailable measurements are shown as “Not listed” rather than inferred.

For multiple-star systems, the A component is used for spectral classification and apparent magnitude when the catalog identifies one. The plotted position and distance remain the system values listed in the catalog.

`data/exoplanets.json` contains confirmed planets from the NASA Exoplanet Archive composite-parameters CSV, matched to the star systems in this map. The selected-system details show each planet's host star, discovery and orbital measurements, size class and applicable labels, plus a supplied habitability model score when available. The score is a heuristic estimate, not evidence of life. To rebuild the base file from a downloaded archive CSV, run `node scripts/build-exoplanet-data.js <path-to-PSCompPars.csv>`. Then add the supplied classification and nearby habitability data with `node scripts/enrich-exoplanet-classifications.js <exoplanets_classified.csv> <exoplanets_within_30ly.csv>`.

Stellar values are drawn from the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) for matched primary hosts and the [AT-HYG nearby-star catalog](https://github.com/ljramones/stellarCatalog) for broader coverage. A few system-primary values are taken from the linked Wikipedia star articles recorded in the JSON source metadata. AT-HYG is licensed under Apache 2.0 and combines AT-HYG/HYG with Gaia data; its photometrically estimated mass or temperature values are marked approximate. Age and metallicity zeroes in that catalog are treated as missing. To regenerate the stellar fields, download `AT-HYG-30ly.trips.csv` from the catalog's `at-hyg` directory and run:

```bash
node scripts/enrich-stellar-properties.js <AT-HYG-30ly.csv> <PSCompPars.csv>
```

Some known multiple systems also include published companion-orbit values (period, semi-major axis, eccentricity, and inclination) with the source URL recorded for each companion. To restore those fields after rebuilding the star catalog, run `node scripts/enrich-companion-orbits.js`.

The app converts the catalog coordinates to Cartesian light-year coordinates using **x = d cos(δ) cos(α)**, **y = d cos(δ) sin(α)**, and **z = d sin(δ)**, where *d* is distance, *α* is right ascension, and *δ* is declination. Systems with multiple stars are represented by the single position listed for that system in the catalog; individual stellar orbits are not plotted.

To regenerate the JSON from the PDFs, install `pdfplumber` and run `python scripts/build-star-data.py`.

## Files

- `index.html`, `app.css`, and `app.js` — the interactive 3D map.
- `data/star-systems.json` — the plotted star-system data.
- `data/` — source catalog PDFs.
- `sol-neighborhood-star-chart.png` — the original static chart.
