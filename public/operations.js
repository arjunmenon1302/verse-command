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
            ['materials', 'Ingredients per craft (material | amount)', 'textarea', 2400], ['build', 'Game build', 'text', 100],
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
let workAtlasFilter = '';
let workReferenceFilter = '';
let workOrgs = null;
let workOrgsPending = false;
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
    return {
        ...Object.fromEntries(Object.keys(workLibrary).map(key => [key, Array.isArray(stored[key]) ? stored[key] : []])),
        inventory: typeof stored.inventory === 'string' ? stored.inventory : ''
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
    const required = key === 'name' || key === 'materials' ? ' required' : '';
    let input;
    if (type === 'select') {
        input = `<select name="${key}">${limit.map(option => `<option${option === value ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
    } else if (type === 'textarea') {
        input = `<textarea name="${key}" maxlength="${limit}" rows="3"${required}>${esc(value)}</textarea>`;
    } else {
        const range = type === 'number' ? ` min="0" max="${limit}" step="1"` : ` maxlength="${limit}"`;
        input = `<input name="${key}" type="${type}" value="${esc(value)}"${range}${required}${options}>`;
    }
    return `<label class="field work-field${type === 'textarea' ? ' work-wide' : ''}">${esc(label)}${input}</label>`;
}

function workFields(group, values, data) {
    const fleetOptions = group === 'plans' ? `<datalist id="workFleetNames">${data.fleet.map(ship => `<option value="${esc(ship.name)}"></option>`).join('')}</datalist>` : '';
    const placeOptions = `<datalist id="workPlaceNames">${atlasPlaces.map(place => `<option value="${esc(place[1])}"></option>`).join('')}</datalist>`;
    return workLibrary[group].fields.map(field => {
        const options = field[0] === 'ship' ? ' list="workFleetNames"' : field[0] === 'location' ? ' list="workPlaceNames"' : '';
        return workField(field, values, options);
    }).join('') + fleetOptions + placeOptions;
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

function flightPath(value, availableMinutes) {
    const stops = workLines(value).map(line => {
        const [name, minutes, fuel] = line.split('|').map(part => part.trim());
        return {name, minutes:workNumber(minutes), fuel:workNumber(fuel), timed:Boolean(minutes), fueled:Boolean(fuel)};
    });
    if (!stops.length) return '';
    const minutes = stops.reduce((total, stop) => total + stop.minutes, 0);
    const fuel = stops.reduce((total, stop) => total + stop.fuel, 0);
    return `<h4>Flight path</h4><ol class="work-path">${stops.map(stop => `<li>${esc(stop.name)}
        ${stop.timed || stop.fueled ? `<small class="muted">${[stop.timed ? fmt(stop.minutes) + ' min' : '', stop.fueled ? fmt(stop.fuel) + '% fuel' : ''].filter(Boolean).join(' · ')}</small>` : ''}</li>`).join('')}</ol>
        ${stops.some(stop => stop.timed) ? `<p class="${availableMinutes && minutes > availableMinutes ? 'warn' : 'muted'}">Estimated travel · ${fmt(minutes)} min${availableMinutes ? ' / ' + fmt(availableMinutes) + ' min available' : ''}</p>` : ''}
        ${stops.some(stop => stop.fueled) ? `<p class="${fuel > 100 ? 'warn' : 'muted'}">Estimated fuel · ${fmt(fuel)}% of a tank before any refuel</p>` : ''}`;
}

function renderWorkPlans(data) {
    const cards = data.plans.map(plan => {
        const tasks = workLines(plan.tasks);
        const completed = new Set(plan.done || []);
        const count = tasks.filter(task => completed.has(task)).length;
        const crew = workLines(plan.crew);
        return workRecord('plans', plan, [plan.activity, plan.location, plan.ship, plan.minutes ? plan.minutes + ' min' : '', plan.build].filter(Boolean).join(' · '), `
            ${flightPath(plan.waypoints, workNumber(plan.minutes))}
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
        `<dl class="work-facts">${workFact('Cargo', ship.capacity ? ship.capacity + ' SCU' : '—')}</dl>
        ${workBullets(workLines(ship.loadout))}${ship.notes ? `<p class="work-notes">${esc(ship.notes)}</p>` : ''}`,
        workAction('plan-ship', 'Plan a flight', 'fleet', ship.id)));
    return title('Fleet & loadouts', 'Keep a private list of ships, locations and loadouts. Use game database records to seed your fleet.') +
        '<p class="work-notes"><a href="#database">Browse ships</a> · <a href="#compare">Compare selected ships</a></p>' +
        workEditor('fleet', data) + section('Your fleet') + workList(cards, 'No vehicles saved.');
}

function renderWorkAtlas() {
    const matches = atlasPlaces.filter(place => place.join(' ').toLowerCase().includes(workAtlasFilter.toLowerCase()));
    return title('Travel atlas', 'Look up major destinations and add stops to a flight plan.') +
        `<form class="filters" data-work-form="atlas"><label class="field">System, destination or service<input name="query" value="${esc(workAtlasFilter)}" maxlength="100"></label><button>Filter atlas</button><a href="#database?kind=locations">Search all game locations →</a></form>
        <div class="work-card-grid">${matches.map(([system, name, area, type, instructions, nearby]) => `<article class="panel">
            <span class="tag">${esc(system)} · ${esc(type)}</span><h3>${esc(name)}</h3><p class="meta">${esc(area)}</p>
            <p class="work-notes">${esc(instructions)}</p>${nearby ? `<p>Linked destination · ${esc(nearby)}</p>` : ''}
            <div class="actions">${workAction('plan-place', 'Plan from here', '', name)} <a href="#search?q=${encodeURIComponent(name)}">Find records →</a></div>
        </article>`).join('')}</div>${matches.length ? '' : '<p class="empty">No destinations matched.</p>'}
        <p class="work-notes muted">Curated major destinations. Confirm landing, fuel and intersystem connections on your in-game map. <a href="https://support.robertsspaceindustries.com/hc/en-us/articles/360008085873-Locations-in-Star-Citizen" target="_blank" rel="noopener">RSI location guide</a></p>`;
}

function parseMaterials(value, strict = true) {
    const amounts = new Map();
    for (const line of workLines(value)) {
        const parts = line.split('|').map(part => part.trim());
        const [name, raw] = parts;
        const amount = Number(raw);
        if (parts.length !== 2 || !name || !raw || !Number.isFinite(amount) || amount < 0 || amount > 1000000000) {
            if (strict) throw Error('Use one material per line in the form Material | amount.');
            continue;
        }
        const key = name.toLowerCase();
        const previous = amounts.get(key);
        amounts.set(key, {name: previous?.name || name, amount: (previous?.amount || 0) + amount});
    }
    return amounts;
}

function materialShoppingList(recipes, inventory) {
    const have = parseMaterials(inventory, false);
    const totals = new Map();
    for (const recipe of recipes) {
        for (const [key, ingredient] of parseMaterials(recipe.materials, false)) {
            const total = totals.get(key);
            totals.set(key, {name: total?.name || ingredient.name, required: (total?.required || 0) + ingredient.amount * workNumber(recipe.quantity)});
        }
    }
    return [...totals.entries()].map(([key, row]) => {
        const amount = have.get(key)?.amount || 0;
        return {...row, have: amount, missing: Math.max(0, row.required - amount)};
    }).sort((a, b) => Number(b.missing > 0) - Number(a.missing > 0) || a.name.localeCompare(b.name));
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
        [recipe.quantity + ' planned', recipe.build].filter(Boolean).join(' · '), workBullets(workLines(recipe.materials))));
    const shopping = materialShoppingList(data.recipes, data.inventory);
    return title('Industry operations', 'Track work orders, split earnings and turn crafting plans into a material shopping list.') +
        `<nav class="work-tabs" aria-label="Industry sections"><button data-work-action="jump" data-id="editor-jobs">Jobs</button><button data-work-action="jump" data-id="editor-recipes">Crafting</button></nav>
        ${workEditor('jobs', data)}${section('Work orders')}${workList(jobs, 'No industry jobs saved.')}
        ${section('Crafting queue')}${workEditor('recipes', data)}${workList(recipes, 'No recipes in the queue.')}
        <section class="panel work-block"><h2>Material shopping list</h2>
        <form data-work-form="inventory">${workField(['inventory', 'Materials on hand (material | amount)', 'textarea', 4000], data)}
            <button>Update inventory</button></form>
        ${shopping.length ? `<div class="table-wrap"><table><thead><tr><th>Material</th><th>Required</th><th>On hand</th><th>Missing</th></tr></thead><tbody>
            ${shopping.map(row => `<tr><th scope="row">${esc(row.name)}</th><td>${fmt(row.required)}</td><td>${fmt(row.have)}</td><td>${fmt(row.missing)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted work-notes">Add recipes to calculate total demand.</p>'}</section>`;
}

function renderReputation(data) {
    const cards = data.standings.map(row => {
        const remaining = Math.max(0, workNumber(row.target) - workNumber(row.current));
        const gain = workNumber(row.gain);
        const count = gain ? Math.ceil(remaining / gain) : null;
        const progress = workNumber(row.target) ? Math.min(100, workNumber(row.current) / workNumber(row.target) * 100) : 0;
        return workRecord('standings', row, [row.goal, row.build].filter(Boolean).join(' · '),
            `<progress value="${progress}" max="100" aria-label="${esc(row.name)} goal progress"></progress>
            <dl class="work-facts">${workFact('Current', fmt(row.current))}${workFact('Points remaining', fmt(remaining))}${workFact('Estimated contracts', count ?? '—')}</dl>
            ${row.notes ? `<p class="work-notes">${esc(row.notes)}</p>` : ''}`,
            gain ? workAction('credit', '+' + fmt(gain) + ' points', 'standings', row.id) : '');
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

function tradeMetric(route, limits) {
    const buy = Number(route.price_origin);
    const sell = Number(route.price_destination);
    if (!Number.isFinite(buy) || buy <= 0 || !Number.isFinite(sell) || sell <= 0) return null;

    const fees = workNumber(limits.fees);
    const capacity = workNumber(limits.capacity);
    const budget = workNumber(limits.budget);
    const caps = [route.scu_origin, route.scu_destination].map(value =>
        value == null || value === '' || !Number.isFinite(Number(value)) ? null : workNumber(value)
    );
    const volume = Math.floor(Math.min(capacity, Math.max(0, budget - fees) / buy, ...caps.filter(cap => cap !== null)));
    const cost = volume * buy;
    const profit = volume * (sell - buy) - fees;
    return {volume, cost, profit, buy, sell, roi: cost + fees > 0 ? profit / (cost + fees) * 100 : 0, hasLimits: caps.every(cap => cap !== null)};
}

function tradeInput(name, label, value, minimum = 0, maximum = 1000000000) {
    return `<label class="field">${esc(label)}<input type="number" name="${name}" min="${minimum}" max="${maximum}" step="1" value="${esc(value)}" required></label>`;
}

function tradeSelector(name, label, value, catalog, options) {
    return `<label class="field">${esc(label)}<input name="${name}" value="${esc(value)}" inputmode="numeric" pattern="[0-9]+" maxlength="10"${catalog ? ` list="${catalog}"` : ''}>
        ${catalog && options.length ? `<datalist id="${catalog}">${options.map(row => `<option value="${esc(row.id)}" label="${esc(row.name)}"></option>`).join('')}</datalist>` : ''}</label>`;
}

function tradeTable(response, values) {
    const results = listData(response).map(row => ({row, metric: tradeMetric(row, values)}))
        .filter(result => result.metric?.volume > 0)
        .sort((a, b) => b.metric.profit - a.metric.profit).slice(0, 30);
    workTradeRows = results;
    if (!response.data) return failure(response);
    if (!results.length) return '<p class="empty">No route in the returned data fits these inputs and reports.</p>';

    return `<div class="table-wrap"><table><thead><tr><th scope="col">Commodity / route</th><th scope="col">Load</th><th scope="col">Capital</th><th scope="col">Net</th><th scope="col">Distance</th><th scope="col">Report</th><th scope="col">Plan</th></tr></thead><tbody>
        ${results.map(({row, metric}, index) => `<tr><th scope="row"><strong>${esc(row.commodity_name || 'Commodity')}</strong><br>${esc(row.origin_terminal_name || 'Origin')} → ${esc(row.destination_terminal_name || 'Destination')}</th>
        <td>${fmt(metric.volume)} SCU${metric.hasLimits ? '' : '<br><small>Partial quantity data</small>'}</td>
        <td>${fmt(metric.cost)} aUEC<br><small>${fmt(metric.buy)} / SCU</small></td>
        <td class="${metric.profit < 0 ? 'warn' : 'ok'}">${fmt(metric.profit)} aUEC<br><small>${fmt(metric.roi)}% ROI</small></td>
        <td>${row.distance == null ? '—' : fmt(row.distance) + ' Gm'}</td>
        <td>${esc([row.game_version_origin, row.game_version_destination].filter(Boolean).join(' → ') || 'Build unreported')}<br><small>${esc(row.date_added ? date(row.date_added) : 'Date unreported')}</small></td>
        <td>${workAction('plan-trade', 'Use route', '', index)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderTradePlanner() {
    const values = workTrade?.values || {capacity: 32, budget: 50000, fees: 0};
    const terminals = workTradeCatalogs?.terminals || [];
    const commodities = workTradeCatalogs?.commodities || [];
    return title('Trade route planner', 'Rank UEX route reports by estimated net profit within your cargo and cash limits.') +
        `<section class="panel"><h2>Route inputs</h2>
        <div class="actions work-notes">${workAction('trade-catalogs', workTradeCatalogPending ? 'Loading IDs…' : 'Load terminal and commodity IDs')}
            <a href="#economy">Browse raw economy data</a></div>
        ${workTradeCatalogs?.message ? `<p class="muted">${esc(workTradeCatalogs.message)}</p>` : ''}
        <form class="work-form" data-work-form="trade">
            ${tradeSelector('origin', 'Origin terminal ID', values.origin, 'workTerminalIds', terminals)}
            ${tradeSelector('destination', 'Destination terminal ID (optional)', values.destination, '', [])}
            ${tradeSelector('commodity', 'Commodity ID', values.commodity, 'workCommodityIds', commodities)}
            ${tradeInput('capacity', 'Cargo capacity (SCU)', values.capacity, 1, 100000)}
            ${tradeInput('budget', 'Available capital (aUEC)', values.budget, 1)}
            ${tradeInput('fees', 'Estimated fees (aUEC)', values.fees)}
            <div class="work-wide"><p class="muted">Enter at least an origin or a commodity. Capital includes fees. Verify grid fit, prices, stock and demand at the terminals.</p>
            <button class="primary"${workTradePending ? ' disabled' : ''}>${workTradePending ? 'Loading routes…' : 'Rank routes'}</button></div>
        </form></section>
        ${workTrade?.response && !workTradePending ? `<section class="panel work-block"><h2>Estimated routes</h2>${state(workTrade.response)}${tradeTable(workTrade.response, values)}</section>` : ''}
        <p class="work-notes muted">Crowdsourced market data from <a href="https://uexcorp.space/api/documentation/id/get_commodities_routes/" target="_blank" rel="noopener">UEX</a>. Results are planning estimates.</p>`;
}

function workBackups() {
    return `<section class="panel work-block"><h2>Workspace backup</h2><p class="muted">Export your plans, fleet, jobs, recipes and reputation. Import merges records by ID.</p>
        <div class="actions">${workAction('backup', 'Export workspace')}
            <label class="field">Import workspace JSON<input type="file" accept=".json,application/json" data-work-import></label></div></section>`;
}

function renderOrgFinder() {
    const values = workOrgs?.values || {};
    const response = workOrgs?.response;
    const payload = dataObj(response);
    const rows = Array.isArray(payload) ? payload : payload?.organizations || payload?.results || payload?.orgs || [];
    const cards = Array.isArray(rows) ? rows.slice(0, 30).map(org => {
        const sid = org.sid || org.symbol || org.SID || org.slug;
        const url = /^[a-z0-9_-]{1,20}$/i.test(sid || '') ? 'https://robertsspaceindustries.com/en/orgs/' + encodeURIComponent(sid) : '';
        return `<article class="panel"><h3>${esc(org.name || sid || 'Organization')}</h3>
            ${catalogFacts([['Spectrum ID', sid], ['Language', catalogLabel(org.language || org.languages)],
                ['Commitment', catalogLabel(org.commitment)], ['Members', catalogAmount(org.memberCount ?? org.membersCount ?? org.members)]])}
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
    for (const [heading, value] of [['Flight path', plan.waypoints], ['Crew', plan.crew], ['Checklist', plan.tasks]]) {
        const items = workLines(value);
        if (!items.length) continue;
        lines.push('', '## ' + heading, ...items.map(item => heading === 'Checklist'
            ? '- [' + ((plan.done || []).includes(item) ? 'x' : ' ') + '] ' + item : '- ' + item));
    }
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
            else if (!/^\d+$/.test(String(raw)) || Number(raw) > limit) throw Error('A number is outside its allowed range.');
            else row[key] = String(Number(raw));
        } else if (type === 'select') {
            row[key] = limit.includes(raw) ? raw : limit[0];
        } else {
            row[key] = typeof raw === 'string' ? raw.trim().slice(0, limit) : '';
        }
    }
    if (!row.name) throw Error('Enter a name.');
    if (group === 'recipes') {
        if (!workNumber(row.quantity) || !parseMaterials(row.materials).size) throw Error('Enter a craft quantity and at least one ingredient.');
    }
    if (group === 'plans') {
        const tasks = [...new Set(workLines(row.tasks))];
        row.tasks = tasks.join('\n');
        row.done = tasks.filter(task => Array.isArray(candidate.done) && candidate.done.includes(task));
    }
    return row;
}

function importWorkData(backup, data) {
    if (backup?.format !== 'verse-command-workspace' || backup?.version !== 1 || !backup.data) throw Error('Choose a Verse Command workspace export.');
    const next = {...data};
    for (const group of Object.keys(workLibrary)) {
        if (!Array.isArray(backup.data[group]) || backup.data[group].length > 500) throw Error('Workspace has invalid or oversized lists.');
        const known = new Set(data[group].map(row => row.id));
        next[group] = [...data[group]];
        for (const raw of backup.data[group]) {
            if (typeof raw?.id !== 'string' || !/^[\w-]{1,100}$/.test(raw.id)) throw Error('Invalid workspace record ID.');
            if (known.has(raw.id)) continue;
            next[group].push({...normalizeWorkRow(group, raw), id: raw.id});
            known.add(raw.id);
        }
        if (next[group].length > 500) throw Error('A workspace list would exceed 500 entries.');
    }
    if (!data.inventory && typeof backup.data.inventory === 'string' && backup.data.inventory.length <= 4000) {
        parseMaterials(backup.data.inventory);
        next.inventory = backup.data.inventory;
    }
    return next;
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
            message: terminals.length || commodities.length ? `${terminals.length} terminals and ${commodities.length} commodities loaded. Type an ID or part of a name.`
                : terminalResponse.error || commodityResponse.error || 'No IDs returned.'
        };
        const form = document.querySelector('[data-work-form="trade"]');
        if (form && !workTradePending) {
            const values = Object.fromEntries(new FormData(form));
            const sameQuery = ['origin', 'destination', 'commodity'].every(key => (workTrade?.values[key] || '') === values[key]);
            workTrade = {values, response:sameQuery ? workTrade?.response : null};
        }
    } finally {
        workTradeCatalogPending = false;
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
            const row = {...normalizeWorkRow(group, {...existing, ...values}), id:existing?.id || workId()};
            data[group] = existing ? data[group].map(item => item.id === row.id ? row : item) : [...data[group], row];
            if (!saveWork(data)) return;
            workEdit = null;
            workDraft = null;
            toast('Saved to workspace');
        }
        if (type === 'atlas') workAtlasFilter = values.query.trim();
        if (type === 'reference') workReferenceFilter = values.query.trim();
        if (type === 'inventory') {
            parseMaterials(values.inventory);
            data.inventory = values.inventory;
            if (!saveWork(data)) return;
            toast('Inventory updated');
        }
        if (type === 'trade') {
            if (workTradePending) return;
            const cleanId = id => id && Number(id) > 0 ? String(Number(id)) : '';
            const origin = cleanId(values.origin), commodity = cleanId(values.commodity), destination = cleanId(values.destination);
            if (!origin && !commodity) throw Error('Enter an origin terminal ID or commodity ID.');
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
        download('verse-command-workspace.json', JSON.stringify({format:'verse-command-workspace', version:1, data}, null, 2), 'application/json');
    } else if (action === 'brief' && row) {
        download('verse-flight-brief.md', briefText(row), 'text/markdown');
    } else if (action === 'template') {
        const tasks = [...new Set([...workLines(form.elements.tasks.value), ...flightChecklists[form.elements.activity.value]])];
        form.elements.tasks.value = tasks.join('\n');
        if (!form.elements.name.value) form.elements.name.value = form.elements.activity.value + (form.elements.location.value ? ' from ' + form.elements.location.value : '');
        toast('Activity checklist added');
    } else if (action === 'use-ship') {
        const ship = data.fleet.find(item => item.name.toLowerCase() === form.elements.ship.value.trim().toLowerCase());
        if (!ship) return toast('Pick a saved fleet ship by name.');
        if (!form.elements.location.value) form.elements.location.value = ship.location;
        if (!form.elements.build.value) form.elements.build.value = ship.build;
        const equipment = workLines(ship.loadout);
        form.elements.notes.value = [...new Set([...workLines(form.elements.notes.value), ...equipment])].join('\n').slice(0, 2400);
        toast('Fleet details added to plan');
    } else if (action === 'plan-ship' && row) {
        planDraft({name:'Flight in ' + row.name, ship:row.name, location:row.location, build:row.build || version, notes:row.loadout});
    } else if (action === 'plan-place') {
        const place = atlasPlaces.find(entry => entry[1] === id);
        if (place) planDraft({location:place[1], name:'Flight from ' + place[1], waypoints:[place[1], place[5]].filter(Boolean).join('\n'), tasks:flightChecklists['First flight'].join('\n'), notes:place[4]});
    } else if (action === 'plan-trade') {
        const result = workTradeRows[Number(id)];
        if (!result) return;
        const {row:trade, metric} = result;
        const origin = trade.origin_terminal_name || 'Confirm origin';
        const destination = trade.destination_terminal_name || 'Confirm destination';
        planDraft({name:'Haul ' + (trade.commodity_name || 'cargo'), location:origin, activity:'Hauling',
            waypoints:[origin, destination].join('\n'), tasks:flightChecklists.Hauling.join('\n'),
            notes:`UEX estimate · ${fmt(metric.volume)} SCU · ${fmt(metric.cost)} aUEC capital · ${fmt(metric.profit)} aUEC net. Confirm terminal quantities and build in game.`});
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
    } else if (row && ['remove', 'finish', 'credit'].includes(action)) {
        if (action === 'remove') {
            if (!window.confirm('Remove “' + row.name + '” from this workspace?')) return;
            data[group] = data[group].filter(item => item.id !== id);
            if (workEdit?.id === id) workEdit = null;
        }
        if (action === 'finish') row.status = 'Complete';
        if (action === 'credit') row.current = String(Math.min(1000000000, workNumber(row.current) + workNumber(row.gain)));
        if (saveWork(data)) render();
    }
}

async function onWorkChange(event) {
    const input = event.target;
    const data = workData();
    if (input.dataset.workImport !== undefined) {
        const file = input.files?.[0];
        if (!file) return;
        try {
            if (file.size > 4 * 1024 * 1024) throw Error('Workspace files must be 4 MiB or smaller.');
            const restored = importWorkData(JSON.parse(await file.text()), workData());
            if (saveWork(restored)) {
                toast('Workspace merged');
                if (route === 'operations' && workTab() === 'session') render();
            }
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
