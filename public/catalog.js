'use strict';

let openCatalog = null;
let catalogItem = null;
let compareBuilds = null;
let compareChangedOnly = false;
let comparePending = false;

function catalogRecord(raw) {
    return raw?.resource || raw?.attributes || raw || {};
}

function catalogLabel(value) {
    if (typeof value === 'string') return strip(value);
    if (Array.isArray(value)) return value.map(catalogLabel).filter(Boolean).join(', ');
    return value?.display_name || value?.name || value?.label || value?.title || '';
}

function catalogAmount(value, suffix = '') {
    return value != null && value !== '' && Number.isFinite(Number(value)) ? fmt(value) + suffix : '';
}

function catalogRange(min, max, suffix = '') {
    const left = catalogAmount(min);
    const right = catalogAmount(max);
    if (!left && !right) return '';
    return (left && right && left !== right ? left + '–' + right : left || right) + suffix;
}

function catalogBool(value) {
    return value == null ? '' : value ? 'Yes' : 'No';
}

function catalogBuild(row, fallback = version) {
    return catalogLabel(row.version || row.game_version) || fallback || 'Provider default';
}

function catalogDescription(row, entry) {
    const text = row.game_description || row.description || row.content || entry.summary;
    if (typeof text === 'string') return strip(text);
    return strip(text?.en_EN || text?.en_US || text?.en || '');
}

function catalogFacts(pairs) {
    const visible = pairs.filter(([, value]) => value != null && value !== '');
    return visible.length ? `<dl class="work-facts">${visible.map(([label, value]) => workFact(label, value)).join('')}</dl>` : '';
}

function catalogLink(url, label, internal = false) {
    const href = internal ? url : safe(url);
    return href ? `<a href="${esc(href)}"${internal ? '' : ' target="_blank" rel="noopener"'}>${esc(label)}</a>` : '';
}

const vehicleFacts = [
    ['Manufacturer', row => catalogLabel(row.manufacturer)],
    ['Role', row => catalogLabel(row.role || row.career)],
    ['Production', row => catalogLabel(row.production_status)],
    ['Crew', row => catalogRange(row.crew?.min, row.crew?.max)],
    ['Cargo', row => catalogAmount(row.cargo_capacity, ' SCU')],
    ['Ore', row => catalogAmount(row.ore_capacity, ' SCU')],
    ['SCM speed', row => catalogAmount(row.speed?.scm, ' m/s')],
    ['Maximum speed', row => catalogAmount(row.speed?.max, ' m/s')],
    ['Quantum range', row => row.quantum?.quantum_range == null ? '' : catalogAmount(row.quantum.quantum_range / 1e9, ' Gm')],
    ['Shield HP', row => catalogAmount(row.shield_hp)],
    ['Claim time', row => catalogAmount(row.insurance?.claim_time, ' min')],
    ['Expedite cost', row => catalogAmount(row.insurance?.expedite_cost, ' aUEC')]
];

function vehicleSummary(row) {
    return Object.fromEntries(vehicleFacts.map(([label, readValue]) => [label, readValue(row)]));
}

function vehiclePrices(row) {
    const prices = row.uex_prices || {};
    return [
        ...(Array.isArray(prices.purchase) ? prices.purchase : []).map(price => ({...price, mode:'Buy', amount:price.price_buy})),
        ...(Array.isArray(prices.rental) ? prices.rental : []).map(price => ({...price, mode:'Rent', amount:price.price_rent}))
    ].filter(price => price.amount != null).sort((left, right) => left.mode.localeCompare(right.mode) || left.amount - right.amount);
}

function storeTable(prices) {
    if (!prices.length) return '<p class="muted">No terminal reports were attached to this record.</p>';
    return `<div class="table-wrap"><table><thead><tr><th scope="col">Terminal</th><th scope="col">Offer</th><th scope="col">Build & report date</th><th scope="col">Plan</th></tr></thead><tbody>
        ${prices.slice(0, 30).map((price, index) => `<tr><th scope="row">${catalogLink(price.uex_link, price.terminal_name || 'Terminal') || esc(price.terminal_name || 'Terminal')}<br><small>${esc(catalogLabel(price.starmap_location))}</small></th>
        <td>${esc(price.mode)} · ${fmt(price.amount)} aUEC</td>
        <td>${esc(price.game_version || 'Unreported')}<br><small>${esc(date(price.date_updated))}</small></td>
        <td><button type="button" data-catalog-action="store" data-index="${index}">Plan stop</button></td></tr>`).join('')}
    </tbody></table></div><p class="muted work-notes">Community reports supplied with the Wiki record. Verify price and availability in game.</p>`;
}


function vehiclePorts(row) {
    const output = [];
    const visit = (ports, parent = '', depth = 0) => {
        if (!Array.isArray(ports) || depth > 10 || output.length >= 400) return;
        for (const [index, port] of ports.entries()) {
            if (!port || output.length >= 400) continue;
            const path = parent + '/' + index + ':' + workspaceRef(port.port_id || port.name);
            if (port.editable) output.push({...port, slotPath:path});
            visit(port.ports || port.children || port.equipped_item?.ports, path, depth + 1);
        }
    };
    visit(row.ports);
    return output;
}

function installedEquipment(port) {
    const name = catalogLabel(port.equipped_item);
    return /placeholder/i.test(name) ? '' : name;
}

function vehicleCargoGrids(row) {
    return Array.isArray(row.cargo_grids) ? row.cargo_grids.filter(Boolean).map(grid => ({
        length:grid.length, width:grid.width, height:grid.height, scu:grid.scu,
        maxBox:grid.max_scu_box, external:!!grid.external
    })) : [];
}

function captureFleetSnapshot(entry, row, build, offers) {
    return normalizeFleetSnapshot({
        id:entry.id, build,
        slots:vehiclePorts(row).map(port => ({
            id:port.slotPath, name:port.name || port.type, type:port.type, installed:installedEquipment(port),
            min:port.sizes?.min, max:port.sizes?.max,
            compatible:Array.isArray(port.compatible_types) ? port.compatible_types.filter(Boolean).map(entry=>({type:entry.type,subtypes:entry.sub_types})) : []
        })),
        grids:vehicleCargoGrids(row),
        offers:offers.map(offer=>({terminal:offer.terminal_name,mode:offer.mode,build:offer.game_version,date:offer.date_updated,amount:offer.amount}))
    });
}


function itemSlotFit(item, slot, build) {
    const size = workspaceEstimate(item.size);
    const min = workspaceEstimate(slot.sizes?.min);
    const max = workspaceEstimate(slot.sizes?.max);
    if (item.build && build && item.build !== build && ![item.build, build].includes('Provider default')) return 'Different builds';
    if (!item.type || [size, min, max].some(value=>value == null)) return 'Unknown';
    if (size < min || size > max) return 'No match';
    const normalize = value => String(value || '').toLowerCase();
    const types = Array.isArray(slot.compatible_types) && slot.compatible_types.length ? slot.compatible_types : [{type:slot.type}];
    const compatible = types.filter(entry => entry?.type && normalize(entry.type) === normalize(item.type));
    if (compatible.some(entry => !entry.sub_types?.length || entry.sub_types.some(subtype => normalize(subtype) === normalize(item.subtype)))) return 'Match';
    return !types.some(entry=>entry?.type) || (compatible.length && !item.subtype) ? 'Unknown' : 'No match';
}

function renderPorts(row) {
    const ports = vehiclePorts(row);
    if (!ports.length) return '';
    return `<details class="work-details"><summary>Editable components and slot sizes (${ports.length})</summary>
        ${catalogItem ? `<p>Checking size and type for <strong>${esc(catalogItem.name)}</strong>. Confirm actual fit in game.</p>` : '<p class="muted">Select an item from its record to check its size and type against these slots.</p>'}
        <div class="table-wrap"><table><thead><tr><th scope="col">Slot</th><th scope="col">Size</th><th scope="col">Installed</th>${catalogItem ? '<th scope="col">Size/type match</th>' : ''}</tr></thead>
        <tbody>${ports.map(port => `<tr><th scope="row">${esc(port.type || port.name || 'Slot')} <small>${esc(port.port_id || '')}</small></th>
        <td>${esc(catalogRange(port.sizes?.min, port.sizes?.max) || '—')}</td><td>${esc(installedEquipment(port) || '—')}</td>
        ${catalogItem ? `<td>${esc(itemSlotFit(catalogItem, port, catalogBuild(row)))}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>`;
}

function vehicleCargo(row) {
    const grids = Array.isArray(row.cargo_grids) ? row.cargo_grids : [];
    if (!grids.length) return '';
    return `<details class="work-details"><summary>Cargo grid layout (${grids.length})</summary>
        <div class="table-wrap"><table><thead><tr><th scope="col">Grid</th><th scope="col">Dimensions (m)</th><th scope="col">Capacity</th><th scope="col">Largest reported box</th></tr></thead>
        <tbody>${grids.map((grid, index) => `<tr><th scope="row">${index + 1}${grid.external ? ' · External' : ''}</th>
        <td>${esc([grid.length, grid.width, grid.height].map(value => catalogAmount(value) || '—').join(' × '))}</td>
        <td>${esc(catalogAmount(grid.scu, ' SCU') || '—')}</td><td>${esc(catalogAmount(grid.max_scu_box, ' SCU') || '—')}</td></tr>`).join('')}</tbody></table></div></details>`;
}

function blueprintIngredient(ingredient) {
    const bulk = ingredient.quantity_scu != null;
    const amount = bulk ? ingredient.quantity_scu : ingredient.quantity;
    if (!ingredient.name || amount == null || !Number.isFinite(Number(amount))) return null;
    return {id:ingredient.uuid || ingredient.resource_type_uuid || ingredient.item_uuid || '', name:ingredient.name, amount, unit:bulk ? 'SCU' : 'units', quality:ingredient.min_quality};
}

function blueprintOptions(row) {
    const groups = Array.isArray(row.requirement_groups) ? row.requirement_groups : [];
    if (!groups.length) return {groups:[], fallback:(Array.isArray(row.ingredients) ? row.ingredients : []).map(blueprintIngredient).filter(Boolean)};
    return {
        groups: groups.map(group => {
            const children = Array.isArray(group.children) ? group.children : [];
            const options = children.map(blueprintIngredient);
            const count = Number(group.required_count ?? 1);
            return {name:catalogLabel(group) || 'Ingredient group', count, options: options.filter(Boolean),
                manual:options.some(option => !option) || !Number.isInteger(count) || count < 1 || count > children.length};
        }),
        fallback:[]
    };
}

function blueprintPicker(row) {
    const options = blueprintOptions(row);
    const ingredientLabel = item => `${item.name} · ${fmt(item.amount)} ${item.unit}${item.quality == null ? '' : ' · quality ≥ ' + item.quality}`;
    const groups = options.groups.map((group, groupIndex) => `<div class="work-ingredient"><strong>${esc(group.name)}</strong>
        ${group.manual ? '<p class="muted">Review this requirement group in the provider record before planning.</p>'
        : group.count < group.options.length ? `<label class="field">Choose ${group.count}<select data-blueprint-group="${groupIndex}"${group.count > 1 ? ' multiple' : ''}>
            ${group.count === 1 ? '<option value="">Choose an ingredient</option>' : ''}${group.options.map((option, index) => `<option value="${index}">${esc(ingredientLabel(option))}</option>`).join('')}</select></label>`
        : workBullets(group.options.map(ingredientLabel))}</div>`).join('');
    const unlocks = Array.isArray(row.unlocking_missions) ? row.unlocking_missions : [];
    return catalogFacts([['Craft time', row.craft_time_label || catalogAmount(row.craft_time_seconds, ' seconds')], ['Available by default', catalogBool(row.is_available_by_default)]]) +
        (groups || options.fallback.length ? `<h3>Ingredients per craft</h3>${groups || workBullets(options.fallback.map(ingredientLabel))}` : '') +
        (unlocks.length ? `<details class="work-details"><summary>Unlocking missions (${unlocks.length})</summary><ul class="work-bullets">
            ${unlocks.slice(0, 50).map(mission => `<li>${catalogLink(mission.web_url, mission.title) || esc(mission.title)} ${catalogLink('#search?q=' + encodeURIComponent(mission.title), 'Find in app', true)}</li>`).join('')}</ul></details>` : '');
}

function missionRequirementLines(row) {
    const lines = [];
    for (const group of Array.isArray(row.prerequisite_groups) ? row.prerequisite_groups.slice(0, 30) : []) {
        const missions = catalogLabel(group.missions);
        const titles = Array.isArray(group.missions) ? group.missions.map(item=>catalogLabel(item)).filter(Boolean).join(', ') : missions;
        const required = catalogLabel(group.required_tags);
        const excluded = catalogLabel(group.excluded_tags);
        if (titles) lines.push((group.required_count == null ? 'Prerequisite contracts' : 'Complete ' + group.required_count + ' of') + ' · ' + titles);
        if (required) lines.push('Required tags · ' + required);
        if (excluded) lines.push('Excluded tags · ' + excluded);
    }
    const broker = row.broker_reputation_prerequisites;
    const wanted = catalogRange(broker?.min_wanted_level, broker?.max_wanted_level);
    if (wanted) lines.push('Broker wanted level · ' + wanted);
    const scoped = row.reputation_prerequisite;
    if (scoped && typeof scoped === 'object') {
        const label = catalogLabel(scoped.faction || scoped.standing || scoped.scope || scoped);
        const minimum = catalogAmount(scoped.min_reputation ?? scoped.minimum ?? scoped.amount);
        if (label || minimum) lines.push('Reputation prerequisite · ' + [label, minimum].filter(Boolean).join(' · '));
    } else if (catalogLabel(scoped)) lines.push('Reputation prerequisite · ' + catalogLabel(scoped));
    return lines;
}

function missionItemRewards(row) {
    const describe = item => {
        const name = catalogLabel(item.item || item.reward || item) || item.title || '';
        const count = catalogAmount(item.quantity ?? item.count ?? item.amount);
        return name ? [name, count].filter(Boolean).join(' × ') : '';
    };
    const list = Array.isArray(row.reward_items) ? row.reward_items.slice(0, 50).filter(Boolean).map(describe).filter(Boolean) : [];
    const groups = Array.isArray(row.reward_groups) ? row.reward_groups.slice(0, 30) : [];
    return list.concat(groups.filter(Boolean).flatMap(group=>{
        const items = group.items || group.rewards || group.children || [];
        const title = catalogLabel(group);
        const names = Array.isArray(items) ? items.slice(0, 30).filter(Boolean).map(describe).filter(Boolean) : [];
        return title || names.length ? [[title, names.join(', ')].filter(Boolean).join(' · ')] : [];
    }));
}

function missionDetails(row) {
    const faction = catalogLabel(row.faction);
    const ranks = row.faction?.reputation_ladder?.standings;
    return catalogFacts([
        ['Faction', faction], ['Giver', catalogLabel(row.mission_giver)], ['Type', catalogLabel(row.mission_type)],
        ['Reward', catalogRange(row.reward_min, row.reward_max, ' ' + (row.reward_currency || 'aUEC'))],
        ['Reputation change', catalogAmount(row.reputation_amount)], ['Minimum standing', row.min_standing_name || catalogLabel(row.min_standing)],
        ['Systems', catalogLabel(row.star_systems)], ['Legality', row.legality_label], ['Shareable', catalogBool(row.shareable)],
        ['Time limit', catalogAmount(row.time_to_complete_minutes, ' min')], ['Released flag', catalogBool(row.released)]
    ]) + (missionRequirementLines(row).length ? '<h3>Prerequisites</h3>' + workBullets(missionRequirementLines(row)) : '') +
        (missionItemRewards(row).length ? '<h3>Item rewards</h3>' + workBullets(missionItemRewards(row)) : '') +
        (Array.isArray(ranks) && ranks.length ? `<label class="field">Reputation target<select id="catalogRank"><option value="">Enter target manually</option>
        ${ranks.filter(rank => Number.isFinite(rank.min_reputation)).map(rank => `<option value="${esc(rank.min_reputation)}">${esc(rank.display_name || rank.name)} · ${fmt(rank.min_reputation)}</option>`).join('')}</select></label>` : '') +
        '<p class="muted work-notes">Extracted contract template. Current offers and prerequisites may vary in game.</p>';
}

function locationDetails(row) {
    const amenities = catalogLabel(row.amenities);
    return catalogFacts([
        ['System', catalogLabel(row.system)], ['Parent', catalogLabel(row.parent)], ['Type', catalogLabel(row.type)],
        ['Jurisdiction', catalogLabel(row.jurisdiction)], ['Affiliation', catalogLabel(row.affiliation)],
        ['Services', amenities], ['Regeneration', catalogLabel(row.respawn_location_type)],
        ['Quantum travel', catalogBool(row.quantum_travel)], ['Mission records', catalogAmount(row.mission_count)]
    ]);
}

function catalogActions(entry, row) {
    if (entry.kind === 'vehicles') return [
        ['compare', 'Add to comparison'], ['fleet', 'Add to fleet'], ['plan-vehicle', 'Plan a flight']
    ];
    if (entry.kind === 'blueprints') return [['recipe', 'Add to crafting queue']];
    if (entry.kind === 'missions') return [['plan-mission', 'Plan this contract'], ...(catalogLabel(row.faction) ? [['standing', 'Track faction goal']] : [])];
    if (entry.kind === 'locations') return [['plan-location', 'Plan a stop']];
    if (entry.kind === 'items') return [['plan-item', 'Plan shopping'], ...(row.type && row.size != null ? [['check-item', 'Select for slot matching']] : [])];
    return [];
}

function renderCatalogDetail(entry, response) {
    const row = catalogRecord(dataObj(response));
    const name = row.output_name || catalogLabel(row) || entry.title;
    const description = catalogDescription(row, entry);
    const build = catalogBuild(row);
    const url = row.web_url || entry.url;
    let sections = '';
    const actions = response.data ? catalogActions(entry, row) : [];
    let prices = [];
    if (response.data && entry.kind === 'vehicles') {
        prices = vehiclePrices(row);
        sections = catalogFacts(Object.entries(vehicleSummary(row))) + vehicleCargo(row) + renderPorts(row) +
            `<details class="work-details"><summary>Where to buy or rent (${prices.length})</summary>${storeTable(prices)}</details>`;
    }
    if (response.data && entry.kind === 'blueprints') sections = blueprintPicker(row);
    if (response.data && entry.kind === 'missions') sections = missionDetails(row);
    if (response.data && entry.kind === 'locations') sections = locationDetails(row);
    if (response.data && entry.kind === 'items') {
        const embedded = row.uex_prices?.purchase;
        prices = Array.isArray(embedded) ? embedded.filter(price => price.price_buy != null).map(price => ({...price,mode:'Buy',amount:price.price_buy})) : [];
        sections = catalogFacts([
            ['Type', row.type_label || row.type], ['Subtype', row.sub_type_label || row.sub_type], ['Size', catalogAmount(row.size)],
            ['Grade', row.grade], ['Class', row.class], ['Manufacturer', catalogLabel(row.manufacturer)], ['Mass', catalogAmount(row.mass, ' kg')]
        ]) + (prices.length ? `<details class="work-details"><summary>Where to buy (${prices.length})</summary>${storeTable(prices)}</details>` : '');
    }
    openCatalog = {entry, row, name, build, prices};
    return `<h2>${esc(name)}</h2><div class="actions">${state(response)}${response.data ? `<span class="tag">${esc(build)}</span>` : ''}</div>
        ${description ? `<p class="work-notes">${esc(description.slice(0, 4000))}</p>` : ''}${sections}
        ${actions.length ? `<div class="actions work-notes">${actions.map(([action, label]) => `<button type="button" data-catalog-action="${action}">${esc(label)}</button>`).join('')}</div>` : ''}
        ${response.data ? `<details class="work-details"><summary>Raw provider record</summary><pre>${esc(JSON.stringify(row, null, 2).slice(0, 90000))}</pre></details>` : failure(response)}
        ${catalogLink(url, 'Open provider record →')}`;
}


function readComparison() {
    return workData().comparisons;
}


function writeComparison(ships) {
    const data = workData();
    data.comparisons = normalizeComparisons(ships);
    return saveWork(data);
}

function addComparedShip(id, name, build, row) {
    const ships = readComparison();
    const key = id + '/' + build;
    if (ships.some(ship => ship.key === key)) {
        toast('This ship and build are already selected.');
        return false;
    }
    if (ships.length >= 4) {
        toast('Remove a ship before adding another.');
        return false;
    }
    return writeComparison([...ships, {id, key, name, build, facts:vehicleSummary(row)}]);
}

function renderShipComparison() {
    const ships = readComparison();
    const controls = '<div class="actions"><a class="work-action" href="#database?kind=vehicles">Browse ships</a>' + workLink('fleet', 'Your fleet') + '</div>';
    if (!ships.length) return title('Ship comparison', 'Select up to four ships from their game database record.') + controls +
        '<p class="empty work-block">No ships selected for comparison.</p>';
    const rows = vehicleFacts.map(([label]) => {
        const values = ships.map(ship => ship.facts?.[label] || '—');
        const changed = new Set(values).size > 1;
        return {label, values, changed};
    }).filter(row => !compareChangedOnly || ships.length < 2 || row.changed);
    const buildForm = ships.length < 4 ? `<section class="panel work-block"><h2>Compare across builds</h2>
        <form class="filters" id="compareBuildForm"><label class="field">Ship<select name="ship">
            ${ships.map((ship, index) => `<option value="${index}">${esc(ship.name)} · ${esc(ship.build)}</option>`).join('')}
        </select></label>
        <label class="field">Game build code<input name="build" list="compareBuildCodes" maxlength="100" required></label>
        <datalist id="compareBuildCodes">${(compareBuilds || []).map(build => `<option value="${esc(build)}"></option>`).join('')}</datalist>
        <button type="button" data-compare-builds>Load build codes</button><button class="primary"${comparePending ? ' disabled' : ''}>Add build</button></form></section>` : '';
    return title('Ship comparison', 'Compare extracted stats side by side. Each ship keeps its source build.') + controls + buildForm +
        (ships.length > 1 ? `<label class="check work-block"><input type="checkbox" data-compare-differences${compareChangedOnly ? ' checked' : ''}> Show differing fields only</label>` : '') +
        `<div class="panel work-block table-wrap"><table><thead><tr><th scope="col">Metric</th>
        ${ships.map(ship => `<th scope="col"><strong>${esc(ship.name)}</strong><br><small>${esc(ship.build)}</small><br><button data-remove-compared="${esc(ship.key)}" aria-label="Remove ${esc(ship.name)}">Remove</button></th>`).join('')}
        </tr></thead><tbody>${rows.map(({label, values, changed}) => `<tr><th scope="row">${esc(label)}</th>${values.map(value => `<td${changed ? ' class="work-difference"' : ''}>${esc(value)}</td>`).join('')}</tr>`).join('')}
        </tbody></table>${!rows.length ? '<p class="muted">No differences in the displayed fields.</p>' : ''}</div>`;
}

function queueBlueprint(row, name, build, id) {
    const options = blueprintOptions(row);
    const ingredients = [...options.fallback];
    for (const [index, group] of options.groups.entries()) {
        if (group.manual) continue;
        if (group.count === group.options.length) {
            ingredients.push(...group.options);
            continue;
        }
        const selected = $('detailBody').querySelector(`[data-blueprint-group="${index}"]`)?.selectedOptions || [];
        if (selected.length !== group.count || [...selected].some(option=>option.value === '')) return toast('Select the required number of ingredients for each group.');
        ingredients.push(...Array.from(selected, option => group.options[Number(option.value)]));
    }
    newWorkDraft('recipes', 'industry', {
        name, build, blueprintId:id, quantity:1, ingredients, materials:materialText(ingredients),
        unresolved:options.groups.filter(group=>group.manual).map(group=>group.name),
        notes:[row.craft_time_label, options.groups.some(group => group.manual) ? 'Add the unresolved requirement groups manually.' : '',
            'Verify the ingredient choices, quality and recipe in your game build.'].filter(Boolean).join('\n')
    });
}

function initCatalog() {
    catalogItem=read('vc-slot-match-item', null);
    $('content').addEventListener('click', async event => {
        const buildsButton = event.target.closest('[data-compare-builds]');
        if (buildsButton) {
            buildsButton.disabled = true;
            const response = await api('browse', {kind:'game-versions'});
            compareBuilds = listData(response).map(build => build.code).filter(Boolean);
            if (buildsButton.isConnected) {
                $('compareBuildCodes').innerHTML = compareBuilds.map(build => `<option value="${esc(build)}"></option>`).join('');
                buildsButton.disabled = false;
                toast(compareBuilds.length ? 'Build codes loaded' : 'No build codes returned. You can enter a code manually.');
            }
            return;
        }
        const buttonElement = event.target.closest('[data-remove-compared]');
        if (!buttonElement) return;
        if (writeComparison(readComparison().filter(ship => ship.key !== buttonElement.dataset.removeCompared))) render();
    });
    $('content').addEventListener('change', event => {
        if (event.target.dataset.compareDifferences === undefined) return;
        compareChangedOnly = event.target.checked;
        render();
        document.querySelector('[data-compare-differences]')?.focus();
    });
    $('content').addEventListener('submit', async event => {
        const form = event.target;
        if (form.id !== 'compareBuildForm' || comparePending) return;
        event.preventDefault();
        const ship = readComparison()[Number(form.elements.ship.value)];
        const build = form.elements.build.value.trim();
        if (!ship || !build) return;
        const id = ship.id || ship.key.split('/')[0];
        if (readComparison().some(entry => entry.key === id + '/' + build)) return toast('This ship and build are already selected.');
        const buttonElement = form.querySelector('[type="submit"], .primary');
        comparePending = true;
        buttonElement.disabled = true;
        try {
            const response = await api('detail', {kind:'vehicles', id, version:build});
            const row = catalogRecord(dataObj(response));
            if (!response.data || !row.name) return toast(response.error || 'No ship record for that build.');
            if (addComparedShip(id, row.name, catalogBuild(row, build), row) && route === 'compare') render();
        } finally {
            comparePending = false;
            buttonElement.disabled = false;
            const currentButton = $('compareBuildForm')?.querySelector('.primary');
            if (currentButton) currentButton.disabled = false;
        }
    });
    $('detailBody').addEventListener('click', event => {
        const buttonElement = event.target.closest('[data-catalog-action]');
        if (!buttonElement || !openCatalog) return;
        const {action, index} = {action:buttonElement.dataset.catalogAction, index:buttonElement.dataset.index};
        const {entry, row, name, build, prices} = openCatalog;
        if (action === 'compare') {
            if (addComparedShip(entry.id, name, build, row)) {
                toast('Ship added to comparison');
                buttonElement.insertAdjacentHTML('afterend', '<a href="#compare" data-catalog-action="close">View comparison →</a>');
                buttonElement.disabled = true;
            }
        }
        if (action === 'close') $('detail').close();
        if (action === 'fleet') newWorkDraft('fleet', 'fleet', {
            name, build, ownership:'Wishlist', role:catalogLabel(row.role || row.career),
            capacity:row.cargo_capacity == null ? '' : Math.floor(row.cargo_capacity),
            snapshot:captureFleetSnapshot(entry, row, build, prices)
        });
        if (action === 'recipe') queueBlueprint(row, name, build, entry.id);
        if (action === 'standing') {
            const rank = $('catalogRank')?.selectedOptions[0];
            newWorkDraft('standings', 'reputation', {name:catalogLabel(row.faction), factionId:row.faction?.uuid, missionId:entry.id, build, current:'',
                goal:rank?.value ? rank.textContent.split(' · ')[0] : '', target:rank?.value || '',
                gain:row.reputation_amount > 0 ? Math.floor(row.reputation_amount) : '', notes:'Contract template · ' + name});
        }
        if (action === 'plan-vehicle') planDraft({name:'Fly ' + name, ship:name, build, tasks:flightChecklists['First flight'].join('\n')});
        if (action === 'plan-mission') planDraft({name, build, missionId:entry.id, activity:'Multicrew',
            tasks:'Confirm contract and eligibility in mobiGlas\n' + flightChecklists.Multicrew.join('\n'),
            notes:[catalogLabel(row.faction), ...missionRequirementLines(row), catalogDescription(row, entry)].filter(Boolean).join('\n').slice(0, 2400)});
        if (action === 'plan-location') planDraft({name:'Visit ' + name, build, location:name, activity:'Exploration', waypoints:name,
            tasks:flightChecklists.Exploration.join('\n')});
        if (action === 'plan-item' || action === 'store') {
            const store = action === 'store' ? prices[Number(index)] : null;
            const location = store?.terminal_name || '';
            planDraft({name:(store?.mode || 'Find') + ' ' + name, build, location, activity:'Shopping', waypoints:location,
                tasks:flightChecklists.Shopping.join('\n'),
                notes:store ? `Reported price · ${fmt(store.amount)} aUEC. Verify availability in game.` : name});
        }
        if (action === 'check-item') {
            catalogItem = {id:entry.id, name, build, size:row.size, type:row.type, subtype:row.subtype || row.sub_type};
            write('vc-slot-match-item', catalogItem);
            toast('Item selected. Open a ship and expand its editable components.');
            buttonElement.disabled = true;
        }
    });
}
