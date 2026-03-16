const columns = [
    { key: "d26sq", summaryTotalId: "summary-total-d26sq", detailTotalId: "total-d26sq" },
    { key: "d27cs", summaryTotalId: "summary-total-d27cs", detailTotalId: "total-d27cs" },
    { key: "d30", summaryTotalId: "summary-total-d30", detailTotalId: "total-d30" },
    { key: "d31", summaryTotalId: "summary-total-d31", detailTotalId: "total-d31" },
    { key: "d6newcpa", summaryTotalId: "summary-total-d6newcpa", detailTotalId: "total-d6newcpa" },
    { key: "d6onshore", summaryTotalId: "summary-total-d6onshore", detailTotalId: "total-d6onshore" },
    { key: "d6newcpaijp", summaryTotalId: "summary-total-d6newcpa", detailTotalId: "total-d6newcpaijp" },
    { key: "sm", summaryTotalId: "summary-total-sm", detailTotalId: "total-sm" },
    { key: "sm2", summaryTotalId: "summary-total-sm", detailTotalId: "total-sm2" },
    { key: "sm3", summaryTotalId: "summary-total-sm", detailTotalId: "total-sm3" },
    { key: "sm_alt", summaryTotalId: "summary-total-sm", detailTotalId: "total-sm-alt" },
    { key: "t1", summaryTotalId: "summary-total-t1", detailTotalId: "total-t1" },
    { key: "t2", summaryTotalId: "summary-total-t2", detailTotalId: "total-t2" },
    { key: "d6onshore2", summaryTotalId: "summary-total-d6onshore2", detailTotalId: "total-d6onshore2" }
];

const summaryColumns = [
    { key: "d26sq", fields: ["d26sq"], totalId: "summary-total-d26sq" },
    { key: "d27cs", fields: ["d27cs"], totalId: "summary-total-d27cs" },
    { key: "d30", fields: ["d30"], totalId: "summary-total-d30" },
    { key: "d31", fields: ["d31"], totalId: "summary-total-d31" },
    { key: "d6newcpa", fields: ["d6newcpa", "d6newcpaijp"], totalId: "summary-total-d6newcpa" },
    { key: "d6onshore", fields: ["d6onshore"], totalId: "summary-total-d6onshore" },
    { key: "d6onshore2", fields: ["d6onshore2"], totalId: "summary-total-d6onshore2" },
    { key: "sm", fields: ["sm", "sm2", "sm3", "sm_alt"], totalId: "summary-total-sm" },
    { key: "t1", fields: ["t1"], totalId: "summary-total-t1" },
    { key: "t2", fields: ["t2"], totalId: "summary-total-t2" }
];

const summaryColumnMap = {};
const detailToSummary = {};

summaryColumns.forEach((column) => {
    summaryColumnMap[column.key] = column;
    column.fields.forEach((field) => {
        detailToSummary[field] = column.key;
    });
});

const partners = [
    "Arena",
    "Axxon",
    "Easylead",
    "Mars 0.2",
    "Mars IJP",
    "Silk",
    "Saddar"
];

const STORAGE_KEY = "callsStatsData";
const STORAGE_TTL = 24 * 60 * 60 * 1000; // 24 hours

const partnerData = {};
const summaryCells = {};

function normaliseNumber(value) {
    if (typeof value !== "number") {
        const parsed = parseInt(value, 10);
        if (Number.isNaN(parsed)) {
            return 0;
        }
        return Math.max(parsed, 0);
    }

    return Math.max(value, 0);
}

function normaliseMetric(value) {
    if (!value || typeof value !== "object") {
        return { left: 0, right: 0 };
    }

    return {
        left: normaliseNumber(value.left),
        right: normaliseNumber(value.right)
    };
}

function loadPersistedData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return null;
        }

        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") {
            localStorage.removeItem(STORAGE_KEY);
            return null;
        }

        const { updatedAt, data } = parsed;
        if (!updatedAt || Date.now() - updatedAt > STORAGE_TTL) {
            localStorage.removeItem(STORAGE_KEY);
            return null;
        }

        return data;
    } catch (error) {
        console.warn("Failed to load saved call stats data", error);
        localStorage.removeItem(STORAGE_KEY);
        return null;
    }
}

function persistData() {
    try {
        const payload = {
            updatedAt: Date.now(),
            data: partnerData
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
        console.warn("Failed to persist call stats data", error);
    }
}

function initialisePartnerData() {
    const savedData = loadPersistedData();

    partners.forEach((partner) => {
        partnerData[partner] = {};
        columns.forEach(({ key }) => {
            const fallback = { left: 0, right: 0 };
            const savedMetric = savedData?.[partner]?.[key];
            partnerData[partner][key] = savedMetric ? normaliseMetric(savedMetric) : fallback;
        });
    });
}

function formatValue({ left, right }) {
    return `${left}/${right}`;
}

function valueToInput(value) {
    return value === 0 ? "" : String(value);
}

function computeAggregatedMetric(partner, fields) {
    return fields.reduce(
        (acc, field) => {
            const metric = partnerData[partner][field];
            acc.left += metric.left;
            acc.right += metric.right;
            return acc;
        },
        { left: 0, right: 0 }
    );
}

function createInput(partner, key, side) {
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.placeholder = "0";
    input.value = valueToInput(partnerData[partner][key][side]);
    input.dataset.partner = partner;
    input.dataset.key = key;
    input.dataset.side = side;
    input.addEventListener("input", handleCellInput);
    input.addEventListener("blur", handleCellBlur);
    return input;
}

function handleCellInput(event) {
    const input = event.target;
    const { partner, key, side } = input.dataset;

    if (!partnerData[partner] || !partnerData[partner][key]) {
        return;
    }

    const sanitised = sanitiseNumber(input.value);
    partnerData[partner][key][side] = sanitised;
    const summaryKey = detailToSummary[key];
    if (summaryKey) {
        updateSummaryCell(partner, summaryKey);
    }
    recalcTotals();
    persistData();
}

function handleCellBlur(event) {
    const input = event.target;
    const value = sanitiseNumber(input.value);
    input.value = valueToInput(value);
}

function sanitiseNumber(value) {
    if (value === "" || value === null || value === undefined) {
        return 0;
    }

    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed) || parsed < 0) {
        return 0;
    }

    return parsed;
}

function buildSummaryTable() {
    const summaryBody = document.getElementById("summaryBody");
    summaryBody.innerHTML = "";

    partners.forEach((partner) => {
        const row = document.createElement("tr");
        const partnerCell = document.createElement("td");
        partnerCell.classList.add("partner-cell");
        partnerCell.innerText = partner;
        row.appendChild(partnerCell);

        const cellRefs = {};
        summaryColumns.forEach(({ key, fields }) => {
            const cell = document.createElement("td");
            const aggregated = computeAggregatedMetric(partner, fields);
            cell.innerText = formatValue(aggregated);
            row.appendChild(cell);
            cellRefs[key] = cell;
        });

        summaryBody.appendChild(row);
        summaryCells[partner] = cellRefs;
    });
}

function buildDetailTable() {
    const detailBody = document.getElementById("dataRows");
    detailBody.innerHTML = "";

    partners.forEach((partner) => {
        const row = document.createElement("tr");
        row.dataset.partner = partner;

        const partnerCell = document.createElement("td");
        partnerCell.classList.add("partner-cell");
        partnerCell.innerText = partner;
        row.appendChild(partnerCell);

        columns.forEach(({ key }) => {
            const cell = document.createElement("td");
            cell.dataset.field = key;

            const editor = document.createElement("div");
            editor.classList.add("cell-editor");

            const leftInput = createInput(partner, key, "left");
            const slash = document.createElement("span");
            slash.innerText = "/";
            const rightInput = createInput(partner, key, "right");

            editor.appendChild(leftInput);
            editor.appendChild(slash);
            editor.appendChild(rightInput);

            cell.appendChild(editor);
            row.appendChild(cell);
        });

        detailBody.appendChild(row);
    });
}

function updateSummaryCell(partner, summaryKey) {
    const cell = summaryCells[partner]?.[summaryKey];
    if (!cell) {
        return;
    }

    const column = summaryColumnMap[summaryKey];
    if (!column) {
        return;
    }

    const aggregated = computeAggregatedMetric(partner, column.fields);
    cell.innerText = formatValue(aggregated);
}

function recalcTotals() {
    columns.forEach(({ key, detailTotalId }) => {
        let totalLeft = 0;
        let totalRight = 0;

        partners.forEach((partner) => {
            const metric = partnerData[partner][key];
            totalLeft += metric.left;
            totalRight += metric.right;
        });

        const formatted = `${totalLeft}/${totalRight}`;

        const detailCell = document.getElementById(detailTotalId);
        if (detailCell) {
            detailCell.innerText = formatted;
        }
    });

    summaryColumns.forEach(({ key, fields, totalId }) => {
        let totalLeft = 0;
        let totalRight = 0;

        partners.forEach((partner) => {
            const aggregated = computeAggregatedMetric(partner, fields);
            totalLeft += aggregated.left;
            totalRight += aggregated.right;
        });

        const formatted = `${totalLeft}/${totalRight}`;
        const summaryCell = document.getElementById(totalId);
        if (summaryCell) {
            summaryCell.innerText = formatted;
        }
    });
}

window.addEventListener("DOMContentLoaded", () => {
    initialisePartnerData();
    buildSummaryTable();
    buildDetailTable();
    recalcTotals();
});
