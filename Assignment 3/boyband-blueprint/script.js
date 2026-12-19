/*
  THE BOYBAND BLUEPRINT
  Radial visualization built with D3.js v7.

  - The circle is divided into one arc per band (d3.pie + d3.arc).
    Arc length = number of members in the band.
  - Every member is a line growing outward from his band's arc
    (positions calculated with Math.sin / Math.cos).
      line length  -> height
      circle size  -> hair length
      circle color -> hair color
      diamond      -> frosted tips (and their color)
*/

// --------------------------------------------------
// 1. CONFIGURATION
// --------------------------------------------------

const SIZE = 810;               // SVG viewBox width and height
const RING_INNER = 190;           // inner radius of the band ring
const RING_OUTER = 212;           // outer radius of the band ring
const LABEL_RADIUS = RING_INNER - 6;
const LINE_START = RING_OUTER + 6;
const UNKNOWN_HEIGHT_LENGTH = 14; // short dashed stub when height is missing

const HAIR_COLORS = {
  black: "#2f2f33",
  brown: "#8b5a3c",
  blonde: "#e9c85b",
  "strawberry blonde": "#e0936b",
  red: "#c0392b",
  blue: "#3f7fc1",
  silver: "#c3c8ce",
  green: "#3f9a5f",
  unknown: "#ffffff"
};

const HAIR_LENGTH_RADIUS = {
  short: 2.5,
  medium: 4,
  long: 6,
  unknown: 2.5
};

// "yes" in the data means classic light frosted tips.
const FROSTED_COLORS = {
  yes: "#f3dc6b",
  green: "#3f9a5f",
  red: "#c0392b"
};

// The dataset stores height in inches (values 60-79).
// It is converted to centimetres when the data is loaded.
const CM_PER_INCH = 2.54;

// Height (cm) -> line length (px). Heights in the data range 152-201 cm.
const heightScale = d3.scaleLinear()
  .domain([150, 205])
  .range([30, 150])
  .clamp(true);

const diamond = d3.symbol().type(d3.symbolDiamond).size(36);

// --------------------------------------------------
// 2. STATE AND DOM REFERENCES
// --------------------------------------------------

const state = {
  members: [],
  bands: [],
  selectedBand: null,
  activeHairColor: "all",
  sortMode: "alphabetical"
};

const chartContainer = d3.select("#chart");
const chartArea = document.querySelector(".chart-area");
const tooltip = d3.select("#tooltip");
const status = d3.select("#status");


// --------------------------------------------------
// 3. HELPERS
// --------------------------------------------------

function clean(value) {
  return (value || "").trim().toLowerCase();
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// 177.8 -> "178 cm"
function formatHeight(cm) {
  if (cm == null) return "height unknown";
  return `${Math.round(cm)} cm`;
}

// Point on a circle. Angle 0 is 12 o'clock, clockwise (same as d3.arc).
function polar(radius, angle) {
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

function lineLength(member) {
  return member.height == null
    ? UNKNOWN_HEIGHT_LENGTH
    : heightScale(member.height);
}

function hairFill(member) {
  return HAIR_COLORS[member.hairColor] || "#999";
}

function describeMember(member) {
  const hair = member.hairColor === "unknown"
    ? "unknown hair color"
    : `${member.hairColor} hair`;

  const length = member.hairLength === "unknown"
    ? ""
    : `${member.hairLength}, `;

  const frosted = member.frosted
    ? ` · frosted tips${member.frosted !== "yes" ? ` (${member.frosted})` : ""}`
    : "";

  return `${formatHeight(member.height)} · ${length}${hair}${frosted}`;
}


// --------------------------------------------------
// 4. DATA PREPARATION
// --------------------------------------------------

function prepareMember(row) {
  const height = parseFloat(row.height);
  const frosted = clean(row.hair_frosted);

  return {
    band: (row.band || "Unknown band").trim(),
    name: (row.name || "Unnamed member").trim(),
    dob: (row.dob || "").trim() || "unknown",
    hairColor: clean(row.hair_color) || "unknown",
    hairLength: clean(row.hair_length) || "unknown",
    frosted: frosted === "" || frosted === "no" ? null : frosted,
    // inches -> cm (e.g. 70 in * 2.54 = 177.8 cm)
    height: Number.isFinite(height) ? height * CM_PER_INCH : null
  };
}

function groupBands(members) {
  return Array.from(
    d3.group(members, d => d.band),
    ([band, bandMembers]) => {
      const known = bandMembers.filter(m => m.height != null);

      return {
        band: band,
        members: bandMembers,
        total: bandMembers.length,
        avgHeight: known.length ? d3.mean(known, m => m.height) : null,
        knownHeights: known.length
      };
    }
  );
}

function getOrderedBands() {
  const bands = [...state.bands];

  if (state.sortMode === "size-desc") {
    bands.sort((a, b) =>
      d3.descending(a.total, b.total) || d3.ascending(a.band, b.band));
  } else if (state.sortMode === "height-desc") {
    // Bands without any known height go last.
    bands.sort((a, b) =>
      d3.descending(a.avgHeight ?? -1, b.avgHeight ?? -1) ||
      d3.ascending(a.band, b.band));
  } else {
    bands.sort((a, b) => a.band.localeCompare(b.band));
  }

  return bands;
}

function getHairColorsInData() {
  // Most common first, "unknown" always last.
  return Array.from(
    d3.rollup(state.members, v => v.length, d => d.hairColor)
  )
    .sort((a, b) =>
      (a[0] === "unknown") - (b[0] === "unknown") ||
      d3.descending(a[1], b[1]))
    .map(d => d[0]);
}


// --------------------------------------------------
// 5. LEGENDS / READING GUIDE
// --------------------------------------------------

function drawLegends() {
  drawBandLegend();
  drawHeightLegend();
  drawLengthLegend();
  drawColorLegend();
  drawFrostedLegend();
}

function drawBandLegend() {
  const svg = d3.select("#legend-band").append("svg")
    .attr("viewBox", "0 0 190 80")
    .attr("width", "100%")
    .style("max-width", "190px");

  const g = svg.append("g").attr("transform", "translate(60, 140)");
  const start = -0.32;
  const end = 0.32;

  g.append("path")
    .attr("class", "band-arc")
    .style("cursor", "default")
    .attr("d", d3.arc()({
      innerRadius: 100, outerRadius: 112, startAngle: start, endAngle: end
    }));

  d3.range(4).forEach(i => {
    const angle = start + (i + 0.5) * (end - start) / 4;
    const [x1, y1] = polar(115, angle);
    const [x2, y2] = polar(134, angle);
    g.append("line")
      .attr("x1", x1).attr("y1", y1).attr("x2", x2).attr("y2", y2)
      .attr("stroke", "#8a8a85");
  });

  svg.append("text").attr("x", 132).attr("y", 26).text("1 line =");
  svg.append("text").attr("x", 132).attr("y", 40).text("1 member");
  svg.append("text").attr("x", 0).attr("y", 72)
    .text("Arc length = number of members");
}

function drawHeightLegend() {
  const rows = [
    { label: "150 cm", height: 150 },
    { label: "175 cm", height: 175 },
    { label: "200 cm", height: 200 },
    { label: "unknown", height: null }
  ];

  const svg = d3.select("#legend-height").append("svg")
    .attr("viewBox", "0 0 210 82")
    .attr("width", "100%")
    .style("max-width", "210px");

  rows.forEach((row, i) => {
    const y = 10 + i * 20;
    const length = row.height == null
      ? UNKNOWN_HEIGHT_LENGTH
      : heightScale(row.height);

    svg.append("line")
      .attr("x1", 0).attr("x2", length)
      .attr("y1", y).attr("y2", y)
      .attr("stroke", "#8a8a85")
      .attr("stroke-dasharray", row.height == null ? "2 2" : null);

    svg.append("text")
      .attr("x", length + 6).attr("y", y + 4)
      .text(row.label);
  });
}

function drawLengthLegend() {
  const svg = d3.select("#legend-length").append("svg")
    .attr("width", 120).attr("height", 70);

  ["short", "medium", "long"].forEach((length, i) => {
    const y = 10 + i * 22;

    svg.append("circle")
      .attr("cx", 10).attr("cy", y)
      .attr("r", HAIR_LENGTH_RADIUS[length])
      .attr("fill", "#ffffff").attr("stroke", "#333");

    svg.append("text")
      .attr("x", 26).attr("y", y + 4)
      .text(length);
  });
}

function drawColorLegend() {
  const colors = getHairColorsInData();
  const counts = d3.rollup(state.members, v => v.length, d => d.hairColor);

  const svg = d3.select("#legend-color").append("svg")
    .attr("width", 170).attr("height", colors.length * 14 + 4);

  colors.forEach((color, i) => {
    const y = 8 + i * 14;

    svg.append("circle")
      .attr("cx", 6).attr("cy", y).attr("r", 4.5)
      .attr("fill", HAIR_COLORS[color] || "#999")
      .attr("stroke", "#333").attr("stroke-width", 0.8);

    svg.append("text")
      .attr("x", 18).attr("y", y + 4)
      .text(`${color} (${counts.get(color)})`);
  });
}

function drawFrostedLegend() {
  const rows = [
    { label: "yes, light tips", color: FROSTED_COLORS.yes },
    { label: "green tips", color: FROSTED_COLORS.green },
    { label: "red tips", color: FROSTED_COLORS.red },
    { label: "no diamond = no frosting", color: null }
  ];

  const svg = d3.select("#legend-frosted").append("svg")
    .attr("width", 180).attr("height", 84);

  rows.forEach((row, i) => {
    const y = 10 + i * 20;

    if (row.color) {
      svg.append("path")
        .attr("d", diamond())
        .attr("transform", `translate(8, ${y})`)
        .attr("fill", row.color)
        .attr("stroke", "#333").attr("stroke-width", 0.8);
    }

    svg.append("text")
      .attr("x", row.color ? 22 : 0).attr("y", y + 4)
      .text(row.label);
  });
}


// --------------------------------------------------
// 6. THE RADIAL CHART
// --------------------------------------------------

function drawChart() {
  chartContainer.html("");

  const orderedBands = getOrderedBands();

  const svg = chartContainer.append("svg")
    .attr("viewBox", `0 0 ${SIZE} ${SIZE}`)
    .attr("role", "img")
    .attr("aria-label",
      "Radial chart: one arc per boyband, one line per member. " +
      "Line length shows height, dot size hair length, dot color hair color.")
    .on("click", event => {
      // Clicking empty space clears the selection.
      if (event.target.tagName === "svg") selectBand(null);
    });

  const plot = svg.append("g")
    .attr("transform", `translate(${SIZE / 2}, ${SIZE / 2})`);

  // d3.pie divides the circle: each band gets an angle proportional
  // to its number of members.
  const pie = d3.pie()
    .value(d => d.total)
    .sort(null)
    .padAngle(0.008);

  const arcs = pie(orderedBands);

  drawBandArcs(plot, arcs);
  drawBandLabels(plot, arcs);
  drawMembers(plot, arcs);
  drawCenter(plot);

  applyHighlight();
}

function drawBandArcs(plot, arcs) {
  const arcGenerator = d3.arc()
    .innerRadius(RING_INNER)
    .outerRadius(RING_OUTER)
    .cornerRadius(2);

  plot.append("g")
    .attr("class", "band-arcs")
    .selectAll("path")
    .data(arcs)
    .join("path")
    .attr("class", "band-arc")
    .attr("d", arcGenerator)
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", d => `${d.data.band}, ${d.data.total} members`)
    .on("click", (event, d) => toggleBand(d.data.band))
    .on("keydown", (event, d) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleBand(d.data.band);
      }
    })
    .on("mousemove", (event, d) => showTooltip(event,
      `<strong>${d.data.band}</strong>${d.data.total} members · click to explore`))
    .on("mouseleave", hideTooltip);
}

function drawBandLabels(plot, arcs) {
  plot.append("g")
    .attr("class", "band-labels")
    .selectAll("text")
    .data(arcs)
    .join("text")
    .attr("class", "band-label")
    .attr("dy", "0.35em")
    .attr("transform", d => {
      const angle = (d.startAngle + d.endAngle) / 2;
      const degrees = angle * 180 / Math.PI - 90;
      // Flip labels on the left half so they are never upside down.
      const flip = angle > Math.PI ? " rotate(180)" : "";
      return `rotate(${degrees}) translate(${LABEL_RADIUS}, 0)${flip}`;
    })
    .attr("text-anchor", d =>
      (d.startAngle + d.endAngle) / 2 > Math.PI ? "start" : "end")
    .text(d => d.data.band)
    .on("click", (event, d) => toggleBand(d.data.band));
}

function drawMembers(plot, arcs) {
  // Give every member an angle inside his band's arc.
  const placed = arcs.flatMap(arc => {
    const start = arc.startAngle + arc.padAngle / 2;
    const end = arc.endAngle - arc.padAngle / 2;
    const step = (end - start) / arc.data.members.length;

    return arc.data.members.map((member, i) => ({
      ...member,
      angle: start + (i + 0.5) * step
    }));
  });

  const groups = plot.append("g")
    .attr("class", "members")
    .selectAll("g")
    .data(placed)
    .join("g")
    .attr("class", "member")
    .on("click", (event, d) => toggleBand(d.band))
    .on("mousemove", (event, d) => showTooltip(event,
      `<strong>${d.name}</strong>${d.band}<br>${describeMember(d)}`))
    .on("mouseleave", hideTooltip);

  // Line: length = height.
  groups.append("line")
    .attr("class", d => d.height == null ? "unknown-height" : null)
    .attr("x1", d => polar(LINE_START, d.angle)[0])
    .attr("y1", d => polar(LINE_START, d.angle)[1])
    .attr("x2", d => polar(LINE_START + lineLength(d), d.angle)[0])
    .attr("y2", d => polar(LINE_START + lineLength(d), d.angle)[1]);

  // Circle: size = hair length, color = hair color.
  groups.append("circle")
    .attr("r", d => HAIR_LENGTH_RADIUS[d.hairLength])
    .attr("fill", hairFill)
    .attr("transform", d => {
      const r = LINE_START + lineLength(d) + HAIR_LENGTH_RADIUS[d.hairLength];
      return `translate(${polar(r, d.angle)})`;
    });

  // Diamond: only drawn for members with frosted tips.
  groups.filter(d => d.frosted)
    .append("path")
    .attr("class", "frosted")
    .attr("d", diamond())
    .attr("fill", d => FROSTED_COLORS[d.frosted] || FROSTED_COLORS.yes)
    .attr("transform", d => {
      const r = LINE_START + lineLength(d) +
        2 * HAIR_LENGTH_RADIUS[d.hairLength] + 7;
      const degrees = d.angle * 180 / Math.PI;
      return `translate(${polar(r, d.angle)}) rotate(${degrees})`;
    });
}

function drawCenter(plot) {
  plot.append("text")
    .attr("class", "center-title")
    .attr("y", -6)
    .text(`${state.bands.length} boybands`);

  plot.append("text")
    .attr("class", "center-subtitle")
    .attr("y", 14)
    .text(`${state.members.length} members`);
}


// --------------------------------------------------
// 7. HIGHLIGHTING (selection + hair-color filter)
// --------------------------------------------------

function applyHighlight() {
  const selected = state.selectedBand;
  const color = state.activeHairColor;

  chartContainer.selectAll(".band-arc")
    .classed("selected", d => d.data.band === selected)
    .attr("aria-pressed", d => d.data.band === selected);

  chartContainer.selectAll(".band-label")
    .classed("selected", d => d.data.band === selected)
    .classed("dimmed", d => selected && d.data.band !== selected);

  chartContainer.selectAll(".member")
    .classed("selected", d => d.band === selected)
    .classed("dimmed", d =>
      (selected && d.band !== selected) ||
      (color !== "all" && d.hairColor !== color));

  updateStatus();
}

function updateStatus() {
  const color = state.activeHairColor;

  if (color === "all") {
    status.text(
      `${state.members.length} members · ${state.bands.length} bands`);
    return;
  }

  const matches = state.members.filter(m => m.hairColor === color);
  const bandCount = new Set(matches.map(m => m.band)).size;

  status.text(
    `${capitalize(color)} hair: ${matches.length} members in ${bandCount} bands`);
}


// --------------------------------------------------
// 8. SELECTION AND DETAILS PANEL
// --------------------------------------------------

function toggleBand(bandName) {
  selectBand(state.selectedBand === bandName ? null : bandName);
}

function selectBand(bandName) {
  state.selectedBand = bandName;
  applyHighlight();
  showDetails();
}

function showDetails() {
  const band = state.bands.find(b => b.band === state.selectedBand);

  d3.select("#details-empty").attr("hidden", band ? true : null);
  d3.select("#details-content").attr("hidden", band ? null : true);

  if (!band) return;

  d3.select("#details-title").text(band.band);

  const topColor = d3.greatest(
    d3.rollup(band.members, v => v.length, m => m.hairColor),
    d => d[1]
  )[0];

  const heightText = band.avgHeight == null
    ? "no heights recorded"
    : `average height ${formatHeight(band.avgHeight)} ` +
      `(${band.knownHeights} of ${band.total} known)`;

  d3.select("#details-summary").text(
    `${band.total} members · ${heightText} · mostly ${topColor} hair`);

  const items = d3.select("#member-list")
    .selectAll("li")
    .data(band.members, d => d.name)
    .join("li");

  items.html("");

  // Small glyph that repeats the encoding from the chart.
  const glyph = items.append("svg")
    .attr("width", 34).attr("height", 34)
    .attr("aria-hidden", true);

  glyph.append("circle")
    .attr("cx", 17).attr("cy", 17)
    .attr("r", d => HAIR_LENGTH_RADIUS[d.hairLength] * 2.2)
    .attr("fill", hairFill)
    .attr("stroke", "#333");

  glyph.filter(d => d.frosted)
    .append("path")
    .attr("d", diamond())
    .attr("transform", "translate(28, 6)")
    .attr("fill", d => FROSTED_COLORS[d.frosted] || FROSTED_COLORS.yes)
    .attr("stroke", "#333").attr("stroke-width", 0.8);

  const text = items.append("div");
  text.append("strong").text(d => d.name);
  text.append("span").text(d => `Born ${d.dob}`);
  text.append("span").text(describeMember);
}


// --------------------------------------------------
// 9. TOOLTIP
// --------------------------------------------------

function showTooltip(event, html) {
  const [x, y] = d3.pointer(event, chartArea);

  tooltip
    .attr("hidden", null)
    .html(html)
    .style("left", `${Math.min(x + 14, chartArea.clientWidth - 230)}px`)
    .style("top", `${y + 14}px`);
}

function hideTooltip() {
  tooltip.attr("hidden", true);
}


// --------------------------------------------------
// 10. CONTROLS
// --------------------------------------------------

function setupControls() {
  const filter = d3.select("#hair-filter");

  getHairColorsInData().forEach(color => {
    filter.append("option")
      .attr("value", color)
      .text(capitalize(color));
  });

  filter.on("change", function () {
    state.activeHairColor = this.value;
    applyHighlight();
  });

  d3.select("#sort-select").on("change", function () {
    state.sortMode = this.value;
    drawChart();
  });

  d3.select("#close-details").on("click", () => selectBand(null));

  d3.select(window).on("keydown", event => {
    if (event.key === "Escape") selectBand(null);
  });
}


// --------------------------------------------------
// 11. LOAD DATA AND START
// --------------------------------------------------

function loadData() {
  d3.csv("data/boys.csv")
    .then(rows => {
      const required = ["band", "name", "height", "hair_color",
        "hair_length", "hair_frosted"];
      const missing = required.filter(c => !rows.columns.includes(c));

      if (missing.length > 0) {
        throw new Error(`Missing CSV columns: ${missing.join(", ")}`);
      }

      state.members = rows.map(prepareMember);
      state.bands = groupBands(state.members);

      drawLegends();
      setupControls();
      drawChart();
    })
    .catch(error => {
      console.error("CSV loading error:", error);
      status.classed("error", true).text(
        `Could not load data/boys.csv. ${error.message} ` +
        "Open Index.html through a local server (e.g. Live Server).");
    });
}

loadData();
