import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {Window} from 'happy-dom';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';

const win=new Window({url:'http://localhost/'});
for(const name of ['window','document','navigator','sessionStorage','localStorage','HTMLElement','HTMLInputElement','history'])Object.defineProperty(globalThis,name,{configurable:true,value:name==='window'?win:win[name]});
globalThis.requestAnimationFrame=win.requestAnimationFrame.bind(win);
globalThis.cancelAnimationFrame=win.cancelAnimationFrame.bind(win);
globalThis.scrollTo=()=>{};
globalThis.addEventListener=win.addEventListener.bind(win);
globalThis.removeEventListener=win.removeEventListener.bind(win);
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.fetch=async()=>{throw new Error('Offline test')};
const server=await createServer({configFile:'vite.fast-field.config.ts',server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
const click=async(text)=>{const buttons=[...host.querySelectorAll('button')];const button=buttons.find(x=>x.textContent.trim()===text)||buttons.find(x=>!x.disabled&&x.textContent.includes(text));assert.ok(button,`Missing button: ${text}`);assert.equal(button.disabled,false,`Disabled button: ${text}`);await act(async()=>{button.click();await new Promise(r=>setTimeout(r,30))})};
const clickFentanylAdultPain=async()=>{
  const routeButtons=[...host.querySelectorAll('button')].filter(x=>!x.disabled&&/Approved route|Changes dose pathway/i.test(x.textContent));
  if(routeButtons.length)return;
  const adultButtons=[...host.querySelectorAll('.indication-age-group.adult button')].filter(x=>!x.disabled);
  const button=adultButtons.find(x=>/moderate to severe pain/i.test(x.textContent))||adultButtons[0];
  assert.ok(button,'Adult fentanyl pain pathway is available');
  await act(async()=>{button.click();await new Promise(r=>setTimeout(r,30))});
};
const confirmConcentration=async()=>{
  assert.ok(host.textContent.includes('Confirm medication concentration')||host.textContent.includes('Select concentration'),'Dedicated concentration screen is rendered');
  const buttons=[...host.querySelectorAll('.concentration-options button')];
  const different=buttons.find(x=>!x.disabled&&x.textContent.includes('Different concentration'));
  const defaultButton=buttons.find(x=>!x.disabled&&x!==different);
  if(defaultButton){
    await act(async()=>{defaultButton.click();await new Promise(r=>setTimeout(r,30))});
    return;
  }
  assert.ok(different,'Dedicated concentration confirmation offers a default or different concentration');
  await act(async()=>{different.click();await new Promise(r=>setTimeout(r,30))});
  const input=host.querySelector('.builder-custom input[inputmode="decimal"]');
  assert.ok(input,'Custom concentration input is available');
  await act(async()=>{const setter=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value')?.set;setter?.call(input,'50');input.dispatchEvent(new win.Event('input',{bubbles:true}));input.dispatchEvent(new win.Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,30))});
  const confirm=[...host.querySelectorAll('.builder-custom input[type=checkbox]')].find(x=>!x.disabled);
  assert.ok(confirm,'Custom concentration can be explicitly confirmed');
  await act(async()=>{confirm.click();await new Promise(r=>setTimeout(r,30))});
};
const confirmSafety=async()=>{
  assert.equal(host.querySelector('.safety-concentration-check'),null,'Concentration is not repeated on the safety screen');
  assert.equal(host.querySelector('.required-concentration-safety-check'),null,'Concentration is not an item in the contraindication checklist');
  assert.ok(host.textContent.includes('Review contraindications and safety'),`Contraindication review is a separate screen: ${host.textContent.slice(-1200)}`);
  const safetyCheckbox=[...host.querySelectorAll('input[type=checkbox]')].find(x=>!x.disabled);
  assert.ok(safetyCheckbox,'Safety confirmation is available');
  await act(async()=>{safetyCheckbox.click();await new Promise(r=>setTimeout(r,30))});
};
try{
  const {default:FieldApp}=await server.ssrLoadModule('/src/FieldApp.tsx');
  await act(async()=>{root.render(React.createElement(FieldApp));await new Promise(r=>setTimeout(r,30))});
  assert.equal(host.querySelectorAll(".field-med-card").length,0,"Unverified fresh devices list no medications");
  await act(async()=>root.render(null));
  const now=Date.now(),approvedAt=now-1000;
  const signatures={owner:{reviewer:"Fixture A",approvedAt},lineSafety:{reviewer:"Fixture B",approvedAt},medicalDirector:{reviewer:"Fixture C",approvedAt}};
  const history={completedAt:approvedAt,clinicalRevision:1,protocolRevision:"July 2026",signatures};
  localStorage.setItem("metro-med-dose-live-release-v1",JSON.stringify({version:7,publishedAt:new Date(now).toISOString(),protocolRevision:"July 2026",medicationCount:3,medicationIds:["fentanyl","ketamine","adenosine"]}));
  localStorage.setItem("metro-med-dose-admin-medication-state-v1",JSON.stringify({
    fentanyl:{medicationId:"fentanyl",clinicalRevision:1,protocolRevision:"July 2026",history:[history]},
    ketamine:{medicationId:"ketamine",clinicalRevision:1,protocolRevision:"July 2026",history:[history]},
    adenosine:{medicationId:"adenosine",clinicalRevision:1,protocolRevision:"July 2026",history:[history],reviewStartedAt:now},
  }));
  await act(async()=>{root.render(React.createElement(FieldApp));await new Promise(r=>setTimeout(r,30))});
  assert.equal(host.querySelectorAll(".field-med-card").length,2,"Only the currently approved published medications are shown");
  assert.ok(!host.textContent.includes("ADENOSINE"),"Pending medication is not exposed in Field Mode");
  await act(async()=>{[...host.querySelectorAll('.field-med-card')].find(x=>x.textContent.includes('FENTANYL')).click();await new Promise(r=>setTimeout(r,30))});
  await clickFentanylAdultPain();
  await click('IV/IOApproved route');
  await click('Adult 12–65');
  await click('Kilograms (kg)');
  await click('80kg');
  await confirmConcentration();
  await confirmSafety();
  assert.ok(host.textContent.includes('GIVE 100 mcg'));
  await click('GIVE NOW');
  assert.ok(host.textContent.includes('Report (1)'));
  assert.ok(host.textContent.includes('DOSE 1 GIVEN'));
  assert.ok(host.textContent.includes('AVAILABLE IN'),'Repeat timer is running before reset');
  await click('New Calculation');
  const openMedication=async(name)=>{await act(async()=>{const card=[...host.querySelectorAll('.field-med-card')].find(x=>x.textContent.includes(name));assert.ok(card);card.click();await new Promise(r=>setTimeout(r,30))})};
  await openMedication('FENTANYL');
  assert.equal(host.querySelector('.final-dose-display'),null);
  assert.ok(!host.textContent.includes('GIVE 100 mcg'),'Previous result is gone');
  assert.ok(!host.textContent.includes('DOSE 1 GIVEN'),'Previous repeat history is gone');
  await clickFentanylAdultPain();
  await click('IV/IOApproved route');
  assert.ok(host.textContent.includes('Select patient age group'),'Every new calculation requires fresh age');
  assert.ok(!host.textContent.includes('80 kg'),'Previous patient weight does not carry forward');
  await click('Adult 12–65');
  assert.equal(host.querySelector('.selected-calculation-weight'),null,'Old weight did not carry');
  await click('Kilograms (kg)');
  await click('70kg');
  await confirmConcentration();
  await confirmSafety();
  assert.ok(host.textContent.includes('GIVE NOW'),'Fresh patient can complete a new calculation');
  assert.ok(!host.textContent.includes('AVAILABLE IN'),'Repeat timer was reset');
  await click('New Calculation');
  await openMedication('KETAMINE');
  assert.ok(!host.textContent.includes('70 kg'),'Medication B starts with no inherited patient');
  await click('New Calculation');
  await openMedication('FENTANYL');
  await clickFentanylAdultPain();
  await click('IV/IOApproved route');
  assert.ok(host.textContent.includes('Select patient age group'),'Fresh-patient rule remains active for later calculations');

  const {copyPatientMeasurements,hasPatientMeasurements}=await server.ssrLoadModule('/src/calculationPatient.ts');
  const dirty={age:'6',ageUnit:'months',weight:'6.5',weightUnit:'kg',weightSource:'Pink length-based band',route:'IN',dose:50,halfDose:true,safety:true,timer:99};
  const copied=copyPatientMeasurements(dirty);
  assert.deepEqual(Object.keys(copied).sort(),['age','ageUnit','weight','weightSource','weightUnit'].sort());
  assert.equal(copied.ageUnit,'months');assert.equal(copied.weightSource,'Pink length-based band');
  dirty.weight='80';assert.equal(copied.weight,'6.5','Reuse is a snapshot');
  assert.equal(hasPatientMeasurements(null),false);
  assert.equal(hasPatientMeasurements({...copied,age:'',weight:''}),false);
  console.log('Calculation-state integration passed: dedicated concentration step, separate safety confirmation, fresh-patient reset, result/repeat reset, and age/weight isolation.');
}finally{await act(async()=>root.unmount());await server.close();await win.happyDOM.close()}
