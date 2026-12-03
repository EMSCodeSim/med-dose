export const OFFLINE_BUNDLE_VERSION="71";
export const OFFLINE_READY_KEY="mmd-offline-ready-v1";

export type OfflineReadyRecord={bundleVersion:string;releaseVersion:number|null;cachedFiles:number;verifiedAt:number;hiddenMedicationIds?:string[]};
type WorkerReply={ok:boolean;cachedFiles?:number;missing?:string[];error?:string;bundleVersion?:string};

export function readOfflineReady():OfflineReadyRecord|null{
  try{
    const value=JSON.parse(localStorage.getItem(OFFLINE_READY_KEY)||"null") as OfflineReadyRecord|null;
    return value?.bundleVersion===OFFLINE_BUNDLE_VERSION?value:null;
  }catch{return null}
}

export function offlineVerificationKey(record:OfflineReadyRecord|null,releaseVersion:number|undefined):string|null{
  return record&&record.bundleVersion===OFFLINE_BUNDLE_VERSION&&Number.isSafeInteger(releaseVersion)&&
    record.releaseVersion===releaseVersion&&Number.isSafeInteger(record.cachedFiles)&&record.cachedFiles>0&&
    Number.isFinite(record.verifiedAt)&&record.verifiedAt>0
    ?`${record.bundleVersion}:${record.releaseVersion}:${record.verifiedAt}`:null;
}

const CORE_FILES=["/","/offline.html","/manifest.webmanifest","/protocols/txa-500-63.html","/medications/adenosine-vial.webp","/icons/metro-med-dose-192.png","/icons/metro-med-dose-512.png","/icons/apple-touch-icon.png","/icons/favicon-32.png"];
export async function hasVerifiedOfflineFiles():Promise<boolean>{
  try{
    const name=(await caches.keys()).find(key=>key.startsWith(`metro-med-dose-v${OFFLINE_BUNDLE_VERSION}-`));
    if(!name)return false;
    const match=(path:string)=>caches.match(path,{cacheName:name});
    const home=await match("/");
    if(!home?.ok)return false;
    const html=await home.text();
    const assets=[...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map(match=>match[1]);
    if(!assets.some(path=>/\.js(?:\?|$)/.test(path))||!assets.some(path=>/\.css(?:\?|$)/.test(path)))return false;
    return (await Promise.all([...CORE_FILES,...assets].map(match))).every(response=>response?.ok);
  }catch{return false}
}

export async function cacheAndVerifyOfflineFiles():Promise<number>{
  if(!("serviceWorker" in navigator))throw new Error("Offline installation is not supported by this browser.");
  const registration=await navigator.serviceWorker.ready;
  // Ask iOS installed PWAs to discover a newly deployed worker before verification.
  await registration.update();
  const worker=registration.active||navigator.serviceWorker.controller;
  if(!worker)throw new Error("The offline worker is not ready. Reload the page and try again.");
  const reply=await new Promise<WorkerReply>((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=window.setTimeout(()=>reject(new Error("Offline download timed out. Check your connection and retry.")),30000);
    channel.port1.onmessage=event=>{window.clearTimeout(timer);resolve(event.data as WorkerReply)};
    worker.postMessage({type:"CACHE_AND_VERIFY_OFFLINE"},[channel.port2]);
  });
  if(reply.bundleVersion!==OFFLINE_BUNDLE_VERSION)throw new Error("An older offline app is still active. Close and reopen MyMedDose while online, then check updates again.");
  if(!reply.ok)throw new Error(reply.missing?.length?`Could not download: ${reply.missing.join(", ")}`:reply.error||"Offline verification failed.");
  return reply.cachedFiles||0;
}

export function saveOfflineReady(record:OfflineReadyRecord){localStorage.setItem(OFFLINE_READY_KEY,JSON.stringify(record))}
