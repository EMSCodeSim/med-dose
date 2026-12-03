import assert from "node:assert/strict";
import {createServer} from "vite";
import {Window} from "happy-dom";
import React,{act} from "react";
import {createRoot} from "react-dom/client";

const win=new Window({url:"http://localhost/"});
for(const name of ["window","document","navigator","sessionStorage","localStorage","HTMLElement","HTMLInputElement","history"])
  Object.defineProperty(globalThis,name,{configurable:true,value:name==="window"?win:win[name]});
globalThis.requestAnimationFrame=win.requestAnimationFrame.bind(win);
globalThis.cancelAnimationFrame=win.cancelAnimationFrame.bind(win);
globalThis.Event=win.Event;
globalThis.InputEvent=win.InputEvent;
globalThis.scrollTo=()=>{};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.fetch=async()=>{throw new Error("Offline test")};
const server=await createServer({configFile:"vite.fast-field.config.ts",server:{middlewareMode:true},appType:"custom",logLevel:"silent"});
const host=document.createElement("div");document.body.append(host);const root=createRoot(host);
const click=async(fragment)=>{
  const button=[...host.querySelectorAll("button")].find(item=>!item.disabled&&item.textContent.includes(fragment));
  assert.ok(button,`Available enabled button contains "${fragment}"`);
  await act(async()=>{button.click();await new Promise(resolve=>setTimeout(resolve,30))});
  return button;
};

try{
  const {default:MedicationEngine}=await server.ssrLoadModule("/src/MedicationEngine.tsx");
  const {fieldMedicationDefinition}=await server.ssrLoadModule("/src/expandedFieldMedicationDefinitions.ts");

  const amio=fieldMedicationDefinition("amiodarone");
  const path=amio.paths.find(p=>p.linkedDose?.windowMinutes);
  assert.ok(path);
  const entries=[];
  await act(async()=>root.render(React.createElement(MedicationEngine,{
    medication:{...amio,paths:[path]},close:()=>{},record:e=>entries.push(e),openProtocol:()=>{},
    initialMeasurements:{age:"40",ageUnit:"years",weight:"80",weightUnit:"kg",weightSource:"synthetic"},
  })));
  const clickEl=async(node)=>{assert.ok(node);await act(async()=>{node.click();await new Promise(r=>setTimeout(r,30))})};
  await click("Adult refractory/recurrent VF/VT arrest");
  await clickEl(host.querySelector(".route-options button"));
  await clickEl([...host.querySelectorAll(".concentration-options button")].find(b=>!b.textContent.includes("Different")));
  await clickEl(host.querySelector(".safety-master-confirm input"));
  await clickEl(host.querySelector(".linked-dose-sequence .initial-record-dose"));
  assert.equal(entries.length,1);
  assert.equal(host.querySelector(".linked-dose-sequence .initial-record-dose").disabled,true);
  const realNow=Date.now;
  Date.now=()=>entries[0].time+4*60_000;
  try{
    await act(async()=>win.dispatchEvent(new win.Event("focus")));
    assert.equal(host.querySelector(".linked-dose-sequence .initial-record-dose").disabled,false,"Available during the configured window");
    Date.now=()=>entries[0].time+6*60_000;
    // A delayed UI tick must not allow a late click to record anything.
    await clickEl(host.querySelector(".linked-dose-sequence .initial-record-dose"));
    assert.equal(entries.length,1);
    await act(async()=>win.dispatchEvent(new win.Event("focus")));
    const btn=host.querySelector(".linked-dose-sequence .initial-record-dose");
    assert.equal(btn.disabled,true);
    assert.match(host.textContent,/Window elapsed/i);
    await clickEl(btn);
    assert.equal(entries.length,1);
    console.log("Linked second dose: disabled before minimum, unavailable after configured window.");
  }finally{Date.now=realNow}
  const {canOpenPublishedFieldMedication}=await server.ssrLoadModule("/src/medicationApprovalStatus.ts");
  const approved={medicationId:"synthetic",state:"approved",protocolRevision:"July 2026",clinicalRevision:1};
  const current={protocolRevision:"July 2026",medicationIds:["synthetic"]};
  assert.equal(canOpenPublishedFieldMedication("synthetic",current,approved),true);
  for(const state of ["not-reviewed","in-review","changes-pending","overdue","due-soon"]){
    assert.equal(canOpenPublishedFieldMedication("synthetic",current,{...approved,state}),false);
  }
  assert.equal(canOpenPublishedFieldMedication("synthetic",null,approved),false);
  assert.equal(canOpenPublishedFieldMedication("synthetic",{...current,protocolRevision:"July 2025"},approved),false);
  assert.equal(canOpenPublishedFieldMedication("synthetic",{...current,medicationIds:[]},approved),false);
  assert.equal(canOpenPublishedFieldMedication("different",current,approved),false);
  console.log("Field approval gate rejects pending, stale, missing and unpublished medications.");

  const {offlineVerificationKey,hasVerifiedOfflineFiles,OFFLINE_BUNDLE_VERSION}=await server.ssrLoadModule("/src/offlineReadiness.ts");
  const record={bundleVersion:OFFLINE_BUNDLE_VERSION,releaseVersion:7,cachedFiles:11,verifiedAt:1000};
  assert.equal(offlineVerificationKey(null,7),null);
  assert.equal(offlineVerificationKey(record,8),null);
  assert.equal(offlineVerificationKey({...record,bundleVersion:"old"},7),null);
  assert.ok(offlineVerificationKey(record,7));
  let missing="/assets/app.css";
  const validName=`metro-med-dose-v${OFFLINE_BUNDLE_VERSION}-safety-checks`;
  globalThis.caches={
    keys:async()=>[validName],
    match:async (path,{cacheName})=>{
      assert.equal(cacheName,validName);
      if(path===missing)return undefined;
      return new Response(path==="/"?'<script src="/assets/app.js"></script><link href="/assets/app.css" rel="stylesheet">':"cached");
    }
  };
  assert.equal(await hasVerifiedOfflineFiles(),false);
  missing="";
  assert.equal(await hasVerifiedOfflineFiles(),true);
  globalThis.caches.keys=async()=>["metro-med-dose-v70-old"];
  assert.equal(await hasVerifiedOfflineFiles(),false);
  console.log("Offline verification rejects absent records, stale release or bundle, and missing cached assets.");
}finally{
  await act(async()=>root.unmount());
  await server.close();
  await win.happyDOM.close();
}
