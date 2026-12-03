'use strict';

const tradeDefaults = {
    capacity:'512', budget:'2000000', origin:'', destination:'', objective:'profit',
    age:'48', cost:'0', minutes:'0', fleetId:'', catalogShip:null
};

function tradeForm(prefs, fleet, source, hasBookmarks) {
    const terminals = workTradeCatalogs?.terminals || [];
    const options = [['fleet', 'My fleet'], ['catalog', 'Ship catalog'], ['manual', 'Manual capacity']];
    return `<div class="trade-workspace">
        <div class="trade-header">
            <div><h1>Trade intelligence</h1><p>Find profitable hauling routes using reported UEX prices, stock and demand.</p></div>
            <a href="#operations?tab=trade">Open route planner →</a>
        </div>
        <form id="tradeForm" class="trade-form panel">
            <div class="trade-setup">
                <section class="trade-section" aria-labelledby="tradeCargoTitle">
                    <h2 id="tradeCargoTitle">Ship & cargo</h2>
                    <fieldset class="trade-sources">
                        <legend>Ship source</legend>
                        <div class="trade-source-options">${options.map(([key, label]) => `<label>
                            <input type="radio" name="source" value="${key}"${source === key ? ' checked' : ''}>
                            <span>${label}${key === 'fleet' ? ` <small>(${fleet.length})</small>` : ''}</span>
                        </label>`).join('')}</div>
                    </fieldset>
                    <div data-ship-source="fleet"${source === 'fleet' ? '' : ' hidden'}>
                        ${fleet.length ? `<div class="trade-fleet-control">
                            <div class="field"><label for="tradeFleetShip">Fleet ship</label>
                            <select name="fleetId" id="tradeFleetShip"><option value="">Choose a saved ship</option>
                                ${fleet.map(ship => `<option value="${esc(ship.id)}"${prefs.fleetId === ship.id ? ' selected' : ''}>${esc(ship.name)}${ship.build ? ' · ' + esc(ship.build) : ''}</option>`).join('')}
                            </select></div>
                            <a href="#operations?tab=fleet">Manage fleet</a>
                        </div>` : `<div class="trade-fleet-empty">
                            <strong>No fleet ships in this workspace</strong>
                            <p>Fleet entries are saved in the browser for each site.${hasBookmarks ? ' Your bookmarked ships are under Ship catalog.' : ''}</p>
                            <div><a href="#operations?tab=fleet">Manage fleet</a><a href="#operations?tab=session&section=backup">Import workspace</a></div>
                        </div>`}
                    </div>
                    <div data-ship-source="catalog"${source === 'catalog' ? '' : ' hidden'}>
                        <div class="field trade-ship-search">
                            <label for="tradeShipSearch">Search ships</label>
                            <input id="tradeShipSearch" role="combobox" aria-autocomplete="list" aria-expanded="false"
                                aria-controls="tradeShipSuggestions" placeholder="e.g. Avenger Titan" maxlength="100" autocomplete="off">
                            <ul id="tradeShipSuggestions" class="trade-ship-suggestions" role="listbox" aria-label="Matching ships" hidden></ul>
                        </div>
                        <p class="trade-message trade-search-status" id="tradeShipCatalogStatus" role="status"></p>
                        <button type="button" data-retry-ship-catalog hidden>Retry catalog</button>
                    </div>
                    <div class="trade-cargo-fields" data-trade-cargo>
                        <label class="field">Cargo capacity (SCU)<input name="capacity" type="number" min="1" max="100000" required value="${esc(prefs.capacity)}" aria-describedby="tradeShipSummary"></label>
                        <label class="trade-external" hidden><input name="includeExternal" type="checkbox"${prefs.includeExternal ? ' checked' : ''}> Include external grids</label>
                    </div>
                    <p class="trade-message trade-ship-summary" id="tradeShipSummary" role="status"></p>
                </section>
                <section class="trade-section" aria-labelledby="tradeRouteTitle">
                    <h2 id="tradeRouteTitle">Budget & terminals</h2>
                    <label class="field">Available capital (aUEC)<input name="budget" type="number" min="1" max="1000000000000" required value="${esc(prefs.budget)}"></label>
                    <div class="trade-field-grid">
                        ${tradeSelector('origin', 'Buy terminal', prefs.origin, 'bulkTradeOrigins', terminals, 'Any terminal')}
                        ${tradeSelector('destination', 'Sell terminal', prefs.destination, 'bulkTradeDestinations', terminals, 'Any terminal')}
                    </div>
                    <div class="trade-terminal-actions">
                        <button type="button" data-work-action="trade-catalogs">Load terminals</button>
                        <p class="trade-message" id="tradeCatalogMessage" role="status">${esc(workTradeCatalogs?.message)}</p>
                    </div>
                </section>
            </div>
            <details class="trade-filters">
                <summary>Advanced filters</summary>
                <div class="trade-filter-fields">
                    <div class="field"><label for="tradeRank">Rank by</label><select name="objective" id="tradeRank">${[['profit','Net profit'],['roi','ROI'],['hour','Profit per hour']].map(([key,label])=>`<option value="${key}"${prefs.objective===key?' selected':''}>${label}</option>`).join('')}</select></div>
                    <div class="field"><label for="tradeReportAge">Maximum report age</label><select name="age" id="tradeReportAge">${[6,12,24,48,72,168].map(age=>`<option value="${age}"${Number(prefs.age)===age?' selected':''}>${age} hours</option>`).join('')}</select></div>
                    <label class="field">Trip costs (aUEC)<input name="cost" type="number" min="0" max="1000000000000" step="0.01" value="${esc(prefs.cost)}"></label>
                    <label class="field">Trip time (minutes)<input name="minutes" type="number" min="0" step="1" value="${esc(prefs.minutes)}" placeholder="Unknown"></label>
                </div>
            </details>
            <div class="trade-footer">
                <p class="trade-message" id="tradeFormStatus" role="status"></p>
                <button class="primary trade-submit" type="submit">Find trades</button>
            </div>
        </form>
        <div id="tradeResults" class="trade-results"></div>
    </div>`;
}

function tradeCatalogProfile(id, row, requestedBuild) {
    const name = workspaceText(catalogLabel(row));
    if (!name) return null;
    const build = catalogBuild(row, requestedBuild);
    const capacity = workspaceEstimate(row.cargo_capacity, 100000);
    return {
        id, name, build, role:catalogLabel(row.role || row.career),
        capacity:capacity == null ? '' : String(Math.floor(capacity)),
        snapshot:normalizeFleetSnapshot({id, build, grids:vehicleCargoGrids(row)})
    };
}

function initTradeShipPicker(form, prefs, fleet, bookmarks, source, hasResults) {
    const {capacity, includeExternal, minutes} = form.elements;
    const summary = $('tradeShipSummary');
    const formStatus = $('tradeFormStatus');
    const cargoFields = form.querySelector('[data-trade-cargo]');
    const submit = form.querySelector('[type=submit]');
    const panels = form.querySelectorAll('[data-ship-source]');
    const advanced = form.querySelector('.trade-filters');
    let catalogShip = prefs.catalogShip;
    let manualCapacity = prefs.manualCapacity ?? (source === 'manual' ? prefs.capacity : tradeDefaults.capacity);
    let selectRequest = 0;
    let loadingShip = false;
    let changed = false;
    const search = initShipSearch(form.querySelector('[data-ship-source="catalog"]'), {
        build: version, selected: catalogShip, bookmarks, onSelect: selectCatalogShip
    });

    function markChanged() {
        changed = true;
        renderStatus();
    }

    function activeProfile() {
        if (source === 'fleet') return fleet.get(form.elements.fleetId?.value);
        if (source === 'catalog') return catalogShip;
        return null;
    }

    function renderStatus() {
        const pending = source === 'catalog' && loadingShip;
        const needsShip = source !== 'manual' && !activeProfile();
        submit.disabled = pending || needsShip;
        formStatus.textContent = pending ? 'Loading the selected ship…'
            : needsShip ? 'Choose a ship or use manual capacity.'
            : changed && hasResults ? 'Inputs changed. Run the search to update routes.' : '';
    }

    function showShip(applyCapacity = false) {
        const ship = activeProfile();
        const hasExternal = Boolean(ship?.snapshot?.grids?.some(grid => grid.external));
        includeExternal.disabled = !hasExternal;
        includeExternal.closest('label').hidden = !hasExternal;
        cargoFields.hidden = source !== 'manual' && !ship;
        capacity.disabled = cargoFields.hidden;
        const external = hasExternal && includeExternal.checked;
        const {capacity:limit} = tradeGridConfiguration(ship, external);
        capacity.max = limit > 0 ? String(limit) : '100000';
        if (applyCapacity) capacity.value = limit ?? manualCapacity;
        if (limit > 0 && Number(capacity.value) > limit) capacity.value = limit;
        capacity.setCustomValidity(limit === 0 ? 'This configuration has no eligible cargo space.' : '');
        summary.textContent = limit === 0 ? 'This configuration has no eligible cargo space.'
            : ship ? [ship.build, tradeShipSummary(ship, external)].filter(Boolean).join(' · ') : '';
        renderStatus();
    }

    function showSource() {
        for (const panel of panels) panel.hidden = panel.dataset.shipSource !== source;
        if (source === 'catalog') void search.load();
    }

    async function selectCatalogShip({id}, build) {
        const request = ++selectRequest;
        if (catalogShip?.id === id && catalogShip.build === build) {
            loadingShip = false;
            renderStatus();
            return;
        }
        loadingShip = true;
        renderStatus();
        const response = await api('detail', {kind:'vehicles', id, version:build});
        if (!form.isConnected || request !== selectRequest) return;
        const profile = response.data ? tradeCatalogProfile(id, catalogRecord(dataObj(response)), build) : null;
        loadingShip = false;
        if (!profile) {
            search.showSelection(catalogShip);
            renderStatus();
            if (source === 'catalog') summary.textContent = 'Ship details unavailable. Choose another ship or use manual capacity.';
            return;
        }
        catalogShip = profile;
        markChanged();
        if (source === 'catalog') showShip(true);
    }

    form.addEventListener('change', event => {
        if (event.target.name === 'source') {
            if (source === 'manual') manualCapacity = capacity.value;
            source = event.target.value;
            showSource();
            showShip(true);
            markChanged();
        }
        if (event.target.name === 'fleetId' || event.target === includeExternal) {
            showShip(true);
            markChanged();
        }
    });
    form.addEventListener('input', event => {
        if (['capacity', 'budget', 'cost', 'minutes', 'objective', 'age', 'origin', 'destination'].includes(event.target.name)) markChanged();
    });
    form.addEventListener('invalid', event => {
        if (advanced.contains(event.target)) advanced.open = true;
    }, true);
    form.addEventListener('submit', event => {
        event.preventDefault();
        event.stopPropagation();
        if (submit.disabled) return;
        const values = Object.fromEntries(new FormData(form));
        if (values.objective === 'hour' && !(Number(values.minutes) > 0)) {
            advanced.open = true;
            formStatus.textContent = 'Enter trip time to rank by hourly profit.';
            minutes.focus();
            return;
        }
        if (source === 'manual') manualCapacity = values.capacity;
        write('vc-trade', {...values, fleetId:source === 'fleet' ? activeProfile().id : '', catalogShip:source === 'catalog' ? catalogShip : null, manualCapacity});
        render();
    });
    showSource();
    showShip();
}

async function renderTrade(content, renderToken) {
    const stored = read('vc-trade', null);
    const prefs = {...tradeDefaults, ...stored};
    const fleet = new Map(workData().fleet.map(ship => [ship.id, ship]));
    const bookmarks = new Map(saved.filter(row => row.kind === 'vehicles' && row.id && row.title)
        .map(row => [String(row.id), {id:String(row.id), name:row.title}]));
    const source = prefs.source || (prefs.fleetId || !stored ? 'fleet' : prefs.catalogShip ? 'catalog' : 'manual');
    const ship = source === 'fleet' ? fleet.get(prefs.fleetId) : source === 'catalog' ? prefs.catalogShip : null;
    const config = tradeGridConfiguration(ship, Boolean(prefs.includeExternal));
    const canSearch = (source === 'manual' || Boolean(ship)) && config.capacity !== 0;
    content.innerHTML = tradeForm(prefs, [...fleet.values()], source, bookmarks.size > 0);
    initTradeShipPicker($('tradeForm'), prefs, fleet, bookmarks, source, canSearch);
    if (!canSearch) return;

    const results = $('tradeResults');
    results.setAttribute('aria-busy', 'true');
    results.innerHTML = '<p class="empty loading" role="status">Ranking UEX market data…</p>';
    const query = {
        capacity:config.capacity == null ? prefs.capacity : String(Math.min(Number(prefs.capacity), config.capacity)),
        budget:prefs.budget, origin:prefs.origin, destination:prefs.destination,
        objective:prefs.objective, age:prefs.age, cost:prefs.cost || '0', minutes:prefs.minutes || '0'
    };
    if (config.grids.length) query.cargoGrids = config.grids.map(grid => grid.capacity + ':' + (grid.maxBox == null ? '?' : Math.floor(grid.maxBox))).join(',');
    for (const terminal of ['origin', 'destination']) {
        const id = resolveTradeOption(prefs[terminal], workTradeCatalogs?.terminals);
        if (id) {
            query[terminal] = '';
            query[terminal + 'Id'] = id;
        }
    }
    const response = await api('trade', query);
    if (renderToken !== token) return;
    results.innerHTML = tradeResults(response, prefs, ship, query.capacity);
    results.removeAttribute('aria-busy');
}

function tradeResults(response, prefs, ship, capacity) {
    workBulkTradeRows = [];
    const heading = `<div class="trade-results-heading"><div><h2>Ranked routes</h2>
        <p>${esc(ship?.name || 'Manual capacity')} · ${fmt(capacity)} SCU · ${fmt(prefs.budget)} aUEC capital</p></div>${state(response)}</div>`;
    if (!Array.isArray(response.data)) return heading + failure(response);
    const now = Date.now() / 1000;
    const cutoff = now - Number(prefs.age) * 3600;
    const records = response.data.filter(record => record.reportedAt >= cutoff && record.reportedAt <= now + 60);
    workBulkTradeRows = records.map(record => ({...record, source:'UEX bulk market report', state:response.state,
        fees:workNumber(prefs.cost), tripMinutes:workspaceEstimate(prefs.minutes)}));
    workBulkTradeValues = prefs;
    const note = response.error ? `<p class="trade-message">${esc(response.error)}</p>` : '';
    if (!records.length) return heading + note + '<p class="empty">No profitable routes match these inputs and the report age limit.</p>';
    return heading + note + `<p class="trade-results-note">Evaluated ${fmt(response.marketRecords)} UEX reports. Confirm stock, demand and cargo fit in game.${Number(prefs.minutes) > 0 ? ` Hourly estimates use ${fmt(prefs.minutes)} minutes per trip.` : ''}</p>
        <ol class="trade-route-list">${records.map((record, index) => `<li class="trade-route">
            <article>
                <div class="trade-route-main">
                    <div class="trade-route-path"><h3>${esc(record.commodity)}</h3>
                        <p><span>Buy</span> ${esc(record.origin)}</p><p><span>Sell</span> ${esc(record.destination)}</p>
                    </div>
                    <div class="trade-route-cargo"><strong>${fmt(record.quantity)} SCU</strong><p>${esc(cargoFitText(record))}</p></div>
                    <div class="trade-route-profit"><span>Net profit</span><strong>${fmt(record.profit)} aUEC</strong>
                        <p>${fmt(record.roi)}% ROI${record.hourly == null ? '' : ` · ${fmt(record.hourly)} aUEC/hr`}</p>
                    </div>
                    ${workAction('plan-bulk-trade', 'Use route', '', index)}
                </div>
                <details class="trade-route-details"><summary>Prices and reports</summary>
                    <dl><div><dt>Buy / sell per SCU</dt><dd>${fmt(record.buy)} / ${fmt(record.sell)} aUEC</dd></div>
                    <div><dt>Goods cost</dt><dd>${fmt(record.investment)} aUEC</dd></div>
                    <div><dt>Buy report</dt><dd>${esc(date(record.originReportedAt))}${record.originBuild ? ' · ' + esc(record.originBuild) : ''}</dd></div>
                    <div><dt>Sell report</dt><dd>${esc(date(record.destinationReportedAt))}${record.destinationBuild ? ' · ' + esc(record.destinationBuild) : ''}</dd></div></dl>
                </details>
            </article>
        </li>`).join('')}</ol>`;
}
