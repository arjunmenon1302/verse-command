'use strict';

const shipCatalogRequests = new Map();
const shipSuggestionLimit = 8;

function loadShipCatalog(build, refresh = false) {
    const cached = shipCatalogRequests.get(build);
    if (!refresh && cached && cached.expiresAt > Date.now()) return cached.promise;
    const entry = {expiresAt:Infinity, promise:api('ship-catalog', {version:build})};
    shipCatalogRequests.set(build, entry);
    return entry.promise.then(response => {
        if (shipCatalogRequests.get(build) !== entry) return response;
        if (Array.isArray(response.data)) entry.expiresAt = Date.now() + (response.state === 'stale' ? 120000 : 3600000);
        else shipCatalogRequests.delete(build);
        return response;
    });
}

function shipSearchText(value) {
    return (value || '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function prepareShipSearch(ships, bookmarks) {
    const counts = new Map();
    const rows = new Map(bookmarks);
    for (const ship of ships) rows.set(ship.id, ship);
    for (const row of rows.values()) counts.set(row.name, (counts.get(row.name) || 0) + 1);
    return [...rows.values()].map(row => {
        const names = [...new Set([row.name, row.gameName, row.variant].map(shipSearchText).filter(Boolean))];
        const tokens = [...new Set([...names, shipSearchText(row.manufacturer)].flatMap(value => value.split(' ')).filter(Boolean))];
        const variant = counts.get(row.name) > 1 ? row.variant || row.id : '';
        return {...row, names, tokens, variant, bookmarked:bookmarks.has(row.id)};
    });
}

// Adjacent transpositions count as one edit. Short model codes require a literal match.
function shipEditDistance(first, second) {
    let previous = Array.from({length:second.length + 1}, (_, index) => index);
    let beforePrevious = [];
    for (let row = 1; row <= first.length; row++) {
        const next = [row];
        for (let column = 1; column <= second.length; column++) {
            const cost = Number(first[row - 1] !== second[column - 1]);
            next[column] = Math.min(next[column - 1] + 1, previous[column] + 1, previous[column - 1] + cost);
            if (row > 1 && column > 1 && first[row - 1] === second[column - 2] && first[row - 2] === second[column - 1]) {
                next[column] = Math.min(next[column], beforePrevious[column - 2] + 1);
            }
        }
        beforePrevious = previous;
        previous = next;
    }
    return previous[second.length];
}

function shipMatchScore(row, query, words) {
    if (row.names.includes(query)) return 0;
    if (row.names.some(name => name.startsWith(query))) return 1;
    if (row.names.some(name => name.includes(query))) return 2;
    if (words.every(word => row.tokens.some(token => token.startsWith(word)))) return 3;

    let edits = 0;
    for (const word of words) {
        if (row.tokens.some(token => token.startsWith(word))) continue;
        if (word.length < 4) return Infinity;
        const limit = word.length >= 8 ? 2 : 1;
        const nearby = row.tokens.filter(token => Math.abs(token.length - word.length) <= limit);
        const distance = Math.min(...nearby.map(token => shipEditDistance(word, token)));
        if (distance > limit) return Infinity;
        edits += distance;
    }
    return 4 + edits;
}

function initShipSearch(panel, {build, selected, bookmarks, onSelect}) {
    const input = panel.querySelector('[role=combobox]');
    const list = panel.querySelector('[role=listbox]');
    const status = panel.querySelector('[role=status]');
    const retry = panel.querySelector('[data-retry-ship-catalog]');
    let rows = prepareShipSearch([], bookmarks);
    let matches = [];
    let highlighted = -1;
    let activeBuild = build;
    let catalogState = '';
    let isOpen = false;
    let revision = 0;

    function setExpanded(expanded) {
        list.hidden = !expanded;
        input.setAttribute('aria-expanded', String(expanded));
        input.removeAttribute('aria-activedescendant');
        highlighted = -1;
    }

    function updateSuggestions() {
        const query = shipSearchText(input.value);
        const words = query.split(' ');
        const ranked = query ? rows.map(row => ({row, score:shipMatchScore(row, query, words)}))
            .filter(match => Number.isFinite(match.score))
            .sort((a, b) => a.score - b.score || Number(b.row.bookmarked) - Number(a.row.bookmarked) ||
                a.row.name.length - b.row.name.length || a.row.name.localeCompare(b.row.name) || a.row.id.localeCompare(b.row.id))
            .map(match => match.row) : rows.filter(row => row.bookmarked);
        matches = ranked.slice(0, shipSuggestionLimit);
        const suffix = catalogState === 'stale' ? ' Cached catalog.' : '';
        status.textContent = catalogState === 'loading' ? 'Loading ship catalog…'
            : catalogState === 'unavailable' ? 'Ship catalog unavailable.'
            : !isOpen ? suffix.trim()
            : !query ? suffix.trim()
            : !matches.length ? 'No matching ships.' + suffix
            : (ranked.length > matches.length ? `Showing the top ${matches.length} matches. Keep typing to narrow the list.`
                : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}.`) + suffix;
        retry.hidden = catalogState !== 'unavailable';
        if (isOpen) list.innerHTML = matches.map((row, index) => {
            const details = [row.manufacturer, row.variant, row.bookmarked ? 'Bookmarked' : ''].filter(Boolean).join(' · ');
            return `<li id="${list.id}-${index}" role="option" aria-selected="false" data-index="${index}">
                <strong>${esc(row.name)}</strong>
                ${details ? `<small>${esc(details)}</small>` : ''}</li>`;
        }).join('');
        setExpanded(isOpen && matches.length > 0);
    }

    async function load(refresh = false) {
        if (!refresh && catalogState) return;
        const request = ++revision;
        catalogState = 'loading';
        updateSuggestions();
        const response = await loadShipCatalog(build, refresh);
        if (!input.isConnected || request !== revision) return;
        catalogState = Array.isArray(response.data) ? response.state : 'unavailable';
        rows = prepareShipSearch(Array.isArray(response.data) ? response.data : [], bookmarks);
        activeBuild = response.build || build;
        updateSuggestions();
    }

    function showSelection(ship) {
        selected = ship;
        input.value = ship?.name || '';
        isOpen = false;
        updateSuggestions();
    }

    function choose(row) {
        showSelection(row);
        onSelect(row, activeBuild);
    }

    function highlight(index) {
        if (highlighted >= 0) list.children[highlighted].setAttribute('aria-selected', 'false');
        highlighted = index;
        const option = list.children[index];
        option.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({block:'nearest'});
    }

    input.addEventListener('focus', () => {
        if (input.value === selected?.name) input.select();
        isOpen = true;
        updateSuggestions();
    });
    input.addEventListener('input', event => {
        if (event.isComposing) return;
        isOpen = true;
        updateSuggestions();
    });
    input.addEventListener('compositionend', () => {
        isOpen = true;
        updateSuggestions();
    });
    input.addEventListener('blur', () => showSelection(selected));
    input.addEventListener('keydown', event => {
        if (event.isComposing) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (!isOpen) {
                isOpen = true;
                updateSuggestions();
            }
            if (!matches.length) return;
            event.preventDefault();
            const index = event.key === 'ArrowDown' ? Math.min(highlighted + 1, matches.length - 1)
                : highlighted < 0 ? matches.length - 1 : Math.max(highlighted - 1, 0);
            highlight(index);
        } else if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            showSelection(selected);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (isOpen && highlighted >= 0) choose(matches[highlighted]);
        }
    });
    list.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('click', event => {
        const option = event.target.closest('[role=option]');
        if (option) choose(matches[Number(option.dataset.index)]);
    });
    retry.addEventListener('click', () => {
        input.focus();
        void load(true);
    });
    showSelection(selected);
    return {load, showSelection};
}
