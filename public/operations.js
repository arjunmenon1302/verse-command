'use strict';

const workTabs = [
    ['session', 'Session planner'], ['fleet', 'Fleet & loadouts'], ['travel', 'Travel atlas'],
    ['trade', 'Trade routes'], ['industry', 'Industry'], ['reputation', 'Reputation'],
    ['community', 'Org finder'], ['desk', 'Pilot reference']
];
const workLibrary = {
    plans: {
        label: 'Flight plan', fields: [
            ['name', 'Plan name', 'text', 100], ['activity', 'Activity', 'select', ['First flight', 'Hauling', 'Shopping', 'Mining', 'Salvage', 'Crafting', 'Medical & rescue', 'Racing', 'Exploration', 'Combat', 'Multicrew']],
            ['location', 'Starting location', 'text', 100], ['ship', 'Ship', 'text', 100],
            ['minutes', 'Available minutes', 'number', 1440], ['build', 'Game build', 'text', 100],
            ['waypoints', 'Waypoints (stop | minutes | fuel %, estimates optional)', 'textarea', 1200], ['crew', 'Crew, one role or assignment per line', 'textarea', 1200],
            ['tasks', 'Checklist, one step per line', 'textarea', 2400], ['notes', 'Equipment, contingencies and notes', 'textarea', 2400]
        ]
    },
    fleet: {
        label: 'Fleet entry', fields: [
            ['name', 'Ship or vehicle', 'text', 100], ['ownership', 'Ownership', 'select', ['In-game owned', 'Pledged', 'Rented', 'Loaner', 'Wishlist']],
            ['role', 'Role', 'text', 100], ['location', 'Stored at', 'text', 100],
            ['capacity', 'Cargo capacity (SCU)', 'number', 100000], ['build', 'Game build', 'text', 100],
            ['loadout', 'Loadout, one component or slot per line', 'textarea', 2400], ['notes', 'Notes', 'textarea', 1200]
        ]
    },
    jobs: {
        label: 'Industry job', fields: [
            ['name', 'Job name', 'text', 100], ['type', 'Work type', 'select', ['Refining', 'Mining', 'Salvage', 'Crafting', 'Hauling']],
            ['location', 'Location', 'text', 100], ['ready', 'Ready at (local time)', 'datetime-local', 40],
            ['revenue', 'Revenue (aUEC)', 'number', 1000000000000], ['cost', 'Total costs (aUEC)', 'number', 1000000000000],
            ['crew', 'Crew sharing proceeds', 'number', 200], ['status', 'Status', 'select', ['Planned', 'In progress', 'Complete']],
            ['notes', 'Materials, method and notes', 'textarea', 1200]
        ]
    },
    recipes: {
        label: 'Crafting recipe', fields: [
            ['name', 'Blueprint or item', 'text', 100], ['quantity', 'Crafts planned', 'number', 10000],
            ['materials', 'Ingredients per craft (material | amount | unit | minimum quality)', 'textarea', 2400], ['build', 'Game build', 'text', 100],
            ['notes', 'Unlock, source or quality notes', 'textarea', 1200]
        ]
    },
    standings: {
        label: 'Reputation goal', fields: [
            ['name', 'Faction', 'text', 100], ['goal', 'Target rank or reward', 'text', 120],
            ['current', 'Current reputation points', 'number', 1000000000], ['target', 'Target points', 'number', 1000000000],
            ['gain', 'Points per contract', 'number', 1000000000], ['build', 'Game build', 'text', 100],
            ['notes', 'System, contract and prerequisites', 'textarea', 1200]
        ]
    }
};

const flightChecklists = {
    'First flight': ['Open the in-game controls or tutorial', 'Take transit to the spaceport and retrieve your ship from ASOP', 'Practice a controlled takeoff and landing', 'Set a regeneration location before taking a longer trip'],
    'Hauling': ['Confirm grid capacity and freight elevator access', 'Check source stock and destination demand in game', 'Reserve credits for fuel and recovery', 'Secure cargo and verify delivery before leaving'],
    'Shopping': ['Confirm the item or slot compatibility in the selected build', 'Confirm store location and stock in game', 'Plan a fallback store', 'Store or equip purchases before leaving'],
    'Mining': ['Check laser, modules, gadgets and cargo space', 'Scout and compare rock mass, resistance and composition', 'Confirm refinery location and available methods', 'Record the work order and collection time'],
    'Salvage': ['Verify claim or contract conditions', 'Check salvage heads and storage for each output', 'Choose a sell location and a fallback', 'Log yield, expenses and crew shares'],
    'Crafting': ['Confirm blueprint unlock and fabricator access', 'Total materials including quality requirements', 'Collect missing materials', 'Check finished items before transporting them'],
    'Medical & rescue': ['Confirm the location, situation and crew roles in game', 'Pack treatment supplies and choose a recovery point', 'Agree on an extraction location'],
    'Racing': ['Verify track and vehicle class', 'Practice the course before a timed run', 'Record patch, vehicle and time'],
    'Exploration': ['Check fuel and verified jump points', 'Mark landing and fallback destinations', 'Save observations and waypoints'],
    'Combat': ['Check equipment, mission briefing and jurisdiction', 'Practice controls in Arena Commander', 'Agree on recovery and resupply plans'],
    'Multicrew': ['Assign pilot, engineering and other crew roles', 'Agree on rally point and communications', 'Check fuel, equipment and fallback options', 'Confirm expenses and payout split']
};

const atlasPlaces = [
    ['Stanton', 'New Babbage', 'microTech', 'City', 'Follow the Metroloop to the spaceport. ASOP terminals are in the spaceport lobby.', 'Port Tressler'],
    ['Stanton', 'Area18', 'ArcCorp', 'City', 'Follow the city signage and transit to Riker Memorial Spaceport.', 'Baijini Point'],
    ['Stanton', 'Lorville', 'Hurston', 'City', 'Take the transit line toward Teasa Spaceport.', 'Everus Harbor'],
    ['Stanton', 'Orison', 'Crusader', 'City', 'Follow the shuttle signs for August Dunlow Spaceport.', 'Seraphim Station'],
    ['Stanton', 'Port Tressler', 'microTech orbit', 'Orbital station', 'Verify station services and request landing clearance in game.', 'New Babbage'],
    ['Stanton', 'Baijini Point', 'ArcCorp orbit', 'Orbital station', 'An orbital waypoint for Area18. Confirm services and access for your build.', 'Area18'],
    ['Stanton', 'Everus Harbor', 'Hurston orbit', 'Orbital station', 'An orbital waypoint for Lorville. Confirm services and access for your build.', 'Lorville'],
    ['Stanton', 'Seraphim Station', 'Crusader orbit', 'Orbital station', 'An orbital waypoint for Orison. Confirm services and access for your build.', 'Orison'],
    ['Pyro', 'Ruin Station', 'Pyro', 'Station', 'Check local conditions and verify an alternate fuel stop before departure.', ''],
    ['Nyx', 'Levski', 'Delamar', 'Landing zone', 'Plan a rally point in Levski and confirm landing, fuel and shop services in the current build.', '']
];

const pilotReferences = [
    ['First flight', 'Move from your hab to transit, confirm the spaceport stop, retrieve your ship from ASOP and note the hangar number. Use the elevator to reach it, enter the pilot seat and use your configured landing-services control to request departure. Leave the immediate hangar area before switching to navigation.', 'https://support.robertsspaceindustries.com/hc/en-us/articles/360025028633-Getting-Started-in-the-Verse'],
    ['Landing and recovery', 'Select a landing destination, request clearance and follow the assigned marker. If the marker is unclear, slow down and confirm the assignment before descending. Choose a nearby medical facility as a recovery point before travelling far.', 'https://support.robertsspaceindustries.com/hc/en-us/articles/360020925254-How-to-Land-Your-Ship'],
    ['Controls and peripherals', 'Find mappings in Options → Keybindings → Advanced Controls Customization. Check separate flight, on-foot and device bindings. Export a working custom profile before rebinding devices or reinstalling.', 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000183328-Create-export-and-import-custom-profiles'],
    ['Launcher and connection issues', 'Check whether the Platform or Persistent Universe is affected on the status page. Record the exact error, build and time before trying file verification in the launcher. Save a copy of custom mappings before making configuration changes.', 'https://support.robertsspaceindustries.com/hc/en-us/sections/360000502273-Launcher-Troubleshooting'],
    ['Arena Commander practice', 'Use a free-flight or practice session to learn maneuvering and braking without bringing equipment from your Persistent Universe session. Pick a single landing, piloting or combat drill and record what changed between attempts.', 'https://support.robertsspaceindustries.com/hc/en-us/articles/360003091714-Arena-Commander'],
    ['Issue Council report', 'Capture the build, error, steps to reproduce, expected behavior and actual result. Check for an existing report before filing. Review logs and screenshots before submitting them.', 'https://support.robertsspaceindustries.com/hc/en-us/articles/115009643527-Bug-Reports-Using-the-Issue-Council'],
    ['Find other players', 'Choose a gameplay loop, time zone and commitment level before joining an organization. The Guide System pairs players with mentors for specific activities. Add your agreed rendezvous and roles to a flight plan.', 'https://support.robertsspaceindustries.com/hc/en-us/articles/360038526034-Guide-System'],
    ['Squadron 42 and lore', 'Squadron 42 is the cinematic campaign. Explore Star Citizen history, species and systems through Galactapedia records in the game database. Campaign trailers and development updates stay behind this section.', 'https://squadron42.com/en/']
];

let workEdit = null;
let workDraft = null;
let workTrade = null;
let workTradePending = false;
let workTradeCatalogs = null;
let workTradeCatalogPending = false;
let workTradeRows = [];
let workBulkTradeRows = [];
let workBulkTradeValues = {};
let workAtlasFilter = '';
let workReferenceFilter = '';
let workOrgs = null;
let workOrgsPending = false;
let workImport = null;
const workStorage = 'vc-operations-v1';

function workTab() {
    const key = new URLSearchParams(location.hash.split('?')[1]).get('tab');
    return workTabs.some(([value]) => value === key) ? key : 'session';
}

function workId() {
    return globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
}


function workData() {
    const stored = read(workStorage, {}) || {};
    const data = Object.fromEntries(workspaceGroups.map(key => [key, Array.isArray(stored[key]) ? stored[key] : []]));
    data.plans = data.plans.map(plan => ({...plan, stops:planStops(plan)}));
    data.recipes = data.recipes.map(recipe => ({...recipe, ingredients:recipeIngredients(recipe)}));
    return {
        ...data,
        inventory: typeof stored.inventory === 'string' ? stored.inventory : '',
        inventoryLots: Array.isArray(stored.inventoryLots) ? normalizeMaterials(stored.inventoryLots)
            : parseMaterialLines(stored.inventory, false),
        comparisons: normalizeComparisons(stored.comparisons ?? read('vc-ship-comparison-v1', []))
    };
}

function saveWork(data) {
    try {
        localStorage.setItem(workStorage, JSON.stringify(data));
        return true;
    } catch {
        toast('Device storage is unavailable or full. Export your workspace before leaving.');
        return false;
    }
}

function workLink(tab, label) {
    return `<a class="work-action" href="#operations?tab=${tab}">${esc(label)}</a>`;
}

function workLines(value) {
    return String(value || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function workNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
}

function workField([key, label, type, limit], values = {}, options = '') {
    const value = values[key] ?? '';
    const required = key === 'name' ? ' required' : '';
    let input;
    if (type === 'select') {
        input = `<select name="${key}">${limit.map(option => `<option${option === value ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
    } else if (type === 'textarea') {
        input = `<textarea name="${key}" maxlength="${limit}" rows="3"${required}>${esc(value)}</textarea>`;
    } else {
        const minimum = ['current', 'target'].includes(key) ? -limit : 0;
        const range = type === 'number' ? ` min="${minimum}" max="${limit}" step="1"` : ` maxlength="${limit}"`;
        input = `<input name="${key}" type="${type}" value="${esc(value)}"${range}${required}${options}>`;
    }
    return `<label class="field work-field${type === 'textarea' ? ' work-wide' : ''}">${esc(label)}${input}</label>`;
}


function waypointRow(stop = {id:workId()}) {
    return `<fieldset class="waypoint-row" data-waypoint-id="${esc(stop.id)}" data-terminal-id="${esc(stop.terminalId)}" data-original-name="${esc(stop.name)}">
        <label class="field">Waypoint<input name="stopName" maxlength="160" value="${esc(stop.name)}" list="workPlaceNames"></label>
        <label class="field">Leg minutes<input name="stopMinutes" type="number" min="0" max="1440" step="any" value="${esc(stop.minutes)}" placeholder="Unknown"></label>
        <label class="field">Leg fuel (%)<input name="stopFuel" type="number" min="0" max="1000" step="any" value="${esc(stop.fuel)}" placeholder="Unknown"></label>
        <label class="check"><input name="stopRefuel" type="checkbox"${stop.refuel ? ' checked' : ''}> Refuel here</label>
        <button type="button" data-work-action="remove-waypoint">Remove waypoint</button>
    </fieldset>`;
}

function fleetPicker(selected, fleet) {
    return fleet.length ? `<label class="field">Saved fleet ship<select name="fleetId" data-work-fleet-picker>
        <option value="">Choose a saved ship</option>
        ${fleet.map(ship => `<option value="${esc(ship.id)}"${selected === ship.id ? ' selected' : ''}>${esc(ship.name)}${ship.build ? ' · ' + esc(ship.build) : ''}</option>`).join('')}
    </select></label>` : '';
}

function tradeShipControls(values, fleet) {
    if (!fleet.length) return '<p class="muted">Save a ship from the game database to check its cargo configuration.</p>';
    const ship = fleet.find(item => item.id === values.fleetId);
    return fleetPicker(values.fleetId, fleet) + `<label class="check"><input name="includeExternal" type="checkbox"${values.includeExternal ? ' checked' : ''}> Include external cargo grids</label>
        <p data-trade-ship-summary class="muted">${esc(tradeShipSummary(ship, values.includeExternal))}</p>`;
}

function tradeShipSummary(ship, includeExternal) {
    if (!ship) return 'Select a saved ship to check its reported cargo grids.';
    const config = tradeGridConfiguration(ship, includeExternal);
    const count = config.grids.length;
    const facts = [ship.role, config.capacity == null ? 'capacity unreported' : config.capacity + ' SCU',
        count ? count + (count === 1 ? ' reported grid' : ' reported grids') : 'grid fit unverified'];
    return facts.filter(Boolean).join(' · ');
}

function tradeSelectedShip(values) {
    return workData().fleet.find(item => item.id === values.fleetId) || values.catalogShip;
}

function tradeShipConfiguration(values) {
    return tradeGridConfiguration(tradeSelectedShip(values), Boolean(values.includeExternal));
}

function fleetSnapshotDetails(snapshot, editing = false) {
    if (!snapshot) return '';
    const {slots, grids, offers} = snapshot;
    const sections = [];
    if (grids.length) sections.push(`<details class="work-details"><summary>Cargo grids (${grids.length})</summary>${workBullets(grids.map((grid, index) => {
        const dimensions = [grid.length, grid.width, grid.height].map(value => value ?? '—').join(' × ');
        return `Grid ${index + 1} · ${dimensions} m · ${grid.scu ?? 'Unknown'} SCU · largest box ${grid.maxBox ?? 'unknown'} SCU${grid.external ? ' · External' : ''}`;
    }))}</details>`);
    if (slots.length) sections.push(`<details class="work-details"><summary>Editable slots (${slots.length})</summary>
        <div class="table-wrap"><table><thead><tr><th scope="col">Slot</th><th scope="col">Size</th><th scope="col">Reported installed</th><th scope="col">Planned equipment</th>${typeof catalogItem !== 'undefined' && catalogItem ? '<th>Selected item fit</th>' : ''}</tr></thead>
        <tbody>${slots.map(slot => `<tr><th scope="row">${esc(slot.name || slot.type || 'Slot')}</th><td>${esc(catalogRange(slot.min, slot.max) || '—')}</td><td>${esc(slot.installed || 'Unreported')}</td>
        <td>${editing ? `<input aria-label="${esc(slot.name || slot.type || 'Slot')} planned equipment" name="slotEquipment" maxlength="240" value="${esc(slot.selected)}">` : esc(slot.selected || '—')}</td>
        ${typeof catalogItem !== 'undefined' && catalogItem ? `<td>${esc(itemSlotFit(catalogItem, {type:slot.type,sizes:{min:slot.min,max:slot.max},compatible_types:slot.compatible.map(item=>({type:item.type,sub_types:item.subtypes}))}, snapshot.build))}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>`);
    if (offers.length) sections.push(`<details class="work-details"><summary>Reported buy and rental offers (${offers.length})</summary>
        ${workBullets(offers.map(offer => [offer.mode, offer.terminal || 'Terminal unreported', offer.amount == null ? '' : fmt(offer.amount) + ' aUEC', offer.build, offer.date ? date(offer.date) : ''].filter(Boolean).join(' · ')))}</details>`);
    return sections.join('');
}


function workFields(group, values, data) {
    const fleetOptions = group === 'plans' ? `<datalist id="workFleetNames">${data.fleet.map(ship => `<option value="${esc(ship.name)}"></option>`).join('')}</datalist>` : '';
    const placeOptions = `<datalist id="workPlaceNames">${atlasPlaces.map(place => `<option value="${esc(place[1])}"></option>`).join('')}</datalist>`;
    const fields = workLibrary[group].fields.filter(([key]) => key !== 'waypoints').map(field => {
        const options = field[0] === 'ship' ? ' list="workFleetNames"' : field[0] === 'location' ? ' list="workPlaceNames"' : '';
        const content = group === 'recipes' && field[0] === 'materials' && Array.isArray(values.ingredients)
            ? {...values, materials:materialText(values.ingredients)} : values;
        return workField(field, content, options);
    }).join('');
    const stops = planStops(values);
    const waypoints = group === 'plans' ? `<section class="work-wide"><h3>Waypoints</h3>
        <p class="muted">Enter estimates for reaching each stop. Refuel here resets the fuel budget after arrival.</p>
        ${fleetPicker(values.shipId, data.fleet)}<div data-work-waypoints>${(stops.length ? stops : [undefined]).map(waypointRow).join('')}</div>
        <button type="button" data-work-action="add-waypoint">Add waypoint</button></section>` : '';
    const captured = group === 'fleet' ? `<div class="work-wide">${fleetSnapshotDetails(values.snapshot, true)}</div>` : '';
    const completeness = group === 'recipes' && values.unresolved?.length ? `<div class="work-wide">
        <p class="warn">Unresolved ingredient groups · ${esc(values.unresolved.join(', '))}</p>
        <label class="check"><input name="resolveIngredients" type="checkbox"> I added all missing requirements to the ingredients list</label></div>` : '';
    return fields + waypoints + captured + completeness + fleetOptions + placeOptions;
}

function workEditor(group, data) {
    const editing = workEdit?.group === group ? data[group].find(row => row.id === workEdit.id) : null;
    const defaults = {plans: {minutes: 45, activity: 'First flight'}, jobs: {crew: 1}, recipes: {quantity: 1}};
    const values = editing || (workDraft?.group === group ? workDraft.values : {build: version, ...defaults[group]});
    const extra = group === 'plans'
        ? '<button type="button" data-work-action="template">Insert activity checklist</button> <button type="button" data-work-action="use-ship">Use fleet ship</button>' : '';
    return `<section class="panel work-editor" id="editor-${group}"><h2>${editing ? 'Edit' : 'Add'} ${esc(workLibrary[group].label.toLowerCase())}</h2>
        <form class="work-form" data-work-editor="${group}" data-id="${esc(editing?.id)}">
            ${workFields(group, values, data)}
            <div class="work-wide actions"><button class="primary">${editing ? 'Save changes' : 'Save ' + workLibrary[group].label.toLowerCase()}</button>
                ${extra}${editing || workDraft?.group === group ? '<button type="button" data-work-action="cancel">Cancel</button>' : ''}
            </div>
        </form></section>`;
}

function workAction(action, label, group = '', id = '') {
    return `<button type="button" data-work-action="${action}" data-group="${group}" data-id="${esc(id)}">${esc(label)}</button>`;
}

function workRecord(group, row, subtitle, body, actions = '') {
    return `<article class="panel work-record"><div class="work-record-head"><div><h3>${esc(row.name)}</h3><p class="muted">${esc(subtitle)}</p></div>
        <div class="actions">${actions}${workAction('edit', 'Edit', group, row.id)}${workAction('remove', 'Remove', group, row.id)}</div>
        </div>${body}</article>`;
}

function workList(items, empty) {
    return items.length ? `<div class="list">${items.join('')}</div>` : `<div class="empty">${esc(empty)}</div>`;
}

function workBullets(lines) {
    return lines.length ? `<ul class="work-bullets">${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
}

function workFact(label, value) {
    return `<div><dt>${esc(label)}</dt><dd>${esc(value ?? '—')}</dd></div>`;
}


function flightPath(plan) {
    const stops = planStops(plan);
    if (!stops.length) return '';
    const budget = workspaceEstimate(plan.minutes, 1440);
    const summary = summarizeFlight(stops, budget);
    const details = stops.map(stop => `<li>${esc(stop.name)}<small class="muted">${stop.minutes == null ? 'Time unknown' : fmt(stop.minutes) + ' min'} · ${stop.fuel == null ? 'Fuel unknown' : fmt(stop.fuel) + '% fuel'}${stop.refuel ? ' · Refuel' : ''}</small></li>`);
    const timeLabel = budget == null ? '' : ' / ' + fmt(budget) + ' min available';
    const time = summary.unknownMinutes === stops.length ? 'Travel time unknown'
        : `Estimated travel · ${fmt(summary.minutes)} min${timeLabel}${summary.unknownMinutes ? ' · some estimates missing' : ''}`;
    const fuel = summary.segments.map(segment => `<li class="${segment.over ? 'warn' : 'muted'}">${esc(segment.end)} · ${segment.unknown && !segment.fuel ? 'Fuel unknown' : fmt(segment.fuel) + '% of a tank'}${segment.unknown && segment.fuel ? ' estimated · some estimates missing' : ''}${segment.over ? ' · exceeds one tank' : ''}${segment.refuel ? ' · refuel planned' : ''}</li>`).join('');
    return `<h4>Flight path</h4><ol class="work-path">${details.join('')}</ol>
        <p class="${summary.overTime ? 'warn' : 'muted'}">${time}</p><ul class="work-bullets">${fuel}</ul>`;
}

function renderWorkPlans(data) {
    const cards = data.plans.map(plan => {
        const tasks = workLines(plan.tasks);
        const completed = new Set(plan.done || []);
        const count = tasks.filter(task => completed.has(task)).length;
        const crew = workLines(plan.crew);
        return workRecord('plans', plan, [plan.activity, plan.location, plan.ship, plan.minutes ? plan.minutes + ' min' : '', plan.build].filter(Boolean).join(' · '), `
            ${flightPath(plan)}${tradeSnapshotDetails(plan.trade)}
            ${crew.length ? '<h4>Crew assignments</h4>' + workBullets(crew) : ''}
            ${tasks.length ? `<h4>Checklist · ${count}/${tasks.length}</h4>${tasks.map((task, index) => `<label class="check"><input type="checkbox" data-work-check="${esc(plan.id)}" data-index="${index}" ${completed.has(task) ? 'checked' : ''}><span>${esc(task)}</span></label>`).join('')}` : ''}
            ${plan.notes ? `<p class="work-notes">${esc(plan.notes)}</p>` : ''}`, workAction('brief', 'Download brief', 'plans', plan.id));
    });
    return title('Plan a session', 'Prepare a solo flight or a crew operation. Saved plans and checklists work offline.') +
        workEditor('plans', data) + section('Saved plans') + workList(cards, 'No flight plans saved.');
}

function renderWorkFleet(data) {
    const cards = data.fleet.map(ship => workRecord('fleet', ship,
        [ship.ownership, ship.role, ship.location, ship.build].filter(Boolean).join(' · '),
        `<dl class="work-facts">${workFact('Cargo', ship.capacity !== '' && ship.capacity != null ? ship.capacity + ' SCU' : '—')}</dl>
        ${fleetSnapshotDetails(ship.snapshot)}${workBullets(workLines(ship.loadout))}${ship.notes ? `<p class="work-notes">${esc(ship.notes)}</p>` : ''}`,
        workAction('plan-ship', 'Plan a flight', 'fleet', ship.id)));
    return title('Fleet & loadouts', 'Keep a private list of ships, locations and loadouts. Use game database records to seed your fleet.') +
        '<p class="work-notes"><a href="#database">Browse ships</a> · <a href="#compare">Compare selected ships</a></p>' +
        workEditor('fleet', data) + section('Your fleet') + workList(cards, 'No vehicles saved.');
}

function renderWorkAtlas() {
    const plans = workData().plans;
    const matches = atlasPlaces.filter(place => place.join(' ').toLowerCase().includes(workAtlasFilter.toLowerCase()));
    return title('Travel atlas', 'Look up major destinations and add stops to a flight plan.') +
        `<form class="filters" data-work-form="atlas"><label class="field">System, destination or service<input name="query" value="${esc(workAtlasFilter)}" maxlength="100"></label><button>Filter atlas</button><a href="#database?kind=locations">Search all game locations →</a></form>
        ${plans.length ? `<label class="field">Add waypoint to existing plan<select id="atlasPlanTarget">${plans.map(plan=>`<option value="${esc(plan.id)}">${esc(plan.name)}</option>`).join('')}</select></label>` : ''}
        <div class="work-card-grid">${matches.map(([system, name, area, type, instructions, nearby]) => `<article class="panel">
            <span class="tag">${esc(system)} · ${esc(type)}</span><h3>${esc(name)}</h3><p class="meta">${esc(area)}</p>
            <p class="work-notes">${esc(instructions)}</p>${nearby ? `<p>Linked destination · ${esc(nearby)}</p>` : ''}
            <div class="actions">${workAction('plan-place', 'Plan from here', '', name)} ${plans.length ? workAction('append-place', 'Add waypoint', '', name) : ''} <a href="#search?q=${encodeURIComponent(name)}">Find records →</a></div>
        </article>`).join('')}</div>${matches.length ? '' : '<p class="empty">No destinations matched.</p>'}
        <p class="work-notes muted">Curated major destinations. Confirm landing, fuel and intersystem connections on your in-game map. <a href="https://support.robertsspaceindustries.com/hc/en-us/articles/360008085873-Locations-in-Star-Citizen" target="_blank" rel="noopener">RSI location guide</a></p>`;
}


function parseMaterials(value, strict = true) {
    return parseMaterialLines(value, strict);
}


function materialShoppingList(recipes, inventory) {
    return shoppingRequirements(recipes, inventory);
}

function crewPayout(revenue, cost, crew) {
    const profit = Math.floor(workNumber(revenue)) - Math.floor(workNumber(cost));
    const seats = Math.max(1, Math.floor(workNumber(crew)));
    return {profit, perSeat: Math.floor(Math.max(0, profit) / seats), remainder: Math.max(0, profit) % seats};
}

function renderIndustry(data) {
    const jobs = data.jobs.map(job => {
        const {profit, perSeat, remainder} = crewPayout(job.revenue, job.cost, job.crew);
        const readyAt = job.ready ? new Date(job.ready).getTime() : NaN;
        const timing = !Number.isFinite(readyAt) ? '' : readyAt <= Date.now() ? 'Scheduled finish reached' : 'Ready ' + date(job.ready);
        return workRecord('jobs', job, [job.type, job.status, job.location, timing].filter(Boolean).join(' · '),
            `<dl class="work-facts">${workFact('Net (aUEC)', fmt(profit))}${workFact('Per seat (aUEC)', fmt(perSeat))}${workFact('Remainder (aUEC)', fmt(remainder))}</dl>
            ${job.notes ? `<p class="work-notes">${esc(job.notes)}</p>` : ''}`,
            job.status === 'Complete' ? '' : workAction('finish', 'Mark complete', 'jobs', job.id));
    });
    const recipes = data.recipes.map(recipe => workRecord('recipes', recipe,
        [recipe.quantity + ' planned', recipe.build].filter(Boolean).join(' · '), workBullets(recipeIngredients(recipe).map(item => item.name + ' · ' + fmt(item.amount) + ' ' + item.unit + (item.quality == null ? '' : ' · quality ≥ ' + item.quality))) + (recipe.unresolved?.length ? '<p class="warn">Unresolved · ' + esc(recipe.unresolved.join(', ')) + '</p>' : '')));
    const shopping = materialShoppingList(data.recipes, data.inventoryLots);
    return title('Industry operations', 'Track work orders, split earnings and turn crafting plans into a material shopping list.') +
        `<nav class="work-tabs" aria-label="Industry sections"><button data-work-action="jump" data-id="editor-jobs">Jobs</button><button data-work-action="jump" data-id="editor-recipes">Crafting</button></nav>
        ${workEditor('jobs', data)}${section('Work orders')}${workList(jobs, 'No industry jobs saved.')}
        ${section('Crafting queue')}${workEditor('recipes', data)}${workList(recipes, 'No recipes in the queue.')}
        <section class="panel work-block"><h2>Material shopping list</h2>
        <form data-work-form="inventory">${workField(['inventory', 'Materials on hand (material | amount | unit | quality)', 'textarea', 4000], data)}
            <button>Update inventory</button></form>
        ${data.recipes.some(recipe => recipe.unresolved?.length) ? '<p class="warn">Shopping list is incomplete. Resolve all flagged ingredient groups before purchasing.</p>' : ''}
        ${shopping.length ? `<div class="table-wrap"><table><thead><tr><th>Material</th><th>Required</th><th>Usable on hand</th><th>Missing</th></tr></thead><tbody>
            ${shopping.map(row => `<tr><th scope="row">${esc(row.name)} · ${esc(row.unit)}${row.quality == null ? '' : ' · quality ≥ ' + fmt(row.quality)}</th><td>${fmt(row.required)}</td><td>${fmt(row.have)}</td><td>${fmt(row.missing)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted work-notes">Add recipes to calculate total demand.</p>'}</section>`;
}

function renderReputation(data) {
    const cards = data.standings.map(row => {
        const remaining = Math.max(0, Number(row.target) - Number(row.current));
        const gain = workNumber(row.gain);
        const knownStanding = row.current !== '' && row.current != null && row.target !== '' && row.target != null;
        const count = gain && knownStanding ? Math.ceil(remaining / gain) : null;
        const credits = row.credits || [];
        const progress = Number(row.target) > 0 ? Math.min(100, workNumber(row.current) / Number(row.target) * 100) : (remaining === 0 ? 100 : 0);
        return workRecord('standings', row, [row.goal, row.build].filter(Boolean).join(' · '),
            `${knownStanding ? `<progress value="${progress}" max="100" aria-label="${esc(row.name)} goal progress"></progress>` : '<p class="muted">Enter your current standing and target to estimate progress.</p>'}
            <dl class="work-facts">${workFact('Current', fmt(row.current))}${workFact('Points remaining', knownStanding ? fmt(remaining) : 'Unreported')}${workFact('Estimated contracts', count ?? '—')}</dl>
            ${row.notes ? `<p class="work-notes">${esc(row.notes)}</p>` : ''}
            <details class="work-details"><summary>Contract credits (${credits.length})</summary>
                <form class="filters" data-work-form="credit" data-id="${esc(row.id)}">
                    <label class="field">Contract<input name="label" maxlength="160" placeholder="Completed contract"></label>
                    <label class="field">Points earned<input name="points" type="number" min="1" max="1000000000" required value="${gain || ''}"></label>
                    <button>Record credit</button>
                </form>
                ${workBullets([...credits].reverse().map(credit=>[credit.label, '+' + fmt(credit.points) + ' points', date(credit.at)].join(' · ')))}</details>`);
    });
    return title('Reputation goals', 'Use current standing and contract rewards from your selected build to track unlocks.') +
        '<p class="work-notes"><a href="#database?kind=missions">Browse extracted mission records</a></p>' +
        workEditor('standings', data) + section('Tracked factions') + workList(cards, 'No reputation goals saved.');
}

function renderPilotReference() {
    const matches = pilotReferences.filter(item => item.slice(0, 2).join(' ').toLowerCase().includes(workReferenceFilter.toLowerCase()));
    return title('Pilot reference', 'Quick instructions, account handoffs and game support.') +
        `<form class="filters" data-work-form="reference"><label class="field">Find a guide<input name="query" value="${esc(workReferenceFilter)}" maxlength="100"></label><button>Filter guides</button></form>
        ${workList(matches.map(([name, content, url]) => `<details class="panel work-details"><summary>${esc(name)}</summary><p>${esc(content)}</p><a href="${esc(url)}" target="_blank" rel="noopener">Official guide →</a></details>`), 'No guides matched.')}
        <section class="panel work-block"><h2>Official services</h2><div class="actions">
            <a href="https://status.robertsspaceindustries.com/" target="_blank" rel="noopener">RSI Status</a>
            <a href="https://robertsspaceindustries.com/en/patch-notes" target="_blank" rel="noopener">Patch notes</a>
            <a href="https://robertsspaceindustries.com/community-hub" target="_blank" rel="noopener">Community Hub</a>
            <a href="https://robertsspaceindustries.com/en/community/orgs" target="_blank" rel="noopener">Organizations</a>
            <a href="https://www.scr.gg/" target="_blank" rel="noopener">Racing</a>
            <a href="https://www.medrunner.space/" target="_blank" rel="noopener">Medical rescue</a>
        </div></section>`;
}

function tradeMetric(route, limits, config = {capacity:null,grids:[]}) {
    const buy = Number(route.price_origin);
    const sell = Number(route.price_destination);
    if (!Number.isFinite(buy) || buy <= 0 || !Number.isFinite(sell) || sell <= 0) return null;

    const fees = workNumber(limits.fees);
    const capacity = Math.min(workNumber(limits.capacity), config.capacity ?? Infinity);
    const budget = workNumber(limits.budget);
    const caps = [route.scu_origin, route.scu_destination].map(value =>
        value == null || value === '' || !Number.isFinite(Number(value)) ? null : workNumber(value)
    );
    if (caps.some(cap => cap === null)) return null;
    const limit = Math.floor(Math.min(capacity, Math.max(0, budget - fees) / buy, ...caps));
    const fit = tradePackedCargo(limit, config.grids, route.container_sizes_origin, route.container_sizes_destination);
    const volume = fit.units;
    const cost = volume * buy;
    const profit = volume * (sell - buy) - fees;
    if (volume <= 0 || profit <= 0) return null;
    return {volume, cost, profit, buy, sell, containerScu:fit.containerScu, shipFit:fit.shipFit, roi: cost + fees > 0 ? profit / (cost + fees) * 100 : 0};
}

function tradeInput(name, label, value, minimum = 0, maximum = 1000000000) {
    return `<label class="field">${esc(label)}<input type="number" name="${name}" min="${minimum}" max="${maximum}" step="1" value="${esc(value)}" required></label>`;
}

function tradeDatalist(catalog, options) {
    return `<datalist id="${catalog}">${options.map(row => `<option value="${esc(row.name)} [#${esc(row.id)}]"></option>`).join('')}</datalist>`;
}

function tradeSelector(name, label, value, catalog, options, placeholder = '') {
    return `<label class="field">${esc(label)}<input name="${name}" value="${esc(value)}" maxlength="160" list="${catalog}" placeholder="${esc(placeholder)}">
        ${tradeDatalist(catalog, options)}</label>`;
}

function resolveTradeOption(value, catalog = []) {
    const query = String(value || '').trim();
    if (!query) return '';
    const explicit = query.match(/^(?:.*\[#([1-9]\d{0,9})\]|([1-9]\d{0,9}))$/);
    if (explicit) return explicit[1] || explicit[2];
    const matches = catalog.filter(row => row.name.toLowerCase() === query.toLowerCase());
    return matches.length === 1 ? String(matches[0].id) : '';
}

function tradeSnapshotDetails(snapshot, asText = false) {
    if (!snapshot) return '';
    const amount = value => value == null ? 'Unreported' : fmt(value) + ' aUEC';
    const reportDate = value => value == null ? 'Unreported' : date(value);
    const lines = [
        snapshot.source + (snapshot.state ? ' · ' + snapshot.state : ''),
        'Commodity · ' + (snapshot.commodity || 'Unreported'),
        'Buy · ' + snapshot.origin + (snapshot.originId ? ' [#' + snapshot.originId + ']' : ''),
        'Sell · ' + snapshot.destination + (snapshot.destinationId ? ' [#' + snapshot.destinationId + ']' : ''),
        'Cargo · ' + (snapshot.quantity == null ? 'Unknown' : fmt(snapshot.quantity) + ' SCU'),
        'Cargo configuration · ' + cargoFitText(snapshot),
        'Goods cost · ' + amount(snapshot.investment),
        'Trip fees · ' + amount(snapshot.fees),
        'Estimated net · ' + amount(snapshot.profit),
        'Report · ' + reportDate(snapshot.reportedAt),
        'Buy build · ' + (snapshot.originBuild || 'Unreported'),
        'Sell build · ' + (snapshot.destinationBuild || 'Unreported')
    ];
    if (snapshot.originReportedAt != null) lines.push('Buy report · ' + reportDate(snapshot.originReportedAt));
    if (snapshot.destinationReportedAt != null) lines.push('Sell report · ' + reportDate(snapshot.destinationReportedAt));
    if (snapshot.tripMinutes) lines.push('Pilot-estimated trip time · ' + fmt(snapshot.tripMinutes) + ' min');
    return asText ? lines : '<details class="work-details"><summary>Trade estimate and source</summary>' + workBullets(lines) + '</details>';
}

function haulingDraft(record, values) {
    const trade = normalizeTradeSnapshot(record);
    if (!trade) return;
    const ship = tradeSelectedShip(values);
    planDraft({
        name:'Haul ' + (trade.commodity || 'cargo'), location:trade.origin, activity:'Hauling',
        ship:ship?.name || '', shipId:values.fleetId ? ship?.id || '' : '', build:ship?.build || version,
        stops:[{name:trade.origin,terminalId:trade.originId},{name:trade.destination,terminalId:trade.destinationId}],
        tasks:flightChecklists.Hauling.join('\n'), trade
    });
}

function tradeTable(response, values) {
    const config = tradeShipConfiguration(values);
    const results = listData(response).map(row => ({row, metric: tradeMetric(row, values, config)}))
        .filter(result => result.metric && result.row.origin_terminal_name && result.row.destination_terminal_name)
        .sort((a, b) => b.metric.profit - a.metric.profit).slice(0, 30);
    workTradeRows = results;
    if (!response.data) return failure(response);
    if (!results.length) return '<p class="empty">No profitable route fits the reported quantities, cargo configuration and budget.</p>';

    return `<div class="table-wrap"><table><thead><tr><th scope="col">Commodity / route</th><th scope="col">Load</th><th scope="col">Capital</th><th scope="col">Net</th><th scope="col">Distance</th><th scope="col">Report</th><th scope="col">Plan</th></tr></thead><tbody>
        ${results.map(({row, metric}, index) => `<tr><th scope="row"><strong>${esc(row.commodity_name || 'Commodity')}</strong><br>${esc(row.origin_terminal_name || 'Origin')} → ${esc(row.destination_terminal_name || 'Destination')}</th>
        <td>${fmt(metric.volume)} SCU<br><small>${esc(cargoFitText(metric))}</small></td>
        <td>${fmt(metric.cost)} aUEC<br><small>${fmt(metric.buy)} / SCU</small></td>
        <td class="${metric.profit < 0 ? 'warn' : 'ok'}">${fmt(metric.profit)} aUEC<br><small>${fmt(metric.roi)}% ROI</small></td>
        <td>${row.distance == null ? '—' : fmt(row.distance) + ' Gm'}</td>
        <td>${esc([row.game_version_origin, row.game_version_destination].filter(Boolean).join(' → ') || 'Build unreported')}<br><small>${esc(row.date_added ? date(row.date_added) : 'Date unreported')}</small></td>
        <td>${workAction('plan-trade', 'Use route', '', index)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderTradePlanner() {
    const values = workTrade?.values || {capacity: 512, budget: 50000, fees: 0};
    const fleet = workData().fleet;
    const terminals = workTradeCatalogs?.terminals || [];
    const commodities = workTradeCatalogs?.commodities || [];
    return title('Trade route planner', 'Rank UEX route reports by estimated net profit within your cargo and cash limits.') +
        `<section class="panel"><h2>Route inputs</h2>
        <div class="actions work-notes">${workAction('trade-catalogs', workTradeCatalogPending ? 'Loading IDs…' : 'Load terminals and commodities')}
            <a href="#trade">Open Trade Intelligence</a><a href="#economy">Browse raw economy data</a></div>
        ${workTradeCatalogs?.message ? `<p class="muted">${esc(workTradeCatalogs.message)}</p>` : ''}
        <form class="work-form" data-work-form="trade">
            ${tradeSelector('origin', 'Origin terminal', values.origin, 'workTradeOrigins', terminals, 'Name or terminal ID')}
            ${tradeSelector('destination', 'Destination terminal (optional)', values.destination, 'workTradeDestinations', terminals, 'Name or terminal ID')}
            ${tradeSelector('commodity', 'Commodity', values.commodity, 'workTradeCommodities', commodities, 'Name or commodity ID')}
            ${tradeShipControls(values, fleet)}
            ${tradeInput('capacity', 'Cargo capacity (SCU)', values.capacity, 1, 100000)}
            ${tradeInput('budget', 'Available capital (aUEC)', values.budget, 1)}
            ${tradeInput('fees', 'Estimated fees (aUEC)', values.fees)}
            <div class="work-wide"><p class="muted">Choose an origin or commodity from the catalog, or enter its ID. Capital includes fees. Verify grid fit, prices, stock and demand at the terminals.</p>
            <button class="primary"${workTradePending ? ' disabled' : ''}>${workTradePending ? 'Loading routes…' : 'Rank routes'}</button></div>
        </form></section>
        ${workTrade?.response && !workTradePending ? `<section class="panel work-block"><h2>Estimated routes</h2>${state(workTrade.response)}${tradeTable(workTrade.response, values)}</section>` : ''}
        <p class="work-notes muted">Crowdsourced market data from <a href="https://uexcorp.space/api/documentation/id/get_commodities_routes/" target="_blank" rel="noopener">UEX</a>. Results are planning estimates.</p>`;
}

function workBackups() {
    const review = workImport?.review;
    const fromTrade = new URLSearchParams(location.hash.split('?')[1]).get('section') === 'backup';
    return `<section class="panel work-block" id="workspace-backup"><h2>Workspace backup</h2><p class="muted">Export your workspace and ship comparisons. Review conflicts before importing a backup.</p>
        <div class="actions">${workAction('backup', 'Export workspace')}
            <label class="field">Import workspace JSON<input type="file" accept=".json,application/json" data-work-import></label>
            ${fromTrade ? '<a href="#trade">Return to Trade Intelligence</a>' : ''}</div>
        ${review ? `<form class="work-block" data-work-form="merge">
            <h3>Review import</h3><p>${review.additions} new records · ${review.conflicts.length} conflicts</p>
            ${review.conflicts.map(conflict => `<div class="work-block"><label class="field">${esc(conflict.label)}<select name="${esc(conflict.key)}">
                <option value="local">Keep local</option><option value="incoming">Use incoming</option>
            </select></label><details><summary>Compare values</summary><div class="work-card-grid">
                <div><strong>Local</strong><pre>${esc(JSON.stringify(conflict.local, null, 2))}</pre></div>
                <div><strong>Incoming</strong><pre>${esc(JSON.stringify(conflict.incoming, null, 2))}</pre></div>
            </div></details></div>`).join('')}
            ${review.comparisons.length > 4 ? `<fieldset><legend>Choose up to four comparison snapshots</legend>
                ${review.comparisons.map((ship,index)=>`<label class="check"><input type="checkbox" name="comparisonKey" value="${esc(ship.key)}"${index < 4 ? ' checked' : ''}> ${esc(ship.name)} · ${esc(ship.build)}</label>`).join('')}</fieldset>` : ''}
            <div class="actions"><button class="primary">Merge workspace</button>
                <button type="button" data-work-action="cancel-import">Cancel import</button></div></form>` : ''}</section>`;
}

function renderOrgFinder() {
    const values = workOrgs?.values || {};
    const response = workOrgs?.response;
    const payload = dataObj(response);
    const rows = Array.isArray(payload) ? payload : payload?.organizations || payload?.results || payload?.orgs || [];
    const cards = Array.isArray(rows) ? rows.slice(0, 30).map(org => {
        const sid = org.sid || org.symbol || org.SID || org.slug;
        const url = /^[a-z0-9_-]{1,20}$/i.test(sid || '') ? 'https://robertsspaceindustries.com/en/orgs/' + encodeURIComponent(sid) : '';
        const traits = org.characteristics || {};
        const recruiting = traits.isRecruiting ?? org.isRecruiting;
        const language = catalogLabel(traits.language ?? org.language ?? org.languages);
        return `<article class="panel"><h3>${esc(org.name || sid || 'Organization')}</h3>
            ${catalogFacts([['Spectrum ID', sid], ['Language', language], ['Commitment', catalogLabel(traits.commitment ?? org.commitment)],
                ['Recruiting', recruiting == null ? '' : recruiting === true ? 'Yes' : recruiting === false ? 'No' : ''],
                ['Members', catalogAmount(traits.membersCount ?? org.memberCount ?? org.membersCount ?? org.members)]])}
            ${catalogLink(url, 'Open RSI organization →')}</article>`;
    }) : [];
    return title('Find an organization', 'Browse public RSI org listings. Applications stay with the organization on RSI.') +
        `<section class="panel"><form class="work-form" data-work-form="organizations">
            ${workField(['q', 'Organization name or search term', 'text', 150], values)}
            ${workField(['languages', 'Language code, e.g. en', 'text', 2], values, ' pattern="[a-zA-Z]{2}"')}
            <label class="field">Commitment<select name="commitment"><option value="">Any</option>${[['CA','Casual'],['RE','Regular'],['HA','Hardcore']].map(([key,label]) => `<option value="${key}"${values.commitment === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
            <label class="field">Recruitment<select name="recruiting"><option value="">Any</option><option value="1"${values.recruiting === '1' ? ' selected' : ''}>Recruiting</option><option value="0"${values.recruiting === '0' ? ' selected' : ''}>Closed</option></select></label>
            <div class="work-wide"><button class="primary"${workOrgsPending ? ' disabled' : ''}>${workOrgsPending ? 'Searching…' : 'Find organizations'}</button></div>
        </form></section>
        ${response && !workOrgsPending ? section('Search results') + (response.data ? state(response) + (cards.length ? `<div class="work-card-grid work-block">${cards.join('')}</div>` : '<p class="empty">No organizations matched.</p>') : failure(response)) : ''}
        <p class="work-notes"><a href="https://robertsspaceindustries.com/en/community/orgs" target="_blank" rel="noopener">Official organization directory</a></p>`;
}

function renderOperations() {
    const tab = workTab();
    const data = workData();
    const contents = {
        session: () => renderWorkPlans(data), fleet: () => renderWorkFleet(data), travel: renderWorkAtlas,
        trade: renderTradePlanner, industry: () => renderIndustry(data), reputation: () => renderReputation(data),
        community: renderOrgFinder, desk: renderPilotReference
    };
    const links = workTabs.map(([key, label]) => `<a href="#operations?tab=${key}"${tab === key ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
    return `<nav class="work-tabs" aria-label="Operations">${links}</nav>` + contents[tab]() + (tab === 'session' ? workBackups() : '');
}

function newWorkDraft(group, tab, values) {
    workEdit = null;
    workDraft = {group, values};
    if ($('detail').open) $('detail').close();
    const hash = '#operations?tab=' + tab;
    if (location.hash === hash) render();
    else location.hash = hash;
    requestAnimationFrame(() => $('editor-' + group)?.scrollIntoView({block:'start'}));
}

function planDraft(values = {}) {
    newWorkDraft('plans', 'session', {activity: 'First flight', minutes: 45, build: version, ...values});
}

function briefText(plan) {
    const lines = ['# ' + plan.name, '', ...[
        ['Activity', plan.activity], ['Start', plan.location], ['Ship', plan.ship], ['Minutes', plan.minutes], ['Build', plan.build]
    ].filter(([, value]) => value).map(([label, value]) => label + ': ' + value)];
    const stops = planStops(plan);
    if (stops.length) {
        lines.push('', '## Flight path', ...stops.map(stop =>
            `- ${stop.name}${stop.terminalId ? ' [#' + stop.terminalId + ']' : ''} · ${stop.minutes == null ? 'Time unknown' : stop.minutes + ' min'} · ${stop.fuel == null ? 'Fuel unknown' : stop.fuel + '% fuel'}${stop.refuel ? ' · Refuel here' : ''}`));
        const flight = summarizeFlight(stops, workspaceEstimate(plan.minutes, 1440));
        if (flight.overTime) lines.push('- Known travel time exceeds the available time.');
        for (const segment of flight.segments.filter(segment => segment.over)) {
            lines.push('- Fuel estimate to ' + segment.end + ' exceeds one tank.');
        }
    }
    for (const [heading, value] of [['Crew', plan.crew], ['Checklist', plan.tasks]]) {
        const items = workLines(value);
        if (!items.length) continue;
        lines.push('', '## ' + heading, ...items.map(item => heading === 'Checklist'
            ? '- [' + ((plan.done || []).includes(item) ? 'x' : ' ') + '] ' + item : '- ' + item));
    }
    if (plan.trade) lines.push('', '## Trade estimate and source', ...tradeSnapshotDetails(plan.trade, true).map(line => '- ' + line));
    if (plan.notes) lines.push('', '## Notes', plan.notes);
    return lines.join('\n') + '\n';
}

function normalizeWorkRow(group, candidate) {
    if (!candidate || typeof candidate !== 'object') throw Error('Invalid workspace record.');
    const row = {};
    for (const [key, , type, limit] of workLibrary[group].fields) {
        const raw = candidate[key];
        if (type === 'number') {
            if (raw === '' || raw == null) row[key] = '';
            else if (!/^-?\d+$/.test(String(raw)) || Math.abs(Number(raw)) > limit ||
                (Number(raw) < 0 && !['current', 'target'].includes(key))) throw Error('A number is outside its allowed range.');
            else row[key] = String(Number(raw));
        } else if (type === 'select') {
            row[key] = limit.includes(raw) ? raw : limit[0];
        } else {
            row[key] = typeof raw === 'string' ? raw.trim().slice(0, limit) : '';
        }
    }
    if (!row.name) throw Error('Enter a name.');
    if (group === 'recipes') {
        row.ingredients = Array.isArray(candidate.ingredients) ? normalizeMaterials(candidate.ingredients) : parseMaterials(row.materials);
        row.materials = materialText(row.ingredients);
        row.blueprintId = workspaceRef(candidate.blueprintId);
        row.unresolved = Array.isArray(candidate.unresolved) ? candidate.unresolved.slice(0, 100).map(name => workspaceText(name)).filter(Boolean) : [];
        if (!workNumber(row.quantity) || (!row.ingredients.length && !row.unresolved.length)) throw Error('Enter a craft quantity and at least one ingredient or an unresolved group.');
    }
    if (group === 'plans') {
        const tasks = [...new Set(workLines(row.tasks))];
        row.tasks = tasks.join('\n');
        row.done = tasks.filter(task => Array.isArray(candidate.done) && candidate.done.includes(task));
        row.stops = planStops(candidate);
        row.shipId = workspaceRef(candidate.shipId);
        row.trade = normalizeTradeSnapshot(candidate.trade);
        row.missionId = workspaceRef(candidate.missionId);
    }
    if (group === 'fleet') row.snapshot = normalizeFleetSnapshot(candidate.snapshot);
    if (group === 'standings') {
        row.factionId = workspaceRef(candidate.factionId);
        row.missionId = workspaceRef(candidate.missionId);
        const history = Array.isArray(candidate.credits) ? candidate.credits.slice(-500) : [];
        const credits = new Map();
        for (const credit of history) {
            const id = workspaceRef(credit?.id);
            const points = workspaceEstimate(credit?.points, 1e9);
            const at = workspaceEstimate(credit?.at, 1e15);
            if (id && points && at) credits.set(id, {id,points,at,missionId:workspaceRef(credit.missionId),label:workspaceText(credit.label)});
        }
        row.credits = [...credits.values()];
    }
    return row;
}

function readWorkspaceBackup(backup) {
    if (backup?.format !== 'verse-command-workspace' || ![1, workspaceVersion].includes(backup.version) || !backup.data) {
        throw Error('Choose a supported Verse Command workspace export.');
    }
    const incoming = {};
    for (const group of workspaceGroups) {
        const records = backup.data[group];
        if (!Array.isArray(records) || records.length > 500) throw Error('Workspace has invalid or oversized lists.');
        const ids = new Set();
        incoming[group] = records.map(raw => {
            if (typeof raw?.id !== 'string' || !/^[\w-]{1,100}$/.test(raw.id) || ids.has(raw.id)) throw Error('Invalid or duplicate workspace record ID.');
            ids.add(raw.id);
            return {...normalizeWorkRow(group, raw), id:raw.id};
        });
    }
    if (typeof backup.data.inventory === 'string' || Array.isArray(backup.data.inventoryLots)) {
        incoming.inventoryLots = Array.isArray(backup.data.inventoryLots) ? normalizeMaterials(backup.data.inventoryLots)
            : parseMaterials(backup.data.inventory);
    }
    incoming.comparisons = normalizeComparisons(backup.data.comparisons);
    return incoming;
}

function reviewWorkspaceMerge(incoming, data, choices = {}, selected = null) {
    const next = {...data};
    const conflicts = [];
    let additions = 0;
    function resolve(key, label, local, incoming) {
        if (workspaceSameRecord(local, incoming)) return local;
        conflicts.push({key, label, local, incoming});
        return choices[key] === 'incoming' ? incoming : local;
    }
    for (const group of workspaceGroups) {
        const records = new Map(data[group].map(row=>[row.id,row]));
        for (const candidate of incoming[group]) {
            const local = records.get(candidate.id);
            if (!local) additions++;
            records.set(candidate.id, local
                ? resolve(group + ':' + candidate.id, workLibrary[group].label + ' · ' + candidate.name,
                    {...normalizeWorkRow(group, local), id:local.id}, candidate)
                : candidate);
        }
        if (records.size > 500) throw Error('A workspace list would exceed 500 entries.');
        next[group] = [...records.values()];
    }
    if (incoming.inventoryLots) {
        next.inventoryLots = data.inventoryLots.length
            ? resolve('inventory', 'Materials on hand', data.inventoryLots, incoming.inventoryLots) : incoming.inventoryLots;
        next.inventory = workspaceSameRecord(next.inventoryLots, data.inventoryLots) ? data.inventory : materialText(next.inventoryLots);
    }
    const snapshots = new Map(data.comparisons.map(ship=>[ship.key,ship]));
    for (const ship of incoming.comparisons) {
        const local = snapshots.get(ship.key);
        if (!local) additions++;
        snapshots.set(ship.key, local ? resolve('comparison:' + ship.key, 'Ship comparison · ' + ship.name + ' · ' + ship.build, local, ship) : ship);
    }
    const comparisons = [...snapshots.values()];
    next.comparisons = comparisons.length > 4 && selected ? comparisons.filter(ship=>selected.has(ship.key)) : comparisons;
    return {next, conflicts, additions, comparisons};
}

async function loadWorkTradeCatalogs(buttonElement) {
    if (workTradeCatalogPending) return;
    workTradeCatalogPending = true;
    buttonElement.disabled = true;
    buttonElement.textContent = 'Loading IDs…';
    try {
        const [terminalResponse, commodityResponse] = await Promise.all([
            api('economy', {kind:'terminals'}), api('economy', {kind:'commodities'})
        ]);
        const options = rows => rows.filter(row => row.id && (row.name || row.displayname)).map(row => ({id:row.id, name:row.displayname || row.name}));
        const terminals = options(listData(terminalResponse));
        const commodities = options(listData(commodityResponse));
        workTradeCatalogs = {
            terminals, commodities,
            message: terminals.length || commodities.length ? `${terminals.length} terminals and ${commodities.length} commodities loaded. Choose a suggestion or enter an ID.`
                : terminalResponse.error || commodityResponse.error || 'No IDs returned.'
        };
        const bulkForm = $('tradeForm');
        if (bulkForm) {
            for (const id of ['bulkTradeOrigins', 'bulkTradeDestinations']) $(id).outerHTML = tradeDatalist(id, terminals);
            $('tradeCatalogMessage').textContent = workTradeCatalogs.message;
        }
        const form = document.querySelector('[data-work-form="trade"]');
        if (form && !workTradePending) {
            const values = Object.fromEntries(new FormData(form));
            const sameQuery = ['origin', 'destination', 'commodity'].every(key => (workTrade?.values[key] || '') === values[key]);
            workTrade = {values, response:sameQuery ? workTrade?.response : null};
        }
    } finally {
        workTradeCatalogPending = false;
        buttonElement.disabled = false;
        buttonElement.textContent = route === 'trade' ? 'Load terminals' : 'Load terminals and commodities';
        if (route === 'operations' && workTab() === 'trade') render();
    }
}

async function onWorkSubmit(event) {
    const form = event.target;
    const group = form.dataset.workEditor;
    const type = form.dataset.workForm;
    if (!group && !type) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const data = workData();
    try {
        if (group) {
            const existing = data[group].find(row => row.id === form.dataset.id);
            if (!existing && data[group].length >= 500) throw Error('This workspace list has reached 500 entries.');
            const original = existing || (workDraft?.group === group ? workDraft.values : {});
            const candidate = {...original, ...values};
            if (group === 'plans') {
                candidate.stops = [...form.querySelectorAll('[data-waypoint-id]')].map(field => {
                    const name = field.querySelector('[name=stopName]').value.trim();
                    const minutes = field.querySelector('[name=stopMinutes]').value;
                    const fuel = field.querySelector('[name=stopFuel]').value;
                    const refuel = field.querySelector('[name=stopRefuel]').checked;
                    if (!name && (minutes || fuel || refuel)) throw Error('Enter a name for each waypoint with estimates or refuelling.');
                    return {id:field.dataset.waypointId, name,
                        terminalId:name === field.dataset.originalName ? field.dataset.terminalId : '',
                        minutes, fuel, refuel};
                });
                candidate.shipId = values.fleetId || '';
            }
            if (group === 'fleet' && original.snapshot) {
                const equipment = new FormData(form).getAll('slotEquipment');
                candidate.snapshot = {...original.snapshot, slots:original.snapshot.slots.map((slot,index)=>({...slot,selected:equipment[index]}))};
            }
            if (group === 'recipes') {
                const previous = recipeIngredients(original);
                candidate.ingredients = values.materials === materialText(previous) ? previous
                    : preserveMaterialIds(parseMaterials(values.materials), previous);
                if (values.resolveIngredients) candidate.unresolved = [];
            }
            const row = {...normalizeWorkRow(group, candidate), id:existing?.id || workId()};
            data[group] = existing ? data[group].map(item => item.id === row.id ? row : item) : [...data[group], row];
            if (!saveWork(data)) return;
            workEdit = null;
            workDraft = null;
            toast('Saved to workspace');
        }
        if (type === 'atlas') workAtlasFilter = values.query.trim();
        if (type === 'reference') workReferenceFilter = values.query.trim();
        if (type === 'inventory') {
            data.inventoryLots = preserveMaterialIds(parseMaterials(values.inventory), data.inventoryLots);
            data.inventory = materialText(data.inventoryLots);
            if (!saveWork(data)) return;
            toast('Inventory updated');
        }
        if (type === 'merge') {
            if (!workImport) return;
            if (!workspaceSameRecord(workImport.base, data)) {
                workImport = {...workImport, base:data, review:reviewWorkspaceMerge(workImport.incoming, data)};
                toast('Workspace changed. Review the latest conflicts before merging.');
                render();
                return;
            }
            const selected = new Set(new FormData(form).getAll('comparisonKey'));
            const merged = reviewWorkspaceMerge(workImport.incoming, data, values, selected);
            if (merged.next.comparisons.length > 4) throw Error('Choose at most four comparison snapshots.');
            if (!saveWork(merged.next)) return;
            workImport = null;
            toast('Workspace merged');
        }
        if (type === 'credit') {
            const standing = data.standings.find(item => item.id === form.dataset.id);
            if (!standing) throw Error('This reputation goal is unavailable.');
            if (standing.current === '' || standing.current == null) throw Error('Enter your current standing before recording credits.');
            const points = Number(values.points);
            if (!Number.isSafeInteger(points) || points < 1 || Number(standing.current) + points > 1e9) throw Error('The credit is outside its allowed range.');
            if ((standing.credits || []).length >= 500) throw Error('This goal has reached 500 credits. Export the workspace before starting a new goal.');
            standing.current = String(Number(standing.current) + points);
            standing.credits = [...(standing.credits || []), {
                id:workId(), points, at:Date.now(), missionId:standing.missionId || '', label:workspaceText(values.label) || 'Completed contract'
            }];
            if (!saveWork(data)) return;
        }
        if (type === 'trade') {
            if (workTradePending) return;
            const origin = resolveTradeOption(values.origin, workTradeCatalogs?.terminals);
            const commodity = resolveTradeOption(values.commodity, workTradeCatalogs?.commodities);
            const destination = resolveTradeOption(values.destination, workTradeCatalogs?.terminals);
            if ((values.origin.trim() && !origin) || (values.commodity.trim() && !commodity) || (values.destination.trim() && !destination)) {
                throw Error('Choose a catalog suggestion or enter the numeric ID for each filled field.');
            }
            if (!origin && !commodity) throw Error('Choose an origin terminal or commodity.');
            workTradePending = true;
            workTrade = {values};
            render();
            try {
                workTrade.response = await api('economy', {
                    kind:'commodities_routes', ...(origin && {id_terminal_origin:origin}),
                    ...(destination && {id_terminal_destination:destination}), ...(commodity && {id_commodity:commodity})
                });
            } finally {
                workTradePending = false;
            }
            if (route !== 'operations' || workTab() !== 'trade') return;
        }
        if (type === 'organizations') {
            if (workOrgsPending) return;
            workOrgsPending = true;
            workOrgs = {values};
            render();
            try {
                workOrgs.response = await api('organizations', {...values, languages:values.languages.toLowerCase()});
            } finally {
                workOrgsPending = false;
            }
            if (route !== 'operations' || workTab() !== 'community') return;
        }
        render();
    } catch (error) {
        toast(error.message);
    }
}

function onWorkClick(event) {
    const buttonElement = event.target.closest('[data-work-action]');
    if (!buttonElement) return;
    const {workAction:action, group, id} = buttonElement.dataset;
    const data = workData();
    const row = data[group]?.find(item => item.id === id);
    const form = buttonElement.closest('form');
    if (action === 'backup') {
        download('verse-command-workspace.json', JSON.stringify({format:'verse-command-workspace', version:workspaceVersion, data}, null, 2), 'application/json');
    } else if (action === 'cancel-import') {
        workImport = null;
        render();
    } else if (action === 'brief' && row) {
        download('verse-flight-brief.md', briefText(row), 'text/markdown');
    } else if (action === 'template') {
        const tasks = [...new Set([...workLines(form.elements.tasks.value), ...flightChecklists[form.elements.activity.value]])];
        form.elements.tasks.value = tasks.join('\n');
        if (!form.elements.name.value) form.elements.name.value = form.elements.activity.value + (form.elements.location.value ? ' from ' + form.elements.location.value : '');
        toast('Activity checklist added');
    } else if (action === 'use-ship') {
        const selection = form.elements.fleetId;
        const ship = data.fleet.find(item => item.id === selection?.value) ||
            data.fleet.find(item => item.name.toLowerCase() === form.elements.ship.value.trim().toLowerCase());
        if (!ship) return toast('Pick a saved fleet ship by name.');
        form.elements.ship.value = ship.name;
        if (selection) selection.value = ship.id;
        if (!form.elements.location.value) form.elements.location.value = ship.location;
        if (!form.elements.build.value) form.elements.build.value = ship.build;
        const equipment = [...workLines(ship.loadout), ...(ship.snapshot?.slots || []).flatMap(slot => {
            const item = slot.selected || slot.installed;
            return item ? [slot.name + ' · ' + item] : [];
        })];
        form.elements.notes.value = [...new Set([...workLines(form.elements.notes.value), ...equipment])].join('\n').slice(0, 2400);
        toast('Fleet details added to plan');
    } else if (action === 'plan-ship' && row) {
        planDraft({name:'Flight in ' + row.name, ship:row.name, shipId:row.id, location:row.location, build:row.build || version, notes:row.loadout});
    } else if (action === 'add-waypoint') {
        const editor = form.querySelector('[data-work-waypoints]');
        if (editor.children.length < 100) editor.insertAdjacentHTML('beforeend', waypointRow());
        else toast('A plan can contain up to 100 waypoints.');
    } else if (action === 'remove-waypoint') {
        buttonElement.closest('[data-waypoint-id]')?.remove();
    } else if (action === 'append-place') {
        const plan = data.plans.find(item => item.id === $('atlasPlanTarget')?.value);
        if (!plan) return;
        const stops = planStops(plan);
        if (stops.length >= 100) return toast('A plan can contain up to 100 waypoints.');
        plan.stops = [...stops, {id:workId(),name:id}];
        if (saveWork(data)) toast('Waypoint added to ' + plan.name);
    } else if (action === 'plan-place') {
        const place = atlasPlaces.find(entry => entry[1] === id);
        if (place) planDraft({location:place[1], name:'Flight from ' + place[1], waypoints:[place[1], place[5]].filter(Boolean).join('\n'), tasks:flightChecklists['First flight'].join('\n'), notes:place[4]});
    } else if (action === 'plan-trade') {
        const result = workTradeRows[Number(id)];
        if (!result) return;
        const {row:report, metric} = result;
        haulingDraft({
            source:'UEX route report', state:workTrade.response?.state,
            commodity:report.commodity_name, commodityId:report.id_commodity,
            origin:report.origin_terminal_name, originId:report.id_terminal_origin,
            destination:report.destination_terminal_name, destinationId:report.id_terminal_destination,
            originBuild:report.game_version_origin, destinationBuild:report.game_version_destination,
            reportedAt:report.date_added, quantity:metric.volume, investment:metric.cost,
            fees:workNumber(workTrade.values.fees), profit:metric.profit, containerScu:metric.containerScu, shipFit:metric.shipFit
        }, workTrade.values);
    } else if (action === 'plan-bulk-trade') {
        const result = workBulkTradeRows[Number(id)];
        if (result) haulingDraft(result, workBulkTradeValues);
    } else if (action === 'trade-catalogs') {
        void loadWorkTradeCatalogs(buttonElement);
    } else if (action === 'jump') {
        $(id)?.scrollIntoView({block:'start'});
    } else if (action === 'edit' && row) {
        workDraft = null;
        workEdit = {group, id};
        render();
        $('editor-' + group)?.querySelector('input')?.focus();
    } else if (action === 'cancel') {
        workDraft = null;
        workEdit = null;
        render();
    } else if (row && ['remove', 'finish'].includes(action)) {
        if (action === 'remove') {
            if (!window.confirm('Remove “' + row.name + '” from this workspace?')) return;
            data[group] = data[group].filter(item => item.id !== id);
            if (workEdit?.id === id) workEdit = null;
        }
        if (action === 'finish') row.status = 'Complete';
        if (saveWork(data)) render();
    }
}

async function onWorkChange(event) {
    const input = event.target;
    const data = workData();
    if (input.dataset.workFleetPicker !== undefined || (input.name === 'includeExternal' && input.form?.id !== 'tradeForm')) {
        const form = input.form;
        const ship = data.fleet.find(row => row.id === form.elements.fleetId?.value);
        if (ship && form.elements.ship) form.elements.ship.value = ship.name;
        if (form.elements.capacity) {
            const external = form.elements.includeExternal?.checked;
            const config = tradeGridConfiguration(ship, external);
            if (config.capacity != null) form.elements.capacity.value = config.capacity;
            form.querySelector('[data-trade-ship-summary]').textContent = tradeShipSummary(ship, external);
        }
    }
    if (input.name === 'ship' && input.form?.elements.fleetId) {
        const ship = data.fleet.find(row => row.id === input.form.elements.fleetId.value);
        if (ship && ship.name.toLowerCase() !== input.value.trim().toLowerCase()) input.form.elements.fleetId.value = '';
    }
    if (input.dataset.workImport !== undefined) {
        const file = input.files?.[0];
        if (!file) return;
        try {
            if (file.size > 8 * 1024 * 1024) throw Error('Workspace files must be 8 MiB or smaller.');
            const incoming = readWorkspaceBackup(JSON.parse(await file.text()));
            const base = workData();
            workImport = {incoming, base, review:reviewWorkspaceMerge(incoming, base)};
            if (route === 'operations' && workTab() === 'session') render();
        } catch (error) {
            toast(error.message);
        } finally {
            input.value = '';
        }
    }
    if (input.dataset.workCheck) {
        const plan = data.plans.find(row => row.id === input.dataset.workCheck);
        const task = plan && workLines(plan.tasks)[Number(input.dataset.index)];
        if (!task) return;
        const completed = new Set(plan.done || []);
        if (input.checked) completed.add(task);
        else completed.delete(task);
        plan.done = [...completed];
        if (saveWork(data)) {
            const heading = input.closest('article').querySelector('h4:last-of-type');
            if (heading) heading.textContent = `Checklist · ${completed.size}/${workLines(plan.tasks).length}`;
        } else input.checked = !input.checked;
    }
}

function initOperations() {
    $('content').addEventListener('submit', onWorkSubmit);
    $('content').addEventListener('click', onWorkClick);
    $('content').addEventListener('change', onWorkChange);
}
