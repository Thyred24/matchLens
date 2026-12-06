"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { backfillCompletedForecasts, FORECAST_VERSION, forecastForMatch, getAllMatches, hasScore, kickoffPassed, keys } from "@/lib/football";
import { forecastNewSystem, forecastHybridSystem } from "@/lib/model-comparison";

const StoreContext=createContext(null);
const emptyBundle=()=>({fixtures:[],results:[],forecasts:[]});
const read=(key)=>{try{const value=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(value)?value:[];}catch{return[];}};
const readLocalBundle=()=>({fixtures:read(keys.fixtures),results:read(keys.results),forecasts:read(keys.forecasts)});
const saveLocalBundle=(bundle)=>{try{localStorage.setItem(keys.fixtures,JSON.stringify(bundle.fixtures));localStorage.setItem(keys.results,JSON.stringify(bundle.results));localStorage.setItem(keys.forecasts,JSON.stringify(bundle.forecasts));return true;}catch{return false;}};
const mergeRows=(saved=[],incoming=[],key)=>{
  const rows=new Map(saved.map(row=>[String(row?.[key]??""),row]));
  for(const row of incoming)rows.set(String(row?.[key]??""),{...rows.get(String(row?.[key]??"")),...row});
  rows.delete("");return [...rows.values()];
};
const mergeFootballFeed=(bundle,feed)=>({
  ...bundle,
  fixtures:mergeRows(bundle.fixtures,Array.isArray(feed?.fixtures)?feed.fixtures:[],"id"),
  results:mergeRows(bundle.results,Array.isArray(feed?.results)?feed.results:[],"matchId"),
});

export function StoreProvider({children}){
  const [fixtures,setFixtures]=useState([]),[results,setResults]=useState([]),[forecasts,setForecasts]=useState([]);
  const [hydrated,setHydrated]=useState(false),[saveMessage,setSaveMessage]=useState("");
  const [cloudEnabled,setCloudEnabled]=useState(false),[adminAuthenticated,setAdminAuthenticated]=useState(false),[adminConfigured,setAdminConfigured]=useState(false),[cloudStatus,setCloudStatus]=useState("Kayıt alanı kontrol ediliyor…");
  const latestCloudSave=useRef(Promise.resolve(false));
  const lastCloudError=useRef("");

  useEffect(()=>{
    let active=true;
    const start=async()=>{
      const local=readLocalBundle();
      const [cloudResponse,sessionResponse,footballResponse]=await Promise.all([
        fetch("/api/cloud-data",{cache:"no-store"}).catch(()=>null),
        fetch("/api/admin-session",{cache:"no-store"}).catch(()=>null),
        fetch("/api/football-data",{cache:"no-store"}).catch(()=>null),
      ]);
      if(!active)return;
      const footballFeed=footballResponse?.ok?await footballResponse.json().catch(()=>({})):{};
      const session=await sessionResponse?.json().catch(()=>({}))||{};
      setAdminAuthenticated(Boolean(session.authenticated));setAdminConfigured(Boolean(session.configured));
      const cloud=await cloudResponse?.json().catch(()=>({}))||{};
      if(cloud.configured){
        setCloudEnabled(true);
        if(cloudResponse?.ok&&cloud.state){
          const bundle=mergeFootballFeed({fixtures:Array.isArray(cloud.state.fixtures)?cloud.state.fixtures:[],results:Array.isArray(cloud.state.results)?cloud.state.results:[],forecasts:Array.isArray(cloud.state.forecasts)?cloud.state.forecasts:[]},footballFeed);
          setFixtures(bundle.fixtures);setResults(bundle.results);setForecasts(bundle.forecasts);setCloudEnabled(true);setCloudStatus("Bulut kayıtları bağlı; bu adres ortak kayıtları kullanıyor.");
          setHydrated(true);return;
        }
        const bundle=mergeFootballFeed(local,footballFeed);
        setFixtures(bundle.fixtures);setResults(bundle.results);setForecasts(bundle.forecasts);setCloudStatus(cloud.error||"Bulut veritabanı geçici olarak kullanılamıyor; yerel yedek korunuyor.");setHydrated(true);return;
      }
      const bundle=mergeFootballFeed(local,footballFeed);
      setFixtures(bundle.fixtures);setResults(bundle.results);setForecasts(bundle.forecasts);setCloudStatus("Yerel maç veritabanı ve tarayıcı kayıtları kullanılıyor.");setHydrated(true);
    };
    start();
    const refresh=async()=>{
      if(!active)return;
      const response=await fetch("/api/football-data",{cache:"no-store"}).catch(()=>null);
      const feed=response?.ok?await response.json().catch(()=>({})):{};
      if(!active)return;
      setFixtures(current=>mergeRows(current,Array.isArray(feed?.fixtures)?feed.fixtures:[],"id"));
      setResults(current=>mergeRows(current,Array.isArray(feed?.results)?feed.results:[],"matchId"));
    };
    window.addEventListener("storage",refresh);
    const refreshTimer=window.setInterval(refresh,5*60*1000);
    return()=>{active=false;window.clearInterval(refreshTimer);window.removeEventListener("storage",refresh);};
  },[]);

  const persistCloud=async(bundle)=>{
    lastCloudError.current="";
    try{
      const response=await fetch("/api/cloud-data",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(bundle),cache:"no-store"});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(payload.error||"Bulut kaydı tamamlanamadı.");
      setCloudStatus("Bulut kayıtları güncel.");setSaveMessage("Kayıt çevrim içi olarak saklandı.");return true;
    }catch(error){const message=error.message||"Bulut kaydı yapılamadı; ayarları kontrol et.";lastCloudError.current=message;setCloudStatus("Bulut kaydı yapılamadı.");setSaveMessage(message);return false;}
  };

  const write=(key,value)=>{
    if(cloudEnabled&&!adminAuthenticated){if(key!==keys.forecasts)setSaveMessage("Ortak kaydı değiştirmek için Veri yönetimi bölümünden yönetici girişi yap.");return false;}
    const bundle={fixtures,results,forecasts};
    if(key===keys.fixtures)bundle.fixtures=value;
    else if(key===keys.results)bundle.results=value;
    else if(key===keys.forecasts)bundle.forecasts=value;
    if(!saveLocalBundle(bundle))setSaveMessage("Tarayıcı bu kaydı saklayamadı.");
    setFixtures(bundle.fixtures);setResults(bundle.results);setForecasts(bundle.forecasts);
    if(cloudEnabled)latestCloudSave.current=persistCloud(bundle);
    else setSaveMessage("Kayıt bu tarayıcıya kaydedildi.");
    return true;
  };

  const replaceAll=async(bundle)=>{
    const safe={fixtures:Array.isArray(bundle?.fixtures)?bundle.fixtures:[],results:Array.isArray(bundle?.results)?bundle.results:[],forecasts:Array.isArray(bundle?.forecasts)?bundle.forecasts:[]};
    if(cloudEnabled&&!adminAuthenticated){const error="Yedeği buluta aktarmak için önce yönetici girişi yap.";setSaveMessage(error);return{ok:false,error};}
    if(!saveLocalBundle(safe)){const error="Tarayıcı kaydı yapılamadı.";setSaveMessage(error);return{ok:false,error};}
    setFixtures(safe.fixtures);setResults(safe.results);setForecasts(safe.forecasts);
    if(cloudEnabled){const ok=await persistCloud(safe);return ok?{ok:true}:{ok:false,error:lastCloudError.current||"Bulut kaydı yapılamadı."};}
    setSaveMessage("Yedek bu tarayıcıya aktarıldı.");return{ok:true};
  };

  const checkAdminSession=async()=>{
    const response=await fetch("/api/admin-session",{cache:"no-store"});
    const payload=await response.json().catch(()=>({}));setAdminAuthenticated(Boolean(payload.authenticated));return Boolean(payload.authenticated);
  };
  const signIn=async(password)=>{
    const response=await fetch("/api/admin-session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error||"Yönetici girişi yapılamadı.");
    setAdminAuthenticated(true);setAdminConfigured(true);return true;
  };
  const signOut=async()=>{await fetch("/api/admin-session",{method:"DELETE"});setAdminAuthenticated(false);};

  useEffect(()=>{
    if(!hydrated)return;
    const backfill=backfillCompletedForecasts(fixtures,results,forecasts);
    if(backfill.added){write(keys.forecasts,backfill.forecasts);return;}
    const matches=new Map(getAllMatches(fixtures,results).map(match=>[String(match.id),match]));
    let changed=false;
    const next=forecasts.map(record=>{
      if(Number(record.version||0)>=FORECAST_VERSION)return record;
      const match=matches.get(String(record.matchId));
      const scored=results.some(result=>String(result.matchId)===String(record.matchId)&&hasScore(result));
      if(!match||scored||hasScore(match)||match.status==="Tamamlandı")return record;
      const forecast=forecastForMatch(match,results);if(!forecast)return record;changed=true;
      return{...record,version:FORECAST_VERSION,forecast};
    });
    if(changed)write(keys.forecasts,next);
  },[hydrated,fixtures,results,forecasts]);

  useEffect(()=>{
    if(!hydrated)return;
    const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul"}).format(new Date());
    const matches=getAllMatches(fixtures,results).filter(match=>String(match.date||match.kickoff||"").slice(0,10)>=today&&!kickoffPassed(match)&&!hasScore(match)&&match.status!=="Tamamlandı"&&!results.some(result=>String(result.matchId)===String(match.id)&&hasScore(result)));
    if(!matches.length)return;
    const byId=new Map(forecasts.map(record=>[String(record.matchId),record]));
    let changed=false;
    for(const match of matches){
      const existing=byId.get(String(match.id));
      if(existing?.comparisonVersion>=1&&Number(existing.version||0)>=FORECAST_VERSION)continue;
      const active=forecastForMatch(match,results);if(!active)continue;
      const learned=forecastNewSystem(match,results,active.homeElo,active.awayElo);
      const hybrid=forecastHybridSystem(match,results,active.homeElo,active.awayElo,active);
      byId.set(String(match.id),{...existing,matchId:String(match.id),date:String(match.date||match.kickoff||"").slice(0,10),competition:match.competition,home:match.home,away:match.away,predictionType:"pre-match",version:FORECAST_VERSION,comparisonVersion:1,forecast:active,comparison:{learned,hybrid},createdAt:existing?.createdAt||new Date().toISOString()});
      changed=true;
    }
    if(changed)write(keys.forecasts,[...byId.values()]);
  },[hydrated,fixtures,results,forecasts]);

  const saveScore=async(row)=>{
    if(cloudEnabled&&!adminAuthenticated){setSaveMessage("Skoru çevrim içi kaydetmek için Veri yönetimi bölümünden yönetici girişi yap.");return false;}
    const next=[...results.filter(r=>String(r.matchId)!==String(row.matchId)),row];
    const saved=write(keys.results,next);if(!saved)return false;
    if(cloudEnabled)return await latestCloudSave.current;
    setSaveMessage("Sonuç tarayıcıya kaydedildi.");
    try{const response=await fetch("/api/sync",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({results:next})});const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Excel'e yazılamadı.");setSaveMessage("Skor Excel'e kaydedildi.");return true;}
    catch(error){setSaveMessage(`Tarayıcıya kaydedildi; Excel bağlantısı bekliyor. ${error.message}`);return false;}
  };
  const value=useMemo(()=>({fixtures,results,forecasts,hydrated,saveMessage,write,saveScore,setSaveMessage,cloudEnabled,cloudStatus,adminAuthenticated,adminConfigured,signIn,signOut,checkAdminSession,replaceAll}),[fixtures,results,forecasts,hydrated,saveMessage,cloudEnabled,cloudStatus,adminAuthenticated,adminConfigured]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
export const useFootballStore=()=>useContext(StoreContext);
