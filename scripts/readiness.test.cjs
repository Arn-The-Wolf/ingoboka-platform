const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const en = require('../src/i18n/messages/en.json');
const rw = require('../src/i18n/messages/rw.json');
const read = path => fs.readFileSync('src/' + path, 'utf8');

// Load the project's TypeScript modules with isolated transport and translation adapters.
function load(path, deps = {}) {
  const source = ts.transpileModule(read(path), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX
  }, fileName: path }).outputText;
  const exports = {};
  new Function('exports','require', source)(exports, key => deps[key] ?? require(key));
  return exports;
}
function strings(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key,value]) => typeof value === 'string'
    ? [[prefix + key,value]] : strings(value,prefix + key + '.'));
}
test('both dictionaries have matching keys and interpolation parameters', () => {
  const schema = obj => Object.fromEntries(strings(obj).map(([key,value]) =>
    [key,(value.match(/\{\w+\}/g) || []).sort()]));
  assert.deepEqual(schema(en), schema(rw));
});
for (const [locale, messages] of Object.entries({en,rw})) {
  const deps = {
    'next-intl': {useTranslations: ns => key => messages[ns][key], useLocale: () => locale},
    '@/lib/mode': {demo:true}, '@/i18n/routing': { Link:'a' }
  };
  test(locale + ' shows demo warnings and hides banner for live configuration', () => {
    const notice = load('components/demo-notice.tsx',deps).DemoNotice;
    for (const [key,props] of [['banner',{}],['policy',{policy:true}],['upload',{upload:true}]]) {
      assert.ok(renderToStaticMarkup(React.createElement(notice, props)).includes(messages.safety[key]));
    }
    deps['@/lib/mode'].demo = false;
    assert.equal(renderToStaticMarkup(React.createElement(notice)), '');
    deps['@/lib/mode'].demo = true;
  });
  test(locale + ' consent is initially unchecked', () => {
    const form = load('components/application-consent.tsx',deps).ApplicationConsent;
    const html = renderToStaticMarkup(React.createElement(form,{onChange:()=>{}}));
    assert.equal(html.match(/type="checkbox"/g).length,3);
    assert.doesNotMatch(html,/checked/);
  });
  test(locale + ' illustrative pricing and no unconfirmed family limit', () => {
    assert.match(messages.landing.products.fromPrice,/\{price\}/);
    assert.doesNotMatch(messages.landing.products.familyHealth.description,/\d|four|five|bane|batanu/i);
    assert.doesNotMatch(JSON.stringify(messages.landing),/48h|trusted by|BNR approved|guaranteed payout/i);
    for (const key of ['payment','terms','share','demo','settlement','help','pending']) assert.ok(messages.safety[key]);
  });
}
const m = load('lib/api/mappers.ts');
test('public QR mapping never validates a demo or returns holder details', () => {
  const qr = m.mapPublicVerification({demo:true,valid:true,holderName:'Private',status:'CANCELLED'});
  assert.equal(qr.valid,false);
  assert.equal(qr.recordStatus,'CANCELLED');
  assert.equal(qr.holderName,undefined);
});
test('roles and information requests map to the correct portal and timeline', () => {
  assert.equal(m.mapBackendRole('CLAIMS_OFFICER'),'INSURER_CLAIMS_OFFICER');
  assert.equal(m.mapBackendRole('AGENT'),'AGENT');
  assert.equal(m.mapBackendRole('PLATFORM_ADMIN'),'PLATFORM_ADMIN');
  assert.equal(m.mapClaim({status:'INFORMATION_REQUIRED'}).status,'INFO_REQUESTED');
});
test('a polling timeout or failed status never triggers the sandbox callback', async () => {
  const apiClient = {get:async()=>({data:{status:'PENDING'}}),post:()=>assert.fail('No automatic confirmation')};
  const {paymentApi} = load('lib/api/payments.ts',{'./client':{apiClient}});
  const poll = () => paymentApi.pollUntilSettled('id',{intervalMs:1,maxAttempts:1});
  await assert.rejects(poll,/Awaiting confirmation/);
  for (const status of ['FAILED','REFUNDED','EXPIRED','CANCELLED']) {
    apiClient.get = async()=>({data:{status}});
    await assert.rejects(poll,/failed/);
  }
  apiClient.get = async()=>({data:{status:'SUCCESS'}});
  assert.equal(await poll(),'SUCCESS');
});
test('RWF and missing dates are displayed safely', () => {
  const u = load('lib/utils.ts');
  assert.match(u.formatCurrency(2500),/RWF.*2,500|2,500.*RWF/);
  assert.equal(u.formatDate(''),'—');
});
test('all route groups include a demo indicator and complaint links are localized', () => {
  for (const role of ['citizen','auth','marketing','agent','admin','insurer'])
    assert.match(read('app/[locale]/('+role+')/layout.tsx'), /<DemoNotice/);
  assert.match(read('components/demo-notice.tsx'), /href="\/complaints"/);
  assert.ok(read('app/[locale]/complaints/page.tsx').includes('useTranslations'));
});
