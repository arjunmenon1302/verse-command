'use strict';

const workspaceGroups = ['plans', 'fleet', 'jobs', 'recipes', 'standings'];
const workspaceVersion = 2;

function workspaceText(value, limit = 160) {
    return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function workspaceRef(value) {
    return typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : workspaceText(value);
}

function workspaceEstimate(value, maximum = 1e12) {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return null;
    if (!['number', 'string'].includes(typeof value)) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 && number <= maximum ? number : null;
}

function normalizeStops(rows) {
    const ids = new Set();
    return rows.slice(0, 100).flatMap((row, index) => {
        const name = workspaceText(row?.name);
        if (!name) return [];
        const requestedId = workspaceRef(row.id);
        let id = requestedId || 'stop-' + index;
        while (ids.has(id)) id += '-copy';
        ids.add(id);
        return [{
            id, name, terminalId:workspaceRef(row.terminalId),
            minutes:workspaceEstimate(row.minutes, 1440), fuel:workspaceEstimate(row.fuel, 1000),
            refuel:row.refuel === true
        }];
    });
}

function planStops(plan) {
    if (Array.isArray(plan.stops)) return normalizeStops(plan.stops);
    const lines = String(plan.waypoints || '').split(/\r?\n/);
    return normalizeStops(lines.map(line => {
        const [name, minutes, fuel] = line.split('|');
        return {name, minutes, fuel};
    }));
}

function summarizeFlight(stops, availableMinutes) {
    let minutes = 0;
    let unknownMinutes = 0;
    let fuel = 0;
    let unknownFuel = 0;
    let segmentUnknown = 0;
    const segments = [];
    stops.forEach((stop, index) => {
        if (stop.minutes == null) unknownMinutes++;
        else minutes += stop.minutes;
        if (stop.fuel == null) {
            unknownFuel++;
            segmentUnknown++;
        } else fuel += stop.fuel;
        if (stop.refuel || index === stops.length - 1) {
            segments.push({end:stop.name, fuel, unknown:segmentUnknown, refuel:stop.refuel, over:fuel > 100});
            fuel = 0;
            segmentUnknown = 0;
        }
    });
    return {minutes, unknownMinutes, unknownFuel, segments, overTime:availableMinutes != null && minutes > availableMinutes};
}

function normalizeTradeSnapshot(value) {
    if (!value || !workspaceText(value.origin) || !workspaceText(value.destination)) return null;
    const fields = ['origin', 'destination', 'commodity', 'originBuild', 'destinationBuild', 'source', 'state', 'shipFit'];
    const ids = ['originId', 'destinationId', 'commodityId'];
    const numbers = ['quantity', 'investment', 'fees', 'reportedAt', 'originReportedAt', 'destinationReportedAt', 'tripMinutes', 'containerScu'];
    return {
        ...Object.fromEntries(fields.map(key => [key, workspaceText(value[key])])),
        ...Object.fromEntries(ids.map(key => [key, workspaceRef(value[key])])),
        ...Object.fromEntries(numbers.map(key => [key, workspaceEstimate(value[key])])),
        profit:typeof value.profit === 'number' && Number.isFinite(value.profit) ? value.profit : null
    };
}

function normalizeMaterials(rows) {
    return rows.slice(0, 250).flatMap(row => {
        const name = workspaceText(row?.name);
        const amount = workspaceEstimate(row?.amount, 1e9);
        if (!name || amount == null) return [];
        return [{
            id:workspaceRef(row.id), name, amount, unit:row.unit === 'SCU' ? 'SCU' : 'units',
            quality:workspaceEstimate(row.quality, 1000)
        }];
    });
}

function parseMaterialLines(text, strict = true) {
    const rows = [];
    const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    for (const line of lines) {
        const [label, value, unit, quality, ...extra] = line.split('|').map(part => part.trim());
        const scu = / \(SCU\)$/i.test(label);
        const amount = workspaceEstimate(value, 1e9);
        const minQuality = workspaceEstimate(quality, 1000);
        if (!label || amount == null || extra.length || (unit && !['scu', 'units'].includes(unit.toLowerCase())) ||
            (quality && minQuality == null) || rows.length >= 250) {
            if (strict) throw Error('Use Material | amount | units or SCU | quality, one per line. Unit and quality are optional.');
            continue;
        }
        rows.push({
            id:'', name:workspaceText(scu ? label.slice(0, -6) : label), amount,
            unit:scu || unit?.toLowerCase() === 'scu' ? 'SCU' : 'units', quality:minQuality
        });
    }
    return rows;
}

function materialText(rows) {
    return rows.map(row => [row.name, row.amount, row.unit, row.quality].filter(value => value != null).join(' | ')).join('\n');
}

function materialNameKey(row) {
    return row.name.toLowerCase() + '|' + row.unit;
}

function preserveMaterialIds(rows, previous) {
    const ids = new Map();
    for (const row of previous) {
        if (!row.id) continue;
        const key = materialNameKey(row);
        if (!ids.has(key)) ids.set(key, new Set());
        ids.get(key).add(row.id);
    }
    return rows.map(row => {
        const matches = ids.get(materialNameKey(row));
        return row.id || matches?.size !== 1 ? row : {...row, id:matches.values().next().value};
    });
}

function recipeIngredients(recipe) {
    return Array.isArray(recipe.ingredients) ? normalizeMaterials(recipe.ingredients) : parseMaterialLines(recipe.materials, false);
}

function shoppingRequirements(recipes, inventory) {
    const requirements = recipes.flatMap(recipe =>
        recipeIngredients(recipe).map(item => ({...item, required:item.amount * Number(recipe.quantity || 0)})));
    const identities = [...requirements, ...inventory];
    const demands = preserveMaterialIds(requirements, identities);
    const lots = preserveMaterialIds(inventory, identities)
        .map(row => ({...row, available:row.amount}))
        .sort((a, b) => (a.quality ?? -1) - (b.quality ?? -1));
    const groups = new Map();
    const key = row => (row.id ? 'id:' + row.id : 'name:' + row.name.toLowerCase()) + '|' + row.unit;
    for (const row of demands) {
        const groupKey = key(row) + '|' + (row.quality ?? '');
        if (!groups.has(groupKey)) groups.set(groupKey, {...row, required:0, have:0});
        groups.get(groupKey).required += row.required;
    }
    const ordered = [...groups.values()].sort((a, b) => (b.quality ?? -1) - (a.quality ?? -1));
    for (const demand of ordered) {
        for (const lot of lots) {
            if (key(lot) !== key(demand) || (demand.quality != null && (lot.quality == null || lot.quality < demand.quality))) continue;
            const used = Math.min(lot.available, Math.max(0, demand.required - demand.have));
            demand.have += used;
            lot.available -= used;
        }
        demand.missing = Math.max(0, demand.required - demand.have);
    }
    return ordered.sort((a, b) => Number(b.missing > 0) - Number(a.missing > 0) || a.name.localeCompare(b.name));
}

function normalizeComparisons(rows) {
    const result = new Map();
    for (const row of Array.isArray(rows) ? rows.slice(0, 4) : []) {
        const id = workspaceRef(row?.id) || workspaceRef(row?.key).split('/')[0];
        const name = workspaceText(row?.name);
        const build = workspaceText(row?.build);
        if (!id || !name || !build || !row.facts || typeof row.facts !== 'object') continue;
        const facts = Object.fromEntries(Object.entries(row.facts).slice(0, 30).map(([key, value]) => [
            workspaceText(key, 60), workspaceText(value, 100)
        ]));
        result.set(id + '/' + build, {id, key:id + '/' + build, name, build, facts});
    }
    return [...result.values()];
}

function workspaceSameRecord(left, right) {
    if (left === right) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && workspaceSameRecord(left[key], right[key]));
}

function normalizeFleetSnapshot(value) {
    if (!value || !workspaceRef(value.id)) return null;
    const numeric = (row, fields) => Object.fromEntries(fields.map(key => [key, workspaceEstimate(row[key])]));
    const text = (row, fields) => Object.fromEntries(fields.map(key => [key, workspaceText(row[key], 240)]));
    const rows = (value, limit, map) => Array.isArray(value) ? value.slice(0, limit).filter(row => row && typeof row === 'object').map(map) : [];
    return {
        id:workspaceRef(value.id),
        build:workspaceText(value.build),
        slots:rows(value.slots, 400, row => ({
            ...text(row, ['id', 'name', 'type', 'installed', 'selected']),
            ...numeric(row, ['min', 'max']),
            compatible:rows(row.compatible, 30, entry => ({
                type:workspaceText(entry.type),
                subtypes:Array.isArray(entry.subtypes) ? entry.subtypes.slice(0, 30).map(value => workspaceText(value)) : []
            }))
        })),
        grids:rows(value.grids, 100, row => ({
            ...numeric(row, ['length', 'width', 'height', 'scu', 'maxBox']), external:row.external === true
        })),
        offers:rows(value.offers, 100, row => ({
            ...text(row, ['terminal', 'mode', 'build']), amount:workspaceEstimate(row.amount),
            date:typeof row.date === 'number' ? workspaceEstimate(row.date) : workspaceText(row.date)
        }))
    };
}

const tradeContainerSizes = [1, 2, 4, 8, 16, 24, 32];

function tradeGridConfiguration(ship, includeExternal) {
    const nominal = workspaceEstimate(ship?.capacity, 100000);
    const reported = ship?.snapshot?.grids;
    if (!reported?.length) return {capacity:nominal, grids:[]};
    const selected = reported.filter(grid => includeExternal || !grid.external);
    const grids = selected.flatMap(grid => {
        const capacity = workspaceEstimate(grid.scu, 100000);
        return capacity >= 1 ? [{capacity:Math.floor(capacity), maxBox:workspaceEstimate(grid.maxBox, 9999)}] : [];
    });
    const allReported = selected.every(grid => workspaceEstimate(grid.scu, 100000) != null);
    const total = grids.reduce((sum, grid) => sum + grid.capacity, 0);
    const capacity = allReported || total > 0 ? Math.min(100000, nominal ?? total, total) : null;
    // If a snapshot exceeds the request limit, keep capacity but do not claim the grid fit was checked.
    return {capacity, grids:grids.length <= 64 ? grids : []};
}

function tradeBoxSizes(raw) {
    const values = typeof raw === 'string' ? raw.trim().split(/[,|\s]+/) : raw;
    return Array.isArray(values) ? tradeContainerSizes.filter(size=>values.some(value=>String(value) === String(size))) : [];
}

function tradePackedCargo(limit, grids, origin, destination) {
    if (!grids.length) return {units:limit, containerScu:null, shipFit:'unverified'};
    const source = tradeBoxSizes(origin);
    const target = tradeBoxSizes(destination);
    const both = source.length && target.length;
    const common = both ? source.filter(size=>target.includes(size)) : source.length ? source : target;
    if (both && !common.length) return {units:0, containerScu:null, shipFit:'incompatible'};
    if (!common.length || !grids.some(grid => grid.maxBox != null)) return {units:limit, containerScu:null, shipFit:'unverified'};
    let units = 0;
    let containerScu = null;
    for (const size of common) {
        const slots = grids.reduce((count, grid) => count + (grid.maxBox >= size ? Math.floor(grid.capacity / size) : 0), 0);
        const packed = Math.min(Math.floor(limit / size), slots) * size;
        if (packed >= units) {
            units = packed;
            containerScu = size;
        }
    }
    const known = both && grids.every(grid => grid.maxBox != null);
    return !units && !known ? {units:limit, containerScu:null, shipFit:'unverified'}
        : {units, containerScu, shipFit:known ? 'reported' : 'partial'};
}

function cargoFitText(record) {
    if (record.shipFit === 'reported') return record.containerScu + ' SCU boxes · reported fit';
    if (record.shipFit === 'partial') return record.containerScu + ' SCU boxes · fit partly reported';
    return 'Grid fit unverified';
}
