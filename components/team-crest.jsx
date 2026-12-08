"use client";

import { useI18n } from "@/components/i18n";

const crestIds={
  "arsenal":57,"astonvilla":58,"bournemouth":1044,"brentford":402,"brightonhovealbion":397,"chelsea":61,"crystalpalace":354,"everton":62,"fulham":63,"leedsunited":341,"liverpool":64,"manchestercity":65,"manchesterunited":66,"newcastleunited":67,"nottinghamforest":351,"tottenhamhotspur":73,"westhamunited":563,"wolverhamptonwanderers":76,
  "bayernmunich":5,"borussiadortmund":4,"bayerleverkusen":3,"rbleipzig":721,"stuttgart":10,"freiburg":17,"eintrachtfrankfurt":19,
  "barcelona":81,"fcbarcelona":81,"realmadrid":86,"atleticomadrid":78,"atleticodemadrid":78,"realbetis":90,"valencia":95,"villarreal":94,
  "intermilan":108,"internazionale":108,"milan":98,"juventus":109,"napoli":113,"roma":100,"lazio":110,"atalanta":102,"fiorentina":99,
  "parissaintgermain":524,"psg":524,"marseille":516,"lyon":523,"monaco":548
};
const apiCrestIds={fenerbahce:611,galatasaray:645,besiktas:549,trabzonspor:998};
const normalize=name=>String(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("en").replace(/[^a-z0-9]/g,"");
const teamColors={arsenal:"#ef0107",astonvilla:"#7a263a",bournemouth:"#da291c",brentford:"#e30613",brightonhovealbion:"#0057b8",chelsea:"#034694",crystalpalace:"#1b458f",everton:"#003399",fulham:"#111111",leedsunited:"#ffcd00",liverpool:"#c8102e",manchestercity:"#6cabdd",manchesterunited:"#da291c",newcastleunited:"#241f20",nottinghamforest:"#dd0000",tottenhamhotspur:"#132257",westhamunited:"#7a263a",wolverhamptonwanderers:"#fdb913",bayernmunich:"#dc052d",borussiadortmund:"#fde100",bayerleverkusen:"#e32219",rbleipzig:"#dd0741",stuttgart:"#e32219",barcelona:"#a50044",realmadrid:"#febe10",atleticomadrid:"#cb3524",atleticodemadrid:"#cb3524",intermilan:"#0068a8",internazionale:"#0068a8",milan:"#fb090b",juventus:"#111111",napoli:"#00a6e8",roma:"#8e1f2f",lazio:"#87d8f7",atalanta:"#1b3a8a",fiorentina:"#4f2b83",parissaintgermain:"#004170",psg:"#004170",marseille:"#00a4d6",lyon:"#e32219",monaco:"#ed1c24",fenerbahce:"#002d72",galatasaray:"#a90432",besiktas:"#252525",trabzonspor:"#7b1e3d",basaksehir:"#f36f21",istanbulbasaksehir:"#f36f21",adanademirspor:"#1687c9",konyaspor:"#006b45",samsunspor:"#e32219",antalyaspor:"#d71920",goztepe:"#f2c300",kasimpasa:"#133a6f",gaziantepfk:"#a91e22",corum:"#d20a2e"};
export function TeamCrest({name,size=42,appearance="default"}){
  const { t } = useI18n();
  const key=normalize(name),id=crestIds[key],abbr=String(name||"?").split(/\s+/).filter(word=>!(/^(fc|afc|ac|ssc|rc|cf|sc|club)$/i.test(word))).slice(0,3).map(word=>word[0]).join("").toUpperCase();
  const fallbackColor=teamColors[key]||"#28435e";
  const crestUrl=apiCrestIds[key]?`https://media.api-sports.io/football/teams/${apiCrestIds[key]}.png`:id?`https://crests.football-data.org/${id}.png`:null;
  const appearanceClass=appearance==="tile"?" team-crest--tile":appearance==="hero"?" team-crest--hero":"";
  return <span className={`team-crest${appearanceClass}`} style={{width:size,height:size,"--crest-bg":fallbackColor}} role="img" aria-label={t("ui.crest", { team: name })} title={name}>
    <span className="team-crest__fallback">{abbr}</span>
    {crestUrl&&<img src={crestUrl} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display="none";}}/>}
  </span>;
}
