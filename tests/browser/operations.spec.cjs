const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const builds = ['4.10.3-LIVE.13165946', '4.10.2-LIVE.12881860'];
const ship = {
    uuid: 'fixture-titan', name: 'Avenger Titan', role: 'Light freight', cargo_capacity: 8,
    crew: {min: 1, max: 1}, speed: {scm: 215, max: 1093}, quantum: {quantum_range: 70e9},
    shield_hp: 2000, insurance: {claim_time: 5, expedite_cost: 3000},
    cargo_grids: [{length: 2, width: 2, height: 2, scu: 6, max_scu_box: 4},
        {length: 1, width: 1, height: 2, scu: 2, max_scu_box: 2, external: true}],
    ports: [{port_id: 'p1', name: 'Main hardpoint', type: 'WeaponGun', sizes: {min: 1, max: 3},
        editable: true, equipped_item: {name: 'Fixture laser'}}],
    uex_prices: {purchase: [{terminal_name: 'Test store', price_buy: 100000}], rental: []},
};
const baseTrade = {
    commodity: 'Gold', origin: 'HDMS-Norgaard', destination: 'Area18 TDD',
    originId: 1, destinationId: 2, commodityId: 33,
    quantity: 4, buy: 100, sell: 160, investment: 400, profit: 230, roi: 56,
    originBuild: '4.10.3', destinationBuild: '4.10.3', containerScu: 4, shipFit: 'reported',
};
const route = {
    commodity_name: 'Gold', origin_terminal_name: 'HDMS-Norgaard', destination_terminal_name: 'Area18 TDD',
    id_terminal_origin: 1, id_terminal_destination: 2, id_commodity: 33, price_origin: 100, price_destination: 160,
    scu_origin: 100, scu_destination: 100, container_sizes_origin: '4|8', container_sizes_destination: '4,8',
    game_version_origin: '4.10.3', game_version_destination: '4.10.3', distance: 23,
};
const mission = {
    uuid: 'fixture-mission', title: 'Verified Delivery', description: 'Complete an audited delivery.',
    reward_min: 1000, reward_max: 1500, reward_currency: 'aUEC', reputation_amount: 100, min_standing_name: 'Neutral',
    faction: {uuid: 'fixture-faction', name: 'Fixture faction', reputation_ladder: {standings: [{display_name: 'Trusted', min_reputation: 1200}]}},
    prerequisite_groups: [{required_count: 1, missions: [{title: 'Training permit'}]}],
    broker_reputation_prerequisites: {min_wanted_level: 0, max_wanted_level: 2},
    reward_groups: [{name: 'Optional rewards', items: [{name: 'Fixture prize', quantity: 2}]}],
};
const blueprint = {
    uuid: 'fixture-blueprint', output_name: 'Fixture Fabricator', craft_time_seconds: 60,
    requirement_groups: [
        {name: 'Frame', required_count: 1, children: [{uuid:'gold',name:'Gold',quantity_scu:2,min_quality:300},
            {uuid:'silver',name:'Silver',quantity_scu:2,min_quality:100}]},
        {name: 'Core', required_count: 1, children: [{kind:'group',name:'Unreported core'}]},
    ],
};
const now = Math.floor(Date.now() / 1000);
const apiCalls = [];
let fixtureServer;
let origin;
let offline = false;

const resources = {
    vehicles: [{uuid: ship.uuid, name: ship.name}],
    'game-versions': builds.map(code => ({code})),
    missions: [{uuid: mission.uuid, title: mission.title}],
    blueprints: [{uuid: blueprint.uuid, output_name: blueprint.output_name}],
};
const detail = {vehicles: ship, missions: mission, blueprints: blueprint};
const shipIndex = [
    ...Array.from({length:60}, (_, index) => ({id:`fixture-ship-${index}`,name:`Fixture Ground Vehicle ${index}`})),
    {id:ship.uuid,name:ship.name,manufacturer:'Aegis Dynamics'},
    {id:'renegade',name:'Avenger Titan Renegade',manufacturer:'Aegis Dynamics'},
    {id:'eclipse',name:'Eclipse',variant:'AEGS_Eclipse',manufacturer:'Aegis Dynamics'},
    {id:'eclipse-bis',name:'Eclipse',variant:'AEGS_Eclipse_BIS2950',manufacturer:'Aegis Dynamics'},
];

function apiPayload(url) {
    const params = url.searchParams;
    apiCalls.push(url);
    switch (url.pathname) {
        case '/api/browse': return resources[params.get('kind')] || [];
        case '/api/ship-catalog': return shipIndex;
        case '/api/detail': {
            const record = detail[params.get('kind')];
            if (record === ship) return {...ship, version:params.get('version') || builds[0],
                speed: {...ship.speed, scm: params.get('version') === builds[1] ? 205 : 215}};
            return {...record, version:builds[0]};
        }
        case '/api/economy':
            if (params.get('kind') === 'terminals') return [{id:1,name:baseTrade.origin},{id:2,name:baseTrade.destination}];
            if (params.get('kind') === 'commodities') return [{id:33,name:'Gold'}];
            return [{...route, date_added:now}];
        case '/api/trade': return [{...baseTrade, reportedAt:now, originReportedAt:now, destinationReportedAt:now}];
        case '/api/organizations': return [{sid:'QA',name:'Fixture organization',
            characteristics:{language:'English',commitment:'Casual',isRecruiting:true,membersCount:14}}];
        default: return [];
    }
}

test.use({ viewport:{width:390,height:844}, launchOptions:{
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined
}});

test.beforeAll(async () => {
    const root = path.resolve(__dirname, '../../public');
    fixtureServer = createServer(async (request, response) => {
        if (offline) return request.socket.destroy();
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname.startsWith('/api/')) {
            response.setHeader('Content-Type','application/json');
            const build = url.pathname === '/api/ship-catalog' ? url.searchParams.get('version') || builds[0] : undefined;
            response.end(JSON.stringify({state:'fresh', fetchedAt:now, data:apiPayload(url), marketRecords:1, build}));
            return;
        }
        const asset = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
        const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png',
            '.webmanifest':'application/manifest+json'};
        try {
            response.setHeader('Content-Type', types[path.extname(asset)] || 'application/octet-stream');
            response.end(await readFile(asset));
        } catch {
            response.statusCode = 404;
            response.end();
        }
    });
    await new Promise(resolve => fixtureServer.listen(0, '127.0.0.1', resolve));
    origin = 'http://127.0.0.1:' + fixtureServer.address().port;
});

test.afterEach(() => { offline = false; });
test.afterAll(async () => {
    fixtureServer.closeAllConnections();
    await new Promise(resolve => fixtureServer.close(resolve));
});

async function details(page, resource, title) {
    await page.goto(origin + '/#database?kind=' + resource);
    const record = page.locator('article.entry').filter({has:page.getByRole('heading',{name:title,exact:true})});
    await record.getByRole('button',{name:'Details'}).click();
    await expect(page.locator('#detailBody').getByRole('heading',{name:title,exact:true})).toBeVisible();
}

test('runs the Titan workflow, verifies its Markdown and opens the plan offline', async ({page, context}) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await details(page, 'vehicles', 'Avenger Titan');
    await page.getByRole('button',{name:'Add to comparison'}).click();
    await page.getByRole('link',{name:/View comparison/}).click();
    await page.getByRole('button',{name:'Load build codes'}).click();
    await expect(page.locator('#compareBuildCodes option')).toHaveCount(2);
    await page.getByLabel('Game build code').fill(builds[1]);
    await page.getByRole('button',{name:'Add build'}).click();
    await expect(page.locator('#content thead th')).toHaveCount(3);
    await page.getByLabel('Show differing fields only').check();
    await expect(page.locator('#content tbody tr')).toHaveCount(1);
    await expect(page.locator('#content tbody tr')).toContainText('SCM speed');

    await details(page, 'vehicles', 'Avenger Titan');
    await page.getByRole('button',{name:'Add to fleet'}).click();
    await expect(page.getByLabel('Cargo capacity (SCU)',{exact:true})).toHaveValue('8');
    const slotEditor = page.locator('[data-work-editor="fleet"]');
    await slotEditor.getByText('Editable slots (1)',{exact:true}).click();
    await slotEditor.getByRole('textbox',{name:'Main hardpoint planned equipment'}).fill('My laser');
    await page.getByRole('button',{name:'Save fleet entry'}).click();
    const fleetCard = page.locator('article.work-record').filter({hasText:'Avenger Titan'});
    await fleetCard.getByText('Editable slots (1)',{exact:true}).click();
    await expect(fleetCard.getByText('My laser')).toBeVisible();

    await page.goto(origin + '/#operations?tab=trade');
    await page.getByRole('button',{name:'Load terminals and commodities'}).click();
    await expect(page.locator('#workTradeCommodities option')).toHaveCount(1);
    await page.getByLabel('Commodity',{exact:true}).fill('Gold [#33]');
    await page.getByLabel('Saved fleet ship').selectOption({label:'Avenger Titan · ' + builds[0]});
    await expect(page.getByLabel('Cargo capacity (SCU)',{exact:true})).toHaveValue('6');
    await page.getByLabel('Include external cargo grids').check();
    await expect(page.getByLabel('Cargo capacity (SCU)',{exact:true})).toHaveValue('8');
    await page.getByLabel('Estimated fees (aUEC)').fill('10');
    await page.getByRole('button',{name:'Rank routes'}).click();
    await expect(page.getByText('4 SCU boxes · reported fit')).toBeVisible();
    await page.getByRole('button',{name:'Use route',exact:true}).click();
    await expect(page.getByLabel('Ship',{exact:true})).toHaveValue('Avenger Titan');
    await page.getByLabel('Crew, one role or assignment per line').fill('Pilot — Alice\nLoader — Bob');
    await page.getByLabel('Leg minutes').nth(0).fill('30');
    await page.getByLabel('Leg minutes').nth(1).fill('30');
    await page.getByLabel('Leg fuel (%)').nth(0).fill('70');
    await page.getByLabel('Leg fuel (%)').nth(1).fill('60');
    await page.getByLabel('Refuel here').first().check();
    await page.getByRole('button',{name:'Save flight plan'}).click();
    const plan = page.locator('article.work-record').filter({hasText:'Haul Gold'});
    await plan.getByRole('checkbox').first().check();
    await expect(plan.getByText('Estimated travel · 60 min / 45 min available')).toHaveClass('warn');
    await expect(plan.getByText(/exceeds one tank/)).toHaveCount(0);
    await expect(plan.getByText('HDMS-Norgaard · 70% of a tank · refuel planned')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await plan.getByRole('button',{name:'Download brief'}).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('verse-flight-brief.md');
    const markdown = await readFile(await download.path(), 'utf8');
    expect(markdown).toContain('Loader — Bob');
    expect(markdown).toContain('[x] Confirm grid capacity');
    expect(markdown).toContain('HDMS-Norgaard [#1] · 30 min · 70% fuel · Refuel here');
    expect(markdown).toContain('Buy build · 4.10.3');
    expect(markdown).toContain('4 SCU boxes · reported fit');

    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    offline = true;
    await context.setOffline(true);
    await page.reload();
    await expect(plan.getByRole('heading',{name:'Haul Gold'})).toBeVisible();
    await expect(plan.getByRole('checkbox').first()).toBeChecked();
    await expect(plan.getByRole('button',{name:'Edit'})).toBeEnabled();
    await expect(plan.getByText('Loader — Bob')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
});

test('reviews backup conflicts, imports legacy data, and includes ship comparisons', async ({page}) => {
    const stored = {plans:[{id:'local',name:'Original name',activity:'First flight',waypoints:'Hangar | 0 | 0'}],fleet:[],jobs:[],
        recipes:[],standings:[],inventory:'Gold (SCU) | 1'};
    const older = {format:'verse-command-workspace',version:1,data:{...stored,inventory:'Silver | 3',
        plans:[{id:'local',name:'Incoming name',activity:'First flight',waypoints:'Hangar | 0 | 0'},
            {id:'new',name:'Imported plan',activity:'Hauling',waypoints:'Terminal | 12 | 25'}]}};
    await page.addInitScript(({stored, builds})=>{
        if (!localStorage.getItem('vc-operations-v1')) localStorage.setItem('vc-operations-v1',JSON.stringify(stored));
        if (!localStorage.getItem('vc-ship-comparison-v1')) localStorage.setItem('vc-ship-comparison-v1',
            JSON.stringify([{key:'fixture-titan/' + builds[0],name:'Avenger Titan',build:builds[0],facts:{Cargo:'8 SCU'}}]));
    },{stored, builds});
    await page.goto(origin + '/#operations?tab=session');
    const input = page.locator('[data-work-import]');
    await input.setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(older))});
    await expect(page.getByRole('heading',{name:'Review import'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Original name'})).toBeVisible();
    await page.getByLabel('Flight plan · Incoming name').selectOption('incoming');
    await page.getByRole('button',{name:'Merge workspace'}).click();
    await expect(page.getByRole('heading',{name:'Imported plan'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Incoming name'})).toBeVisible();
    const exported = page.waitForEvent('download');
    await page.getByRole('button',{name:'Export workspace'}).click();
    const backup = JSON.parse(await readFile(await (await exported).path(), 'utf8'));
    expect(backup.version).toBe(2);
    expect(backup.data.inventoryLots[0]).toMatchObject({name:'Gold',unit:'SCU',amount:1});
    expect(backup.data.plans[1].stops[0]).toMatchObject({name:'Terminal',minutes:12,fuel:25});
    expect(backup.data.comparisons[0]).toMatchObject({name:'Avenger Titan',build:builds[0]});
});

test('makes provider qualification and incomplete crafting requirements visible', async ({page}) => {
    await details(page, 'missions', 'Verified Delivery');
    await expect(page.getByText(/Complete 1 of · Training permit/)).toBeVisible();
    await expect(page.getByText('Broker wanted level · 0–2')).toBeVisible();
    await expect(page.getByText(/Optional rewards.*Fixture prize/)).toBeVisible();
    await page.getByLabel('Reputation target').selectOption('1200');
    await page.getByRole('button',{name:'Track faction goal'}).click();
    await page.getByLabel('Current reputation points').fill('1000');
    await page.getByRole('button',{name:'Save reputation goal'}).click();
    await page.getByText('Contract credits (0)',{exact:true}).click();
    await page.getByLabel('Contract',{exact:true}).fill('Verified Delivery');
    await page.getByRole('button',{name:'Record credit'}).click();
    await page.getByText('Contract credits (1)',{exact:true}).click();
    await expect(page.getByText(/Verified Delivery · \+100 points/)).toBeVisible();

    await details(page, 'blueprints', 'Fixture Fabricator');
    await page.getByLabel('Choose 1').selectOption('0');
    await page.getByRole('button',{name:'Add to crafting queue'}).click();
    await page.getByLabel('Crafts planned').fill('2');
    await page.getByRole('button',{name:'Save crafting recipe'}).click();
    await expect(page.getByText(/Shopping list is incomplete/)).toBeVisible();
    await page.getByLabel(/Materials on hand/).fill('Gold | 4 | SCU | 100\nGold | 1 | SCU | 350');
    await page.getByRole('button',{name:'Update inventory'}).click();
    const row = page.getByRole('row').filter({hasText:'Gold · SCU · quality ≥ 300'});
    await expect(row.getByRole('cell').nth(2)).toHaveText('3');

    await page.goto(origin + '/#operations?tab=community');
    await page.getByLabel('Organization name or search term').fill('Fixture');
    await page.getByRole('button',{name:'Find organizations'}).click();
    const organization = page.getByRole('article').filter({hasText:'Fixture organization'});
    for (const fact of ['English', 'Casual', '14', 'Yes']) {
        await expect(organization.getByText(fact,{exact:true})).toBeVisible();
    }

    await page.goto(origin + '/#operations?tab=session');
    const exported = page.waitForEvent('download');
    await page.getByRole('button',{name:'Export workspace'}).click();
    const backup = JSON.parse(await readFile(await (await exported).path(), 'utf8'));
    expect(backup.data.recipes[0].ingredients[0]).toMatchObject({id:'gold',unit:'SCU',quality:300});
    expect(backup.data.standings[0].credits[0]).toMatchObject({label:'Verified Delivery',points:100,missionId:mission.uuid});
});

test('Trade Intelligence sends the selected grids and saves the same route snapshot', async ({page}) => {
    await page.addInitScript(({build})=>{
        localStorage.setItem('vc-operations-v1', JSON.stringify({fleet:[{
            id:'ship',name:'Fixture hauler',role:'Freight',capacity:'8',build,
            snapshot:{id:'fixture-titan',build,grids:[{scu:6,maxBox:4,external:false},{scu:2,maxBox:2,external:true}],slots:[],offers:[]}
        }]}));
    },{build:builds[0]});
    await page.goto(origin + '/#trade');
    await expect(page.getByRole('radio',{name:'My fleet (1)'})).toBeChecked();
    await expect(page.getByLabel('Fleet ship')).toBeVisible();
    await expect(page.getByRole('combobox',{name:'Search ships'})).toBeHidden();
    await page.getByRole('button',{name:'Load terminals',exact:true}).click();
    await expect(page.locator('#bulkTradeOrigins option')).toHaveCount(2);
    await page.getByLabel('Buy terminal',{exact:true}).fill('HDMS-Norgaard [#1]');
    await page.getByLabel('Fleet ship').selectOption('ship');
    await expect(page.getByLabel('Cargo capacity (SCU)',{exact:true})).toHaveValue('6');
    await page.getByRole('button',{name:'Find trades'}).click();
    await expect.poll(()=>apiCalls.some(url=>url.pathname==='/api/trade' &&
        url.searchParams.get('originId')==='1' && url.searchParams.get('cargoGrids')==='6:4')).toBe(true);
    await page.getByRole('button',{name:'Use route',exact:true}).click();
    await expect(page.getByLabel('Ship',{exact:true})).toHaveValue('Fixture hauler');
    await page.getByRole('button',{name:'Save flight plan'}).click();
    await page.getByText('Trade estimate and source',{exact:true}).click();
    await expect(page.getByText('Cargo configuration · 4 SCU boxes · reported fit')).toBeVisible();
    await expect(page.getByText('Buy · HDMS-Norgaard [#1]',{exact:true})).toBeVisible();
});

test('Trade Intelligence uses a catalog ship without adding it to the fleet', async ({page}) => {
    await page.goto(origin + '/#trade');
    await expect(page.getByText('No fleet ships in this workspace')).toBeVisible();
    const callsBeforeSearch = apiCalls.length;
    await page.getByRole('radio',{name:'Ship catalog',exact:true}).check();
    const search = page.getByRole('combobox',{name:'Search ships'});
    const capacity = page.getByLabel('Cargo capacity (SCU)',{exact:true});
    await search.fill('Unmatched');
    await expect(page.getByText('No matching ships.')).toBeVisible();
    await search.fill('Eclipse');
    await expect(page.getByRole('option',{name:/AEGS_Eclipse_BIS2950/})).toBeVisible();
    await search.fill('Avnger Titan');
    await expect(page.getByRole('option').first()).toHaveText('Avenger Titan Aegis Dynamics');
    await search.press('ArrowDown');
    await expect(search).toHaveAttribute('aria-activedescendant','tradeShipSuggestions-0');
    await search.press('Enter');
    await expect(search).toHaveValue('Avenger Titan');
    await expect(capacity).toHaveValue('6');
    const lookup = apiCalls.slice(callsBeforeSearch).filter(url => ['/api/browse','/api/ship-catalog','/api/detail'].includes(url.pathname));
    expect(lookup.map(url => url.pathname)).toEqual(['/api/ship-catalog','/api/detail']);
    expect(lookup[1].searchParams.get('version')).toBe(builds[0]);
    await page.getByLabel('Include external grids').check();
    await expect(capacity).toHaveValue('8');
    const ranked = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === '/api/trade' && url.searchParams.get('capacity') === '8' &&
            url.searchParams.get('cargoGrids') === '6:4,2:2';
    });
    await page.getByRole('button',{name:'Find trades'}).click();
    expect((await ranked).ok()).toBe(true);
    await page.reload();
    await expect(search).toHaveValue('Avenger Titan');
    await expect(capacity).toHaveValue('8');
    await expect(page.getByLabel('Include external grids')).toBeChecked();
    await page.getByRole('radio',{name:'Manual capacity',exact:true}).check();
    await expect(page.getByText('Inputs changed. Run the search to update routes.')).toBeVisible();
    await page.getByRole('radio',{name:'Ship catalog',exact:true}).check();
    await expect(search).toHaveValue('Avenger Titan');
    await expect(capacity).toHaveValue('8');
    await search.fill('Eclipse');
    await search.press('ArrowDown');
    await search.press('Escape');
    await expect(search).toHaveValue('Avenger Titan');
    await expect(capacity).toHaveValue('8');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole('button',{name:'Use route',exact:true}).click();
    await expect(page.getByLabel('Ship',{exact:true})).toHaveValue('Avenger Titan');
    await expect(page.getByLabel('Game build',{exact:true})).toHaveValue(builds[0]);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vc-operations-v1') || '{}').fleet || [])).toEqual([]);
});

test.describe('Trade Intelligence on a touch screen', () => {
    test.use({hasTouch:true});

    test('reopens cached typeahead suggestions offline after selecting a typo match', async ({page, context}) => {
        await page.goto(origin + '/#trade');
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        await page.getByRole('radio',{name:'Ship catalog',exact:true}).check();
        const search = page.getByRole('combobox',{name:'Search ships'});
        await search.fill('Avnger Titan');
        await page.getByRole('option',{name:'Avenger Titan Aegis Dynamics',exact:true}).tap();
        await expect(page.getByLabel('Cargo capacity (SCU)')).toHaveValue('6');
        await page.getByRole('button',{name:'Find trades'}).click();
        await expect(page.getByRole('heading',{name:'Ranked routes'})).toBeVisible();
        offline = true;
        await context.setOffline(true);
        await page.reload();
        await expect(search).toHaveValue('Avenger Titan');
        await search.fill('Eclips');
        await expect(page.getByRole('option',{name:/AEGS_Eclipse_BIS2950/})).toBeVisible();
        await expect(page.getByText(/Cached catalog/)).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
});

test('Trade Intelligence opens workspace import and uses the imported fleet', async ({page}) => {
    await page.goto(origin + '/#trade');
    await expect(page.getByRole('radio',{name:'My fleet (0)'})).toBeChecked();
    await expect(page.getByRole('button',{name:'Find trades'})).toBeDisabled();
    await page.getByRole('link',{name:'Import workspace',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Workspace backup'})).toBeInViewport();
    const backup = {format:'verse-command-workspace',version:2,data:{plans:[],jobs:[],recipes:[],standings:[],fleet:[{
        id:'other-origin-ship',name:'Imported Titan',capacity:'8',build:builds[0]
    }]}};
    await page.getByLabel('Import workspace JSON').setInputFiles({
        name:'workspace.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))
    });
    await page.getByRole('button',{name:'Merge workspace'}).click();
    await page.getByRole('link',{name:'Return to Trade Intelligence'}).click();
    await expect(page.getByRole('radio',{name:'My fleet (1)'})).toBeChecked();
    await page.getByLabel('Fleet ship').selectOption('other-origin-ship');
    await expect(page.getByLabel('Cargo capacity (SCU)')).toHaveValue('8');
    await page.getByRole('radio',{name:'Manual capacity',exact:true}).check();
    await expect(page.getByLabel('Cargo capacity (SCU)')).toHaveValue('512');
});
