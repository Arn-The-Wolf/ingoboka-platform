// Optional integration harness. Run only against the isolated local demo stack.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const base = 'http://localhost:3301';
const password = process.env.DEMO_PASSWORD;
const out = process.env.SCREENSHOT_DIR || '.next';
const routes = [base,'http://localhost:3301','http://127.0.0.1:18081'];
async function exercise(browser) {
  const page = await browser.newPage({viewport:{width:1366,height:900},serviceWorkers:'block'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.name));
  page.on('response', r => {
    if (r.url().startsWith(routes[2]) && (r.status() >= 400 || r.url().includes('/auth/login')))
      console.log('API response',new URL(r.url()).pathname.replace(/[0-9a-f-]{20,}/g,'[ref]'),r.status());
  });
  await page.route('**/*',route=> routes.includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
  page.on('requestfailed',r=>{if(r.url().startsWith(routes[2]))console.log(r.method(),new URL(r.url()).pathname.slice(0,24),r.failure().errorText)});
  page.setDefaultTimeout(35000);
  const open = path => page.goto(base+path,{waitUntil:'domcontentloaded',timeout:45000});
  const button = name => page.getByRole('button',{name,exact:true}).first();
  const visible = text => page.getByText(text).first().waitFor();
  const shot = name => page.screenshot({path:out+'/'+name+'.png',timeout:12000});
  try {
    for (const [lang,notice,width] of process.env.EN_ONLY ? [['en','Prototype demo',1366]] : [['rw','Igerageza •',390],['en','Prototype demo',1366]]) {
      await page.setViewportSize({width,height:860});
      await open('/'+lang);
      await visible(notice);
      await page.waitForTimeout(1200);
      await shot('landing-'+lang);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
      console.log(lang,'landing and banner OK');
    }
    const sizes = [[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]];
    const sweep = async (route) => {
      for(const lang of ['rw','en']){
        await open('/'+lang+route);
        await visible(lang==='rw'?'Igerageza •':'Prototype demo');
        await page.waitForTimeout(1000);
        for(const [width,height] of sizes){
          await page.setViewportSize({width,height});
          await page.waitForTimeout(250);
          const excess=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
          if(excess>1)console.log('Overflow',route,lang,width,excess);
        }
        console.log('Sized',lang,route,await page.locator('body').evaluate(el=>el.innerText.length));
      }
    };
    if(process.env.VIEWPORTS){
      await page.locator('[aria-label=Language] button:visible').filter({hasText:/rw/i}).first().click();
      await page.locator('[aria-label=Language] button[aria-pressed=true]:visible').filter({hasText:/rw/i}).first().waitFor();
      await visible('Igerageza •');
      await sweep('');
    }
    await open('/en/login');
    await page.locator('input[type=password]').waitFor();
    await page.waitForTimeout(900);
    await page.locator('input[type=tel],input[name=phone]').first().fill('0780000001');
    await page.locator('input[type=password]').fill(password);
    await page.locator('button[type=submit]').first().click();
    await page.waitForURL(/dashboard/);
    await visible('Personal Accident Micro');
    await shot('wallet');
    console.log('Login and wallet OK');
    if(process.env.VIEWPORTS){
      for(const route of ['/dashboard','/products','/claims','/complaints'])await sweep(route);
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.env.CHECK_RECOVERY) {
      const pending = page.locator('a[href*="/policies/"]').filter({hasText:/pending|awaiting/i}).first();
      await pending.click();
      await button('Payment summary').click();
      await button('Simulate failure').click();
      await visible(/· FAILED/);
      await shot('payment-failed');
      await button('Payment summary').click();
      await visible(/· PENDING/);
      await button('Simulate payment').click();
      await button('Simulate failure').waitFor({state:'detached'});
      await page.reload();
      await visible(/^Active$/i);
      console.log('Payment failure, retry and activation OK');
      if(process.env.RECOVERY_ONLY) return;
    }
    await open('/en/products');
    await page.locator('article').filter({hasText:'Personal Accident Micro'}).getByText('View Details').first().click();
    await visible('Activation and any waiting period');
    await page.getByText('Activation and any waiting period').first().click();
    await page.getByText('Through the Claims section in the app').first().click();
    await button('Apply for this plan').click();
    await page.getByText(/Monthly Plan/).first().click();
    const boxes = page.locator('fieldset input[type=checkbox]');
    await boxes.first().waitFor();
    assert.equal(await boxes.count(),3);
    assert.ok(await button('Submit application').isDisabled());
    for(let i=0;i<3;i++) await boxes.nth(i).check();
    await button('Submit application').click();
    await visible('No money will be deducted');
    await shot('payment');
    await button('Simulate payment').click();
    await visible('Simulated payment successful');
    console.log('Application and simulated payment OK');
    await page.getByText('Check your policy status',{exact:true}).first().click();
    await page.locator('a[href*="/policies/"]').first().click();
    await page.waitForURL(/\/policies\/.+\/card/);
    await visible('DEMO POLICY');
    await page.locator('a[href*="/verify/"]').waitFor();
    await shot('policy');
    const download = page.waitForEvent('download');
    await button('Download PDF card').click();
    const pdf = await download;
    assert.match(pdf.suggestedFilename(),/\.pdf$/);
    assert.equal(await pdf.failure(),null);
    await page.locator('a[href*="/verify/"]').first().click();
    await page.waitForURL(/\/verify\//);
    await visible('DEMO-POL-');
    await visible('DEMO POLICY');
    await shot('qr');
    console.log('Policy card and QR result OK');
    await open('/en/complaints');
    await page.locator('textarea[name=description]').fill('Synthetic delayed payment inquiry');
    const created = page.waitForResponse(r=>r.url().endsWith('/complaints') && r.request().method()==='POST');
    await button('Submit').click();
    const ticketResult = await created;
    assert.ok(ticketResult.ok());
    const ticketId = (await ticketResult.json()).data;
    await visible(ticketId);
    console.log('Complaint submission OK');
    await open('/en/claims/new');
    await button('Continue').click();
    await page.getByText('Personal Accident Micro').first().click();
    await button('Continue').click();
    await page.locator('textarea').fill('Sample accident during demo session');
    await button('Attach synthetic accident report').click();
    await button('Review').click();
    const submitted = page.waitForResponse(r=>/\/claims\/[^/]+\/submit$/.test(r.url()) && r.request().method()==='POST');
    await button('Submit claim').click();
    const submission = await submitted;
    assert.ok(submission.ok());
    const id = (await submission.json()).data.id;
    await page.waitForURL(/\/claims$/);
    console.log('Claim submitted OK');
    const staff = async (identifier,dashboard,pw=password) => {
      const p = await browser.newPage({viewport:{width:1366,height:900},serviceWorkers:'block'});
      await p.route('**/*', route=>routes.includes(new URL(route.request().url()).origin)?route.continue():route.abort());
      p.on('pageerror',e=>errors.push(e.name));
      p.on('response',r=>{if(r.status()>=400 && r.url().startsWith(routes[2]))console.log('Staff API',new URL(r.url()).pathname.replace(/[0-9a-f-]{20,}/g,'[ref]'),r.status())});
      await p.goto(base+'/en/login',{waitUntil:'domcontentloaded'});
      await p.waitForTimeout(800);
      await p.getByRole('button',{name:'Email address'}).click();
      await p.locator('#email').fill(identifier);
      await p.locator('#password').fill(pw);
      await p.locator('button[type=submit]').click();
      await p.waitForURL('**/'+dashboard+'/dashboard');
      await p.getByText('Prototype demo',{exact:false}).first().waitFor();
      console.log(dashboard,'dashboard OK');
      return p;
    };
    const officer = await staff('claims@demo.invalid','insurer');
    const review = async (name,note) => {
      await officer.goto(base+'/en/insurer/claims/'+id,{waitUntil:'domcontentloaded'});
      await officer.locator('#decision-notes').fill(note);
      const decision = officer.waitForResponse(r=>r.url().endsWith('/decision') && r.request().method()==='POST');
      await officer.getByRole('button',{name,exact:true}).click();
      assert.ok((await decision).ok());
    };
    await review('Request info','Supply the synthetic report for review');
    await open('/en/claims/'+id);
    await visible('Supply the synthetic report for review');
    const added = page.waitForResponse(r=>r.url().endsWith('/documents') && r.request().method()==='POST');
    await button('Attach synthetic accident report').click();
    assert.ok((await added).ok());
    await review('Approve','Synthetic evidence accepted for this example');
    await open('/en/claims/'+id);
    await visible('Settlement has not been confirmed');
    await shot('claim-review');
    console.log('Insurer information request, supplement and approval OK');
    const agent = await staff('agent@demo.invalid','agent');
    await agent.locator('input[inputmode=tel]').first().fill('+250780000001');
    await agent.locator('#product-plan option').nth(1).waitFor({state:'attached'});
    await agent.selectOption('#product-plan',{index:1});
    for(const box of await agent.locator('fieldset input').all()) await box.check();
    await agent.getByRole('button',{name:'Start application',exact:true}).first().click();
    await agent.getByText('Application created successfully.').first().waitFor();
    console.log('Assisted enrollment OK');
    if (process.env.PLATFORM_ADMIN_PASSWORD) {
      const admin = await staff('platform@demo.invalid','admin',process.env.PLATFORM_ADMIN_PASSWORD);
      await admin.goto(base+'/en/complaints',{waitUntil:'domcontentloaded'});
      const ticket = admin.locator('article').filter({hasText:ticketId}).first();
      await ticket.locator('select').selectOption('RESOLVED');
      await ticket.locator('textarea').fill('Sample payment reviewed');
      await ticket.getByRole('button',{name:'Submit'}).click();
      await ticket.getByText('Sample payment reviewed').first().waitFor();
      console.log('Admin resolution OK');
    }
    assert.deepEqual(errors,[]);
  } catch (e) {
    console.log(e.message.split('\n')[0].slice(0,160));
    console.log('Failed step',new URL(page.url()).pathname.replace(/[0-9a-f-]{20,}/g,'[ref]'),e.name,errors);
    console.log((await page.locator('body').innerText()).replace(/[0-9a-f-]{20,}/gi,'[ref]').slice(-460));
    await shot('failure').catch(()=>{});
    throw new Error('Browser journey failed at '+e.stack.split('\n').find(l=>l.includes('demo-smoke.cjs:')));
  }
}
(async()=>{
  assert.ok(password);
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  try { await exercise(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e.message.slice(0,220));process.exitCode=1});
