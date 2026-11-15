
/*
  THE BOYBAND BLUEPRINT
  Radial stacked bar chart built with D3.js v7.

  Required CSV columns:
  band, name, hair_color

  Place boyband.csv in the same folder as index.html.
*/

// --------------------------------------------------
// 1. CONFIGURATION
// --------------------------------------------------

const HAIR_COLORS = {
  black: "#343840",
  brown: "#9b6545",
  blonde: "#e6c45e",
  "strawberry blonde": "#d88768",
  red: "#c94c4c",
  blue: "#4f81bd",
  silver: "#a7adb4",
  green: "#5c9a77",
  unknown: "#b9bdc6"
};

const EXTRA_COLORS = d3.schemeTableau10;

const chartContainer = d3.select("#chart");
const status = d3.select("#status");
const filterSelect = d3.select("#hair-filter");
const sortSelect = d3.select("#sort-select");
const resetButton = d3.select("#reset-button");

let rawData = [];
let bands = [];
let hairColors = [];
let selectedBand = null;
let activeHairColor = "all";
let sortMode = "size-desc";


// --------------------------------------------------
// 2. DATA CLEANING AND PREPARATION
// --------------------------------------------------

function normalizeHairColor(value) {
  const color = (value || "").trim().toLowerCase();

  return color === "" ? "unknown" : color;
}

function getHairColor(hairColor, index = 0) {
  return HAIR_COLORS[hairColor] ||
    EXTRA_COLORS[index % EXTRA_COLORS.length];
}

function prepareData(data) {
  // Clean important text fields.
  data.forEach(function (member) {
    member.band = (member.band || "Unknown band").trim();
    member.name = (member.name || "Unnamed member").trim();
    member.hair_color = normalizeHairColor(member.hair_color);
  });

  // Find every hair-color category in the actual dataset.
  hairColors = Array.from(
    new Set(data.map(member => member.hair_color))
  ).sort((a, b) => a.localeCompare(b));

  // Group members by band.
  const groupedBands = d3.group(data, member => member.band);

  // Count members in each hair-color category for every band.
  return Array.from(groupedBands, function ([bandName, members]) {
    const counts = {};

    hairColors.forEach(function (color) {
      counts[color] = members.filter(
        member => member.hair_color === color
      ).length;
    });

    return {
      band: bandName,
      members: members,
      counts: counts,
      total: members.length
    };
  });
}


// --------------------------------------------------
// 3. SORTING
// --------------------------------------------------

function getOrderedBands() {
  const result = [...bands];

  if (sortMode === "alphabetical") {
    result.sort((a, b) => a.band.localeCompare(b.band));
  } else if (sortMode === "size-asc") {
    result.sort(
      (a, b) =>
        d3.ascending(a.total, b.total) ||
        d3.ascending(a.band, b.band)
    );
  } else {
    result.sort(
      (a, b) =>
        d3.descending(a.total, b.total) ||
        d3.ascending(a.band, b.band)
    );
  }

  return result;
}


// --------------------------------------------------
// 4. COLOR LEGEND
// --------------------------------------------------

function drawLegend() {
  const legend = d3.select("#legend");
  legend.html("");

  hairColors.forEach(function (color, index) {
    const item = legend.append("div")
      .attr("class", "legend-item");

    item.append("span")
      .attr("class", "swatch")
      .style("background", getHairColor(color, index));

    item.append("span")
      .text(capitalize(color));
  });
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}


// --------------------------------------------------
// 5. RADIAL STACKED BAR CHART
// --------------------------------------------------

function drawChart() {
  chartContainer.html("");

  const orderedBands = getOrderedBands();

  const width = 720;
  const height = 720;
  const outerRadius = 300;
  const innerRadius = 90;

  const svg = chartContainer
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr(
      "aria-label",
      "Radial stacked bar chart showing hair colors by boyband"
    );

  const plot = svg.append("g")
    .attr(
      "transform",
      `translate(${width / 2}, ${height / 2})`
    );

  // Each band occupies one angular slice.
  const angleScale = d3.scaleBand()
    .domain(orderedBands.map(d => d.band))
    .range([0, 2 * Math.PI])
    .paddingInner(0.08);

  // The radial scale maps member counts to distance from center.
  const maxTotal = d3.max(orderedBands, d => d.total) || 1;

  const radiusScale = d3.scaleLinear()
    .domain([0, maxTotal])
    .range([innerRadius, outerRadius]);

  // Reference circles help compare total radial lengths.
  const ticks = d3.ticks(0, maxTotal, 4)
    .filter(value => value > 0);

  plot.selectAll(".reference-circle")
    .data(ticks)
    .join("circle")
    .attr("class", "reference-circle")
    .attr("r", value => radiusScale(value))
    .attr("fill", "none")
    .attr("stroke", "#e7e3da")
    .attr("stroke-dasharray", "3 4");

  // Create stacked values for each hair-color category.
  const stack = d3.stack()
    .keys(hairColors)
    .value((band, color) => band.counts[color] || 0);

  const stackedSeries = stack(orderedBands);

  // Convert each stacked value into a circular arc.
  const arcGenerator = d3.arc()
    .startAngle(d => angleScale(d.data.band))
    .endAngle(
      d => angleScale(d.data.band) + angleScale.bandwidth()
    )
    .innerRadius(d => radiusScale(d[0]))
    .outerRadius(d => radiusScale(d[1]));

  const seriesGroups = plot.selectAll(".hair-series")
    .data(stackedSeries)
    .join("g")
    .attr("class", "hair-series");

  seriesGroups.each(function (series) {
    d3.select(this)
      .selectAll("path")
      .data(
        series
          .map(d => ({
            ...d,
            hairColor: series.key,
            bandName: d.data.band
          }))
          .filter(d => d[1] > d[0])
      )
      .join("path")
      .attr("class", function (d) {
        let classes = "band-arc";

        if (selectedBand === d.bandName) {
          classes += " selected";
        }

        if (
          selectedBand &&
          selectedBand !== d.bandName
        ) {
          classes += " dimmed";
        }

        if (
          activeHairColor !== "all" &&
          activeHairColor !== d.hairColor
        ) {
          classes += " dimmed";
        }

        return classes;
      })
      .attr("fill", d =>
        getHairColor(
          d.hairColor,
          hairColors.indexOf(d.hairColor)
        )
      )
      .attr("d", arcGenerator)

      // Hover: show the count for this segment.
      .on("mousemove", function (event, d) {
        const count = d[1] - d[0];

        status
          .classed("error", false)
          .text(
            `${d.bandName} · ${d.hairColor}: ${count} member(s)`
          );
      })

      .on("mouseleave", function () {
        status.text(
          `${rawData.length} records · ${bands.length} bands`
        );
      })

      // Click: select a band and show its details.
      .on("click", function (event, d) {
        selectedBand = d.bandName;

        drawChart();
        showBandDetails(selectedBand);
      })

      // Native SVG tooltip.
      .append("title")
      .text(d =>
        `${d.bandName} — ${d.hairColor}: ${d[1] - d[0]}`
      );
  });

  // Center label.
  plot.append("text")
    .attr("class", "center-label")
    .attr("y", -5)
    .attr("font-size", 20)
    .text("BOYBAND");

  plot.append("text")
    .attr("class", "center-label")
    .attr("y", 19)
    .attr("font-size", 20)
    .text("BLUEPRINT");

  plot.append("text")
    .attr("class", "center-subtitle")
    .attr("y", 41)
    .text(`${bands.length} bands`);

  drawLegend();
}


// --------------------------------------------------
// 6. BAND DETAILS AND MEMBER LIST
// --------------------------------------------------

function showBandDetails(bandName) {
  const band = bands.find(d => d.band === bandName);

  if (!band) return;

  d3.select("#detail-title").text(band.band);

  d3.select("#detail-summary").text(
    `${band.total} dataset record(s). The breakdown shows the recorded hair colors.`
  );

  const breakdown = d3.select("#detail-breakdown");
  breakdown.html("");

  const maxCount = d3.max(Object.values(band.counts)) || 1;

  Object.entries(band.counts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => d3.descending(a[1], b[1]))
    .forEach(function ([color, count], index) {
      const row = breakdown.append("div")
        .attr("class", "breakdown-row");

      row.append("span")
        .attr("class", "swatch")
        .style("background", getHairColor(color, index));

      row.append("span")
        .text(capitalize(color));

      row.append("strong")
        .text(count);

      row.append("div")
        .attr("class", "bar-bg")
        .append("div")
        .attr("class", "bar-fill")
        .style("width", `${(count / maxCount) * 100}%`)
        .style("background", getHairColor(color, index));
    });

  const memberList = d3.select("#member-list");
  memberList.html("");

  band.members
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach(function (member) {
      memberList.append("li")
        .text(`${member.name} — ${member.hair_color}`);
    });
}


// --------------------------------------------------
// 7. FILTER INTERACTION
// --------------------------------------------------

function setupFilter() {
  filterSelect.on("change", function () {
    activeHairColor = this.value;
    drawChart();
  });
}


// --------------------------------------------------
// 8. SORT INTERACTION
// --------------------------------------------------

function setupSorting() {
  sortSelect.on("change", function () {
    sortMode = this.value;
    drawChart();
  });
}


// --------------------------------------------------
// 9. RESET BUTTON
// --------------------------------------------------

function setupReset() {
  resetButton.on("click", function () {
    selectedBand = null;
    activeHairColor = "all";
    sortMode = "size-desc";

    filterSelect.property("value", "all");
    sortSelect.property("value", "size-desc");

    d3.select("#detail-title")
      .text("Explore a band");

    d3.select("#detail-summary")
      .text(
        "Select a wedge in the chart to see its breakdown and member list."
      );

    d3.select("#detail-breakdown").html("");

    d3.select("#member-list")
      .html('<li class="muted">No band selected yet.</li>');

    drawChart();

    status.text(
      `${rawData.length} records · ${bands.length} bands`
    );
  });
}


// --------------------------------------------------
// 10. LOAD THE CSV FILE
// --------------------------------------------------

function loadData() {
  d3.csv("data/boys.csv")
    .then(function (data) {
      if (data.length === 0) {
        throw new Error("The CSV file contains no data rows.");
      }

      const requiredColumns = [
        "band",
        "name",
        "hair_color"
      ];

      const missingColumns = requiredColumns.filter(
        column => !data.columns.includes(column)
      );

      if (missingColumns.length > 0) {
        throw new Error(
          "Missing CSV columns: " + missingColumns.join(", ")
        );
      }

      rawData = data;
      bands = prepareData(rawData);

      // Populate the hair-color filter from the actual data.
      hairColors.forEach(function (color) {
        filterSelect.append("option")
          .attr("value", color)
          .text(capitalize(color));
      });

      d3.select("#dataset-summary")
        .text(`${rawData.length} records · ${bands.length} bands`);

      status.text(
        `${rawData.length} records · ${bands.length} bands`
      );

      drawChart();
      setupFilter();
      setupSorting();
      setupReset();
    })
    .catch(function (error) {
      console.error("CSV loading error:", error);

      status
        .classed("error", true)
        .text(
          `Could not load boyband.csv. ${error.message} ` +
          "Check the filename and open index.html with Live Server."
        );
    });
}


// --------------------------------------------------
// 11. START THE VISUALIZATION
// --------------------------------------------------

loadData();
