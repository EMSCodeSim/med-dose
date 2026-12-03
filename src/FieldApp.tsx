import {useCallback,useEffect,useMemo,useState} from "react";
import MedicationEngine from "./MedicationEngine";
import EncounterReport from "./EncounterReport";
import {fieldMedicationDefinition} from "./expandedFieldMedicationDefinitions";
import {CURRENT_DMP_PROTOCOL_REVISION} from "./medicationReleaseConfig";
import {canOpenPublishedFieldMedication,medicationApprovalStatus} from "./medicationApprovalStatus";
import {loadClinicalOverrides} from "./adminMedicationStore";
import {loadMedicationCatalogState} from "./medicationCatalogStore";
import {downloadLatestMedicationRelease,readFieldVisibility,readReleaseMeta,type ReleaseMeta} from "./medicationRelease";
import type {RecordedAdministration} from "./encounterTypes";
import InstallAppGuide from "./InstallAppGuide";
import OfflineSetup from "./OfflineSetup";
import {cacheAndVerifyOfflineFiles,hasVerifiedOfflineFiles,offlineVerificationKey,OFFLINE_BUNDLE_VERSION,readOfflineReady,saveOfflineReady,type OfflineReadyRecord} from "./offlineReadiness";
import {flushCalculationReportQueue} from "./calculationReportLog";
import "./fieldApp.css";

const categories:Record<string,string[]>={
  adenosine:["Adult","Peds","Cardiac"], albuterol:["Adult","Peds","Airway"], amiodarone:["Adult","Peds","Arrest","Cardiac"],
  ondansetron:["Adult","Peds"], droperidol:["Adult","Peds","Pain/Sedation"], atropine:["Adult","Peds","Cardiac"],
  midazolam:["Adult","Peds","Pain/Sedation"], calcium:["Adult","Peds","Arrest","Cardiac"], dextrose:["Adult","Peds"],
  diphenhydramine:["Adult","Peds"], epinephrine:["Adult","Peds","Arrest","Airway","Cardiac"], ipratropium:["Adult","Peds","Airway"],
  magnesium:["Adult","Peds","Airway","Cardiac"], methylprednisolone:["Adult","Peds","Airway"], naloxone:["Adult","Peds"],
  nitroglycerin:["Adult","Cardiac"], ketorolac:["Adult","Peds","Pain/Sedation"], fentanyl:["Adult","Peds","Pain/Sedation"], ketamine:["Adult","Pain/Sedation"],
  txa:["Adult","Trauma"], "oral-glucose":["Adult","Peds"], "racemic-epinephrine":["Adult","Peds","Airway"], "sodium-bicarbonate":["Adult","Peds","Arrest","Cardiac"],
};
const aliases:Record<string,string[]>={
  adenosine:["adeno","adenocard","svt","avnrt"], amiodarone:["amio","cordarone","vt","vf"], ondansetron:["zofran","nausea","vomiting"],
  midazolam:["versed","seizure","sedation"], fentanyl:["pain","opioid"], ketamine:["ketamine","ketalar","pain","analgesia"], txa:["txa","tranexamic","tranexamic acid","trauma","hemorrhage","hemorrhagic shock"], epinephrine:["epi","anaphylaxis","allergy","arrest"],
  albuterol:["ventolin","bronchospasm","wheezing"], ipratropium:["atrovent"], ketorolac:["toradol","pain"], naloxone:["narcan","overdose"],
  nitroglycerin:["nitro","chest pain","acs","pulmonary edema"], diphenhydramine:["benadryl","allergy"], methylprednisolone:["solumedrol","solu-medrol"],
};
const brandNames:Record<string,string>={adenosine:"Adenocard",albuterol:"Ventolin",amiodarone:"Cordarone",ondansetron:"Zofran",atropine:"Atropine Sulfate",midazolam:"Versed",ipratropium:"Atrovent",ketorolac:"Toradol",naloxone:"Narcan",diphenhydramine:"Benadryl",methylprednisolone:"Solu-Medrol",txa:"TXA"};
const treatmentFilters=["Arrest","Airway","Cardiac","Pain/Sedation","Trauma"];
type View="meds"|"treatments"|"favorites";
const readList=(key:string)=>{try{return JSON.parse(localStorage.getItem(key)||"[]") as string[]}catch{return[]}};
const formatReviewedDate=(completedAt?:number)=>completedAt
  ?new Date(completedAt).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})
  :"Date unavailable";

export default function FieldApp(){
  const     [query,setQuery]=useState(""),[filter,setFilter]=useState(""),[view,setView]=useState<View>("meds"),[selectedId,setSelectedId]=useState<string|null>(null),[online,setOnline]=useState(navigator.onLine),
    [favorites,setFavorites]=useState<string[]>(()=>readList("mmd-favorites")),[recent,setRecent]=useState<string[]>(()=>readList("mmd-recent")),[reportOpen,setReportOpen]=useState(false),[administrations,setAdministrations]=useState<RecordedAdministration[]>([]),[calculationSession,setCalculationSession]=useState(0),
    [releaseMeta,setReleaseMeta]=useState<ReleaseMeta|null>(readReleaseMeta),[releaseRevision,setReleaseRevision]=useState(0),[syncState,setSyncState]=useState<"idle"|"checking"|"updated"|"failed">("idle"),[syncError,setSyncError]=useState(""),
    [offlineRecord,setOfflineRecord]=useState<OfflineReadyRecord|null>(readOfflineReady),[offlineState,setOfflineState]=useState<"needed"|"downloading"|"ready"|"failed">(()=>readOfflineReady()?"ready":"needed"),[offlineError,setOfflineError]=useState("");
  const [confirmedOfflineKey,setConfirmedOfflineKey]=useState<string|null>(null);
  const offlineKey=offlineVerificationKey(offlineRecord,releaseMeta?.version);
  const verifiedOffline=offlineKey!==null&&confirmedOfflineKey===offlineKey;
  useEffect(()=>{
    let current=true;
    let generation=0;
    const check=async()=>{
      const checkId=++generation;
      const ready=!!offlineKey&&await hasVerifiedOfflineFiles();
      if(current&&checkId===generation)setConfirmedOfflineKey(ready?offlineKey:null);
    };
    void check();
    window.addEventListener("focus",check);
    window.addEventListener("pageshow",check);
    return()=>{current=false;window.removeEventListener("focus",check);window.removeEventListener("pageshow",check)};
  },[offlineKey,online]);
  useEffect(()=>{sessionStorage.removeItem("mmd-patient")},[]);
  useEffect(()=>{const on=()=>setOnline(true),off=()=>setOnline(false);addEventListener("online",on);addEventListener("offline",off);return()=>{removeEventListener("online",on);removeEventListener("offline",off)}},[]);
  useEffect(()=>localStorage.setItem("mmd-favorites",JSON.stringify(favorites)),[favorites]);
  useEffect(()=>localStorage.setItem("mmd-recent",JSON.stringify(recent)),[recent]);
  const syncRelease=useCallback(async()=>{
    if(!navigator.onLine){setSyncState("idle");return}
    setSyncState("checking");setSyncError("");
    try{const result=await downloadLatestMedicationRelease();setReleaseMeta(result.meta);setSyncState(result.updated?"updated":"idle");if(result.updated)setReleaseRevision(value=>value+1)}catch(error){setSyncState("failed");setSyncError(error instanceof Error?error.message:"Medication release update failed. Check your connection and retry.")}
  },[]);
  useEffect(()=>{void syncRelease()},[syncRelease]);
  useEffect(()=>{if(online)void syncRelease()},[online,syncRelease]);
  useEffect(()=>{if(online)void flushCalculationReportQueue()},[online]);
  const prepareOffline=async()=>{
    if(!navigator.onLine){setOfflineState("failed");setOfflineError("Connect to the internet to download and verify the latest release.");return}
    setOfflineState("downloading");setOfflineError("");
    try{
      const result=await downloadLatestMedicationRelease();
      const meta=result.meta;
      if(!meta)throw new Error("No published medication release was found. Offline files may be cached, but medication photos and approved records cannot be verified until an admin publishes a release.");
      setReleaseMeta(meta);if(result.updated)setReleaseRevision(value=>value+1);
      const cachedFiles=await cacheAndVerifyOfflineFiles();
      const visibility=readFieldVisibility(),hiddenMedicationIds=Object.entries(visibility).filter(([,hidden])=>hidden===true).map(([id])=>id).sort();
      const record={bundleVersion:OFFLINE_BUNDLE_VERSION,releaseVersion:meta?.version??null,cachedFiles,verifiedAt:Date.now(),hiddenMedicationIds};
      saveOfflineReady(record);setOfflineRecord(record);setOfflineState("ready");setSyncState(result.updated?"updated":"idle");
    }catch(error){setOfflineState("failed");setOfflineError(error instanceof Error?error.message:"Offline download failed. Check your connection and retry.")}
  };

  const meds=useMemo(()=>{const catalog=loadMedicationCatalogState(),fieldVisibility=readFieldVisibility(),releaseHidden=new Set([...(releaseMeta?.hiddenMedicationIds||[]),...(offlineRecord?.hiddenMedicationIds||[])]);const candidateIds=releaseMeta?.protocolRevision===CURRENT_DMP_PROTOCOL_REVISION&&Array.isArray(releaseMeta?.medicationIds)?releaseMeta.medicationIds:[];const ids=Array.from(new Set(candidateIds)).filter(id=>{const item=catalog[id],hasDownloadedVisibility=Object.prototype.hasOwnProperty.call(fieldVisibility,id),hidden=hasDownloadedVisibility?fieldVisibility[id]===true:releaseHidden.has(id);return !hidden&&!item?.retired&&!item?.pending&&item?.visible!==false});return ids.map(id=>{const def=fieldMedicationDefinition(id);if(!def)return null;const status=medicationApprovalStatus(id);return{id,def,status}}).filter(Boolean) as {id:string;def:NonNullable<ReturnType<typeof fieldMedicationDefinition>>;status:ReturnType<typeof medicationApprovalStatus>}[]},[releaseRevision,releaseMeta?.version,releaseMeta?.hiddenMedicationIds,offlineRecord?.hiddenMedicationIds]);
  const approvedMeds=useMemo(()=>meds.filter(({id,status})=>canOpenPublishedFieldMedication(id,releaseMeta,status)),[meds,releaseMeta]);
  const approvedIds=useMemo(()=>new Set(approvedMeds.map(x=>x.id)),[approvedMeds]);
  const visible=useMemo(()=>approvedMeds.filter(({id,def})=>{
    if(view==="favorites"&&!favorites.includes(id))return false;
    if(view==="treatments"&&filter&&!categories[id]?.includes(filter))return false;
    const q=query.trim().toLowerCase();if(!q)return true;
    const hay=[id,def.name,brandNames[id],def.protocolId,...(aliases[id]||[]),...def.paths.flatMap(p=>[p.label,p.protocol])].filter(Boolean).join(" ").toLowerCase();return hay.includes(q);
  }).sort((a,b)=>view==="favorites"?favorites.indexOf(a.id)-favorites.indexOf(b.id):a.def.name.localeCompare(b.def.name)),[approvedMeds,query,filter,view,favorites]);

  const resetPatient=()=>{sessionStorage.removeItem("mmd-patient")};
  const openMed=(id:string)=>{if(!approvedIds.has(id))return;resetPatient();setSelectedId(id);setCalculationSession(value=>value+1);setRecent(r=>[id,...r.filter(x=>x!==id)].slice(0,5));scrollTo({top:0,behavior:"auto"})};
  const toggleFav=(id:string)=>setFavorites(f=>f.includes(id)?f.filter(x=>x!==id):[id,...f]);
  const selected=selectedId&&approvedIds.has(selectedId)?fieldMedicationDefinition(selectedId):null;
  const selectedStatus=selectedId?meds.find(({id})=>id===selectedId)?.status:null;
  const closeMedication=()=>{resetPatient();setSelectedId(null);setCalculationSession(value=>value+1);scrollTo({top:0,behavior:"auto"})};
  if(selected)return <div className="field-mode-shell field-engine-shell">
    {reportOpen&&<EncounterReport entries={administrations} close={()=>setReportOpen(false)} onDelete={()=>{setAdministrations([]);setReportOpen(false)}}/>}
    <MedicationEngine key={`${selected.id}-${calculationSession}`} medication={selected} activeHeader={<div className="field-active-header" role="banner">
      <div className={`field-offline-banner ${online?"online":"offline"}`}>{verifiedOffline?(online?"✓ OFFLINE READY":"OFFLINE — Verified calculator saved"):(online?"OFFLINE NOT VERIFIED":"OFFLINE — Readiness not verified")} <span>{selected.id==="txa"?"Dept 500:63":CURRENT_DMP_PROTOCOL_REVISION}</span></div>
      <div className="field-report-bar"><button type="button" disabled={!administrations.length} onClick={()=>setReportOpen(true)}>Report{administrations.length?` (${administrations.length})`:""}</button></div>
      <div className="field-medication-nav" role="navigation" aria-label={`${selected.name} calculator navigation`}><button type="button" onClick={closeMedication}>‹ Medications</button><span className="field-medication-review"><strong>{selected.name}</strong><small>Reviewed {formatReviewedDate(selectedStatus?.completedAt)}</small></span><button type="button" onClick={closeMedication}>New Calculation</button></div>
    </div>} close={closeMedication} record={entry=>setAdministrations(items=>[...items,entry])} openProtocol={()=>window.open(selected.id==="txa"?"/protocols/txa-500-63.html":"/protocols/dmp-current.pdf","_blank","noopener,noreferrer")}/>
  </div>;

  const viewTitle=view==="favorites"?"FAVORITES":view==="treatments"?"TREATMENT MEDICATIONS":"FIELD MEDICATIONS";
  const selectView=(next:View)=>{setView(next);setQuery("");if(next!=="treatments")setFilter("");window.scrollTo({top:0,behavior:"auto"})};
  const openCurrentProtocol=()=>window.open("/protocols/dmp-current.pdf","_blank","noopener,noreferrer");
  return <div className="field-mode-shell">
    <header className="field-header"><div className="field-brand"><span className="star">✚</span><strong>Metro Med Dose</strong></div></header>
    {administrations.length>0&&<button className="field-home-report" onClick={()=>setReportOpen(true)}>Report • {administrations.length} administration{administrations.length===1?"":"s"}</button>}
    {reportOpen&&<EncounterReport entries={administrations} close={()=>setReportOpen(false)} onDelete={()=>{setAdministrations([]);setReportOpen(false)}}/>}
    <main className="field-home">
      <InstallAppGuide variant="card"/>
      <OfflineSetup status={offlineState==="ready"&&!verifiedOffline?"needed":offlineState} record={offlineRecord} error={offlineError} onDownload={()=>void prepareOffline()}/>
      {!online&&<div className="offline-home-banner"><b>OFFLINE</b> — {verifiedOffline?`Using verified calculator release v${releaseMeta?.version}.`:"Offline readiness is not verified on this device."}</div>}
      {releaseMeta&&<div className="field-release-status"><b>LIVE MEDICATION LIBRARY • RELEASE {releaseMeta.version}</b><span>{releaseMeta.medicationCount} medications • Published {new Date(releaseMeta.publishedAt).toLocaleString()}</span></div>}
      {syncState==="failed"&&<div className="field-release-error"><b>Medication library update failed.</b><span>{syncError||"Check your connection and retry. The saved library remains available."}</span></div>}

      {view==="meds"&&favorites.filter(id=>approvedIds.has(id)).length>0&&<section className="quick-row"><div className="section-head"><b>FAVORITES</b><button onClick={()=>selectView("favorites")}>View all</button></div><div>{favorites.filter(id=>approvedIds.has(id)).map(id=><button key={id} onClick={()=>openMed(id)}>{fieldMedicationDefinition(id)?.name||id}</button>)}</div></section>}

      <div className="med-search"><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Drug, brand, indication or protocol"/><button onClick={()=>setQuery("")}>{query?"×":""}</button></div>
      {view==="treatments"&&<section className="treatment-sort"><div className="section-head"><b>SORT BY TREATMENT</b></div><div className="filter-row">{treatmentFilters.map(x=><button key={x} className={filter===x?"selected":""} onClick={()=>setFilter(f=>f===x?"":x)}>{x}</button>)}</div></section>}
      <div className="results-head"><b>{query?"SEARCH RESULTS":viewTitle}</b><span>{visible.length} medications</span></div>

      {approvedMeds.length===0?<div className="empty-search release-empty"><b>No medications released to Field Mode.</b><span>Field Mode only opens medications with current approval in a published release. Check updates while online; if none are available, use your approved department references.</span></div>:
      <section className="field-med-list">{visible.map(({id,def,status})=>{
        const indications=Array.from(new Set(def.paths.map(p=>p.label.replace(/\s*[—-]\s*(adult|pediatric|peds?).*$/i,"").trim())));
        const reviewed=formatReviewedDate(status.completedAt);
        const protocolLabel=id==="txa"?`Department ${def.protocolId}`:`Metro DMP ${def.protocolId}`;
        const override=loadClinicalOverrides()[id] as {photoDataUrl?:string}|undefined;
        const photoSrc=override?.photoDataUrl||(id==="adenosine"?"/medications/adenosine-vial.webp":"");
        return <article className="field-med-card" key={id} onClick={()=>openMed(id)}>
          <div className={`vial-art ${photoSrc?"has-photo":""}`} aria-hidden="true">{photoSrc?<img src={photoSrc} alt=""/>:<><span></span><b>{def.name.slice(0,3).toUpperCase()}</b></>}</div>
          <div className="med-card-copy"><div className="med-title"><strong>{def.name.toUpperCase()}</strong><button aria-label={`Favorite ${def.name}`} onClick={e=>{e.stopPropagation();toggleFav(id)}}>{favorites.includes(id)?"♥":"♡"}</button></div><small>{brandNames[id]||"Generic"}</small><p>{indications[0]||def.paths[0]?.protocol}</p>{indications.length>1&&<span className="more-indications">+{indications.length-1} other {indications.length===2?"use":"uses"}</span>}<div className="med-meta"><em className={status.state==="approved"?"reviewed":"in-review"}>{status.state==="approved"?"Reviewed":"In review"}</em><span>{protocolLabel} • {status.state==="approved"?`Reviewed ${reviewed}`:"Review pending"}</span></div></div>
        </article>})}</section>}
      {approvedMeds.length>0&&visible.length===0&&<div className="empty-search"><b>No medication found.</b><span>Try the generic name, brand name, indication, or protocol.</span></div>}
      <footer className="field-disclaimer">Clinical decision-support tool. Follow your agency's current protocols and medical direction. Verify medication, concentration, dose and route before administration.</footer>
    </main>
    {!reportOpen&&<nav className="field-bottom-nav four"><button className={view==="meds"?"active":""} onClick={()=>selectView("meds")}>⌂<span>Meds</span></button><button className={view==="treatments"?"active":""} onClick={()=>selectView("treatments")}>☷<span>Treatments</span></button><button className={view==="favorites"?"active":""} onClick={()=>selectView("favorites")}>☆<span>Favorites</span></button><button onClick={openCurrentProtocol}>▤<span>Protocol</span></button></nav>}
  </div>;
}
