// US-ACTIVITY-FEED in a Query Template (the case page's Recent activity and
// All activity): closing a card's Edit note or Edit task popup, saved or
// not, reads the feed again. It used to take the feed for a list row and
// remove it, leaving the section blank (owner, 5 December 2026).
// US_THEME_JS=<path> runs the test against another copy of zUnionSuite.js.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('../.tmp-iqa-integration/node_modules/playwright');
const read=p=>fs.readFileSync(p,'utf8');
const folder='$/Test/Activity';
const feed=`<div class="us-activity-feed" data-us-activity-folder="${folder}" data-us-activity-details-folder="${folder}"
  data-us-activity-filter="CaseNum" data-us-activity-value="230" data-us-activity-days="0" data-us-activity-today="2026-12-05">
  <ul class="us-activity__sources" hidden>
    <li data-source="notes" data-query="Notes" data-details="Notes Details" data-type="note" data-record-edit="cases.edit-note" data-record-edit-task="cases.edit-task"></li>
  </ul>
</div>`;
// A Query Template Display of one record, with an iPart CSS class wrapper.
const html=`<!doctype html><html><body><form><input type="hidden" id="__RequestVerificationToken" value="fixture-token">
<div class="ContentItemContainer" id="ste_container_ciRecentActivity"><div class="us-case-recent">
  <div class="panel"><div class="panel-heading"><h2 class="panel-title">Recent activity</h2></div>
  <div class="panel-body-container"><div class="panel-body">
    <div class="QueryTemplateSet" id="RecentSet"><section data-item="1">${feed}</section></div>
  </div></div></div>
</div></div></form></body></html>`;
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://theme.test/**',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://theme.test/Cases_ManageCase?CaseID=C230&CaseNum=230');
  await page.evaluate(([folder,html])=>{
   window.notes=[
    {ActivityKey:'501',ActivityDate:'2026-12-04T09:00:00',Subject:'Call the member',Summary:'',Detail:'',CreatedBy:'James Driscoll',Priority:'',FollowUpRequired:'true',RecordUrl:'/record/501'},
    {ActivityKey:'502',ActivityDate:'2026-12-03T09:00:00',Subject:'File note',Summary:'',Detail:'',CreatedBy:'James Driscoll',Priority:'',RecordUrl:'/record/502'}];
   window.detailReads=0;
   window.fetch=async input=>{
    const url=new URL(input,location.href);
    // The page itself, as a Query Template refresh reads it.
    if(!url.searchParams.get('QueryName'))return {ok:true,status:200,redirected:false,url:url.href,headers:{get:()=>'text/html'},text:async()=>html};
    const name=url.searchParams.get('QueryName').slice(folder.length+1);
    let rows=name==='Notes'?window.notes:[];
    if(name==='Notes Details'){window.detailReads+=1;rows=window.notes.filter(row=>row.ActivityKey===url.searchParams.get('ActivityKey'));}
    return {ok:true,status:200,json:async()=>({TotalCount:rows.length,HasNext:false,Items:{$values:rows}})};
   };
   // The native popup: kept so the test can close it as iMIS would.
   window.dialogs=[];
   window.ShowDialog_NoReturnValue=(...args)=>window.dialogs.push(args);
  },[folder,html]);
  await page.addStyleTag({content:read('Theme/UnionSuite/zUnionSuite.css')});
  await page.addScriptTag({content:read(process.env.US_THEME_JS||'Theme/UnionSuite/zUnionSuite.js')});
  await page.addScriptTag({content:read('Theme/UnionSuite/Scripts/ActionDefinitions.js')});

  const card=id=>page.locator(`[data-us-activity-id="notes:${id}"]`);
  const openCard=async id=>{
   await card(id).waitFor();
   if(await card(id).locator('.us-record__toggle').getAttribute('aria-expanded')!=='true')await card(id).locator('.us-record__toggle').click();
  };
  // Open the popup from a card's edit button, then close it unsaved.
  const editAndClose=async id=>{
   const before=await page.evaluate(()=>window.dialogs.length);
   await card(id).locator('.us-record__edit').click();
   await page.waitForFunction(count=>window.dialogs.length>count,before);
   await page.evaluate(()=>{
    const call=window.dialogs[window.dialogs.length-1];
    const close=call.find(value=>typeof value==='function'&&value.name==='close')||call[11];
    close(null,null);
   });
  };

  // A follow-up task's card offers Edit task; a plain note's, Edit note.
  await openCard('501');
  await openCard('502');
  assert.equal((await card('501').locator('.us-record__edit').innerText()).trim(),'Edit task');
  assert.equal((await card('502').locator('.us-record__edit').innerText()).trim(),'Edit note');
  const readsBefore=await page.evaluate(()=>window.detailReads);

  // Closed without saving: the feed is still there, with its cards.
  await editAndClose('501');
  await page.waitForFunction(reads=>window.detailReads>reads||!document.querySelector('.us-activity-feed'),readsBefore);
  assert.equal(await page.locator('#ste_container_ciRecentActivity .us-activity-feed').count(),1,'the feed is still in its section');
  await card('501').waitFor();
  assert.equal(await page.locator('[data-us-activity-id]').count(),2,'both cards are shown');
  assert.equal(await card('501').locator('.us-record__toggle').getAttribute('aria-expanded'),'true','the edited card is still open');
  assert.equal(await page.locator('#RecentSet > section').count(),1,'the template row is intact');

  // Saved: the card shows what the record now says.
  await page.evaluate(()=>{window.notes[1].Subject='File note, corrected';});
  await editAndClose('502');
  await page.waitForFunction(()=>document.querySelector('[data-us-activity-id="notes:502"] .us-record__title')?.textContent==='File note, corrected');
  assert.equal(await page.locator('[data-us-activity-id]').count(),2,'both cards are shown after a save');

  assert.deepEqual(errors,[],'no page errors');
  console.log('activity feed edit refresh: ok');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
