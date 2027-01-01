import { arenas } from '../src/duel/arenas.mjs';
import { shipById } from '../src/game/career.mjs';

// Amounts are integers in the smallest unit of each currency. The browser
// displays this catalogue but never chooses an amount or a Stripe product.
export const FULL_SKU='skyblazer-full-v1';
const campaign={sku:FULL_SKU,name:'Full Game',prices:{usd:500,jpy:500,eur:400,gbp:400}};
export const fighterPrices={
  phantom:{usd:149,jpy:150,eur:119,gbp:119},
  aurora: {usd:179,jpy:180,eur:139,gbp:139},
  viper:  {usd:199,jpy:200,eur:159,gbp:159},
  titan:  {usd:229,jpy:230,eur:179,gbp:179},
  eclipse:{usd:249,jpy:250,eur:199,gbp:199},
};
const fighters=new Map(Object.entries(fighterPrices).map(([id,prices])=>[id,{
  id,sku:'skyblazer-fighter-'+id+'-v1',name:shipById(id).name,prices,
}]));
export const arenaPrices={usd:149,jpy:150,eur:119,gbp:119};
const maps=new Map(arenas.slice(1).map(({id,name})=>[id,{
  arena:id,sku:'skyblazer-arena-'+id+'-v1',name:'Air Duel · '+name,prices:arenaPrices,
}]));
export const arenaProduct=id=>maps.get(id);
const products=new Map([campaign,...maps.values(),...fighters.values()].map(p=>[p.sku,p]));
export const productFor=id=>id===undefined ? campaign : fighters.get(id);
export const productBySku=sku=>products.get(sku);
// sky_orders is the entitlement ledger. Only a signed payment can set
// state=paid. Never copy these rights from a local save or career payload.
export async function arenaAccess(conn,pilot) {
  if(!pilot)return {};
  const [rows]=await conn.execute(
    "SELECT sku,state,currency FROM sky_orders WHERE pilot=? AND sku LIKE 'skyblazer-arena-%' AND state IN ('paid','open','pending','creating')",[pilot.id]);
  const owned={};
  for(const {sku,state,currency} of rows){
    const id=productBySku(sku)?.arena;
    if(id && owned[id]?.state!=='paid')owned[id]={state,currency};
  }
  return owned;
}

export const activeOrders="state IN ('creating','open','pending')";

// Do not expose Stripe URLs or session identifiers to other browser tabs.
export async function fighterOrders(conn,pilot) {
  const [rows]=await conn.execute(
    'SELECT id,sku,state,currency FROM sky_orders WHERE pilot=? AND sku<>? AND '+activeOrders,
    [pilot,FULL_SKU]);
  const result={};
  for(const {id,sku,state,currency} of rows) {
    const product=productBySku(sku);
    if(product?.id) result[product.id]={id,state,currency};
  }
  return result;
}
