// US-ACTIVITY-FEED and US-NOTES-RESTRICTED: a restricted note's card stays
// shut (no toggle, no details, no Edit note) until Show note has let the
// user read it; a refused check leaves it shut (owner, 5 December 2026).
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('../.tmp-iqa-integration/node_modules/playwright');
const read=p=>fs.readFileSync(p,'utf8');
const folder='$/Test/Activity';
const html=`<!doctype html><html><body><form><input type="hidden" id="__RequestVerificationToken" value="fixture-token">
<div class="us-activity-feed" data-us-activity-folder="${folder}" data-us-activity-details-folder="${folder}"
  data-us-activity-filter="CaseNum" data-us-activity-value="230" data-us-activity-days="0" data-us-activity-today="2026-12-05">
  <ul class="us-activity__sources" hidden>
    <li data-source="notes" data-query="Notes" data-details="Notes Details" data-type="note" data-restricted="Restricted" data-record-edit="cases.edit-note"></li>
  </ul>
</div></form></body></html>`;
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://theme.test/**',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://theme.test/Cases_ManageCase?CaseID=C230&CaseNum=230');
  await page.evaluate(folder=>{
   const notes=[
    {ActivityKey:'601',ActivityDate:'2026-12-05T10:00:00',Subject:'',Summary:'Restricted',Detail:'',CreatedBy:'James',Priority:'',RecordUrl:'/record/601'},
    {ActivityKey:'602',ActivityDate:'2026-12-04T10:00:00',Subject:'',Summary:'Restricted',Detail:'',CreatedBy:'James',Priority:'',RecordUrl:'/record/602'},
    {ActivityKey:'603',ActivityDate:'2026-12-03T10:00:00',Subject:'Open note',Summary:'Anyone on the case can read this.',Detail:'',CreatedBy:'James',Priority:'',RecordUrl:'/record/603'}];
   window.detailReads=[];
   window.fetch=async input=>{
    const url=new URL(input,location.href),name=url.searchParams.get('QueryName').slice(folder.length+1);
    let rows=name==='Notes'?notes:[];
    if(name==='Notes Details'){window.detailReads.push(url.searchParams.get('ActivityKey'));rows=notes.filter(row=>row.ActivityKey===url.searchParams.get('ActivityKey'));}
    return {ok:true,status:200,json:async()=>({TotalCount:rows.length,HasNext:false,Items:{$values:rows}})};
   };
  },folder);
  await page.addStyleTag({content:read('Theme/UnionSuite/zUnionSuite.css')});
  await page.addScriptTag({content:read('Theme/UnionSuite/zUnionSuite.js')});
  await page.addScriptTag({content:read('Theme/UnionSuite/Scripts/ActionDefinitions.js')});
  // 601 may be read; 602 may not.
  await page.evaluate(()=>window.UnionSuiteRestrictedNotes.defineLoader(async({ordinal})=>{
   if(ordinal==='601')return 'The restricted text.';
   throw Object.assign(new Error('denied'),{denied:true});
  }));

  const card=id=>page.locator(`[data-us-activity-id="notes:${id}"]`);
  const shut=async id=>assert.equal(await card(id).locator('.us-record__detail').isVisible(),false,id+' details are shut');
  await card('601').locator('.us-note__reveal').waitFor();

  // Locked: no toggle, and pressing the card's head opens nothing.
  for(const id of ['601','602']){
   assert.equal(await card(id).locator('.us-record__toggle').count(),0,id+' has no toggle');
   assert.equal(await card(id).getAttribute('data-us-record-locked'),'',id+' is marked locked');
   await card(id).locator('.us-record__tags').click();
   await shut(id);
   assert.equal(await card(id).locator('.us-record__edit').isVisible(),false,id+' Edit note is not shown');
  }
  assert.deepEqual(await page.evaluate(()=>window.detailReads),[],'no details were asked for');

  // An ordinary note opens as before.
  await card('603').locator('.us-record__toggle').click();
  await card('603').locator('.us-record__detail').waitFor({state:'visible'});

  // Refused: still shut.
  await card('602').locator('.us-note__reveal').click();
  await card('602').locator('.us-note__reveal-message').waitFor();
  assert.equal(await card('602').locator('.us-record__toggle').count(),0,'a refused note gets no toggle');
  await card('602').locator('.us-record__tags').click();
  await shut('602');

  // Allowed: the note shows, and the card can now open.
  await card('601').locator('.us-note__reveal').click();
  await card('601').locator('.us-note__unlocked-text').waitFor();
  assert.equal(await card('601').locator('.us-record__toggle').count(),1,'an unlocked note gets its toggle');
  assert.equal(await card('601').getAttribute('data-us-record-locked'),null);
  await shut('601');
  await card('601').locator('.us-record__toggle').click();
  await card('601').locator('.us-record__edit').waitFor({state:'visible'});
  assert.ok((await page.evaluate(()=>window.detailReads)).includes('601'),'its details load once opened');
  assert.ok(!(await page.evaluate(()=>window.detailReads)).includes('602'),'the refused note\'s details were never asked for');

  assert.deepEqual(errors,[],'no page errors');
  console.log('PASS activity restricted card: shut and without a toggle until Show note allows it; refused stays shut; ordinary notes open');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
