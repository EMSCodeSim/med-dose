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
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const server=await createServer({configFile:"vite.fast-field.config.ts",server:{middlewareMode:true},appType:"custom",logLevel:"silent"});
const host=document.createElement("div");document.body.append(host);
const root=createRoot(host);
const clickElement=async element=>{assert.ok(element,host.textContent.slice(-500));await act(async()=>element.click())};
const click=async(selector,label)=>clickElement([...host.querySelectorAll(selector)].find(b=>!b.disabled&&(!label||b.textContent.includes(label))));
const options=()=>[...host.querySelectorAll(".concentration-options button")].map(b=>b.textContent);
try{
  const {fieldMedicationDefinition}=await server.ssrLoadModule("/src/expandedFieldMedicationDefinitions.ts");
  const {default:MedicationEngine,genericEligibilityReason}=await server.ssrLoadModule("/src/MedicationEngine.tsx");
  const {fieldFormulationPolicy,matchesFieldFormulation}=await server.ssrLoadModule("/src/fieldFormulationSafety.ts");
  let count=0;
  const events=[];
  const load=async(id,paths,age="35",weight="80")=>{
    const med=fieldMedicationDefinition(id);
    await act(async()=>root.render(React.createElement(MedicationEngine,{key:++count,
      medication:{...med,paths:paths?med.paths.filter(p=>paths.includes(p.id)):med.paths},
      initialMeasurements:{age,ageUnit:"years",weight,weightUnit:"kg",weightSource:"synthetic test only"},
      close:()=>{},record:entry=>events.push(entry),openProtocol:()=>{},
    })));
  };
  const selectSingle=async()=>{await click(".indication-options button, .builder-options button");await click(".route-options button")};

  const dextrose=fieldMedicationDefinition("dextrose");
  assert.deepEqual(dextrose.paths.map(p=>p.id),["adult-d10","ped-d10","newborn-d10","newborn-gel"]);
  await load("dextrose",["adult-d10"]);await selectSingle();
  assert.equal(options().length,1);assert.match(options()[0],/D10W/);
  assert.ok(!options().some(x=>/D50|Different concentration/.test(x)));
  await click(".concentration-options button");
  await clickElement(host.querySelector(".safety-master-confirm input"));
  assert.match(host.querySelector(".dashboard-dose-answer").textContent,/DRAW\s*250 mL/i,"D10 remains usable.");

  const {CLINICAL_OVERRIDE_KEY}=await server.ssrLoadModule("/src/adminMedicationStore.ts");
  const retired={...dextrose.paths[0],id:"adult-d50",label:"D50 bolus",agent:"Dextrose 50%"};
  localStorage.setItem(CLINICAL_OVERRIDE_KEY,JSON.stringify({dextrose:{...dextrose,paths:[...dextrose.paths,retired],concentrations:[
    {label:"D50W",concentration:500,concentrationUnit:"mg/mL"},
    {label:"D10W",concentration:100,concentrationUnit:"mg/mL"},
  ]}}));
  assert.ok(!fieldMedicationDefinition("dextrose").paths.some(p=>p.id===retired.id),"A cached release cannot revive a retired pathway.");
  await load("dextrose",["adult-d10"]);await selectSingle();
  assert.deepEqual(options().length,1);assert.match(options()[0],/D10W/);
  localStorage.setItem(CLINICAL_OVERRIDE_KEY,JSON.stringify({dextrose:{...dextrose,paths:[retired]}}));
  assert.equal(fieldMedicationDefinition("dextrose"),null,"No active option is available when the stored release contains only D50.");
  localStorage.removeItem(CLINICAL_OVERRIDE_KEY);

  await load("calcium",["gluconate-hyperk"]);await selectSingle();
  assert.equal(options().length,1);assert.match(options()[0],/Calcium gluconate/i);
  assert.ok(!options().some(x=>/chloride|Different concentration/i.test(x)));
  const calcium=fieldFormulationPolicy("calcium","gluconate-ccb-ped");
  assert.equal(matchesFieldFormulation(calcium,"Calcium chloride",100,"mg"),false,"Equal numeric strengths are not interchangeable salts.");
  assert.equal(matchesFieldFormulation(calcium,"Calcium gluconate",100,"mg"),true);

  await load("epinephrine",null);
  assert.match(host.textContent,/Pulseless arrest/i,"Initial stock must not hide arrest.");
  await click(".indication-options button, .builder-options button","Pulseless arrest");await click(".route-options button");
  assert.equal(options().length,1);assert.match(options()[0],/0\.1 mg\/mL/);
  assert.ok(!options().some(x=>/Different concentration/.test(x)));
  await load("epinephrine",["allergy-adult"]);await selectSingle();
  assert.equal(options().length,1);assert.match(options()[0],/^1 mg\/mL/);
  await load("epinephrine",["push-dose"]);await selectSingle();
  assert.match(host.textContent,/NO MATCHING FORMULATION/);
  assert.equal(options().length,0);
  assert.equal(host.querySelector(".dashboard-give-now-inline"),null);

  for(const [med,path,age,kg] of [
    ["epinephrine","allergy-ped-large",8,15],["epinephrine","allergy-ped-small",8,35],
    ["epinephrine","allergy-ped-small",8,25],["epinephrine","allergy-ped-large",8,25],
    ["atropine","poison-ped",8,40],["dextrose","ped-d10",8,50],
  ]){
    const p=fieldMedicationDefinition(med).paths.find(x=>x.id===path);
    assert.ok(genericEligibilityReason(p,age,kg),`Reject invalid or unresolved weight for ${path}`);
  }
  for(const [med,path,age] of [["ondansetron","ond-ped-under6m","0.25"],["ipratropium","ped-under1","0.75"]]){
    await load(med,[path],age,"7");await selectSingle();
    assert.match(host.textContent,/CONTACT BASE/);
    assert.equal(host.querySelector(".dashboard-give-now-inline"),null);
  }
  assert.equal(fieldMedicationDefinition("naloxone").paths.find(x=>x.id==="severe").patient,"adult");
  assert.equal(fieldMedicationDefinition("methylprednisolone").paths.find(x=>x.id==="addisonian-ped").formula.kind,"perKg");

  await load("albuterol",["bronchospasm"]);await selectSingle();await click(".input-guidance button");
  await clickElement(host.querySelector(".safety-master-confirm input"));
  await clickElement(host.querySelector(".dashboard-give-now-inline"));
  assert.equal(events.length,1);
  const realNow=Date.now;
  Date.now=()=>events[0].time+6*60_000;
  try{
    await act(async()=>win.dispatchEvent(new win.Event("focus")));
    assert.equal(host.querySelector(".dashboard-next-dose-action")?.disabled,true,"Elapsed timer alone does not unlock another nebulizer treatment.");
    await clickElement(host.querySelector(".builder-confirm input"));
    assert.equal(host.querySelector(".dashboard-next-dose-action")?.disabled,false,"Completed and reassessed treatment unlocks the existing repeat when the minimum interval is met.");
  }finally{Date.now=realNow}
  console.log("Verified concentration and salt guards, arrest menu, weight cutoffs, Base-only notices, and nebulizer completion.");
}finally{
  await act(async()=>root.unmount());await server.close();await win.happyDOM.close();
}
