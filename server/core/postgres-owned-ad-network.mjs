import { createOwnedNetworkCampaign } from "./owned-ad-network.mjs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function uuid(v,n){if(typeof v!=="string"||!UUID.test(v))throw new TypeError("Invalid "+n)}
function amount(v,n){if(!Number.isSafeInteger(v)||v<0||v>100000000000)throw new TypeError("Invalid "+n)}
export function createPostgresOwnedAdNetwork(pool,{now=()=>new Date()}={}){
 if(!pool||typeof pool.connect!=="function"||typeof pool.query!=="function")throw new TypeError("A pg-compatible pool is required");
 async function tx(fn){const c=await pool.connect();try{await c.query("BEGIN");const r=await fn(c);await c.query("COMMIT");return r}catch(e){try{await c.query("ROLLBACK")}catch{}throw e}finally{c.release()}}
 async function createCampaign({campaign:input,paymentReference,campaignFeeMinorUnits,creatorPayoutMinorUnits=0,currency="DZD"}){
  if(typeof paymentReference!=="string"||paymentReference.length<8||paymentReference.length>200)throw new TypeError("Invalid payment reference");
  amount(campaignFeeMinorUnits,"campaign fee");amount(creatorPayoutMinorUnits,"creator payout");
  if(creatorPayoutMinorUnits>campaignFeeMinorUnits)throw new TypeError("Creator payout exceeds campaign fee");
  if(typeof currency!=="string"||!/^[A-Z]{3}$/.test(currency))throw new TypeError("Invalid campaign currency");
  const c=createOwnedNetworkCampaign(input);
  return tx(async db=>{
   const r=await db.query(`INSERT INTO nexora_core.owned_ad_campaigns
   (id,owner_id,payment_reference,placements,targeting,starts_at,ends_at,daily_frequency_cap,daily_impression_target,creative,creative_sha256,payment_status,payment_verified_at,campaign_fee_minor_units,creator_payout_minor_units,status)
   VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16)
   RETURNING id,owner_id,status,starts_at,ends_at,created_at`,
   [c.id,c.ownerId,paymentReference,JSON.stringify(c.placements),JSON.stringify(c.targeting),c.startsAt,c.endsAt,c.dailyFrequencyCap,c.dailyImpressionTarget,JSON.stringify(c.creative),c.creative.sha256,c.paymentStatus,input.paymentVerifiedAt,campaignFeeMinorUnits,creatorPayoutMinorUnits,c.status]);
   await db.query(`INSERT INTO nexora_core.owned_ad_revenue_ledger(campaign_id,gross_campaign_revenue_minor_units,creator_payout_minor_units,nexora_net_revenue_minor_units,external_platform_spend_minor_units,currency) VALUES($1,$2,$3,$4,0,$5)`,[c.id,campaignFeeMinorUnits,creatorPayoutMinorUnits,campaignFeeMinorUnits-creatorPayoutMinorUnits,currency]);
   return Object.freeze(r.rows[0]);
  });
 }
 async function recordImpression({campaignId,viewerId,placement,visibleRatio,visibleMs}){
  uuid(campaignId,"campaign ID");uuid(viewerId,"viewer ID");
  if(!["feed","stories","video_feed","stores"].includes(placement))throw new TypeError("Invalid placement");
  if(typeof visibleRatio!=="number"||visibleRatio<.5||visibleRatio>1)throw new TypeError("Impression is not viewable");
  if(!Number.isSafeInteger(visibleMs)||visibleMs<1000)throw new TypeError("Impression view duration is too short");
  const t=now(),day=t.toISOString().slice(0,10);
  return tx(async db=>{
   const locked=await db.query("SELECT id,placements,starts_at,ends_at,daily_frequency_cap,daily_impression_target,status,payment_status FROM nexora_core.owned_ad_campaigns WHERE id=$1 FOR UPDATE",[campaignId]);
   const c=locked.rows?.[0];
   if(!c||c.status!=="approved_for_internal_distribution"||c.payment_status!=="paid")return Object.freeze({recorded:false,reason:"campaign_not_deliverable"});
   if(t<new Date(c.starts_at)||t>=new Date(c.ends_at))return Object.freeze({recorded:false,reason:"campaign_outside_paid_window"});
   if(!c.placements.includes(placement))return Object.freeze({recorded:false,reason:"placement_not_authorized"});
   const duplicate=await db.query("SELECT 1 FROM nexora_core.owned_ad_impressions WHERE campaign_id=$1 AND viewer_id=$2 AND impression_day=$3::date LIMIT 1",[campaignId,viewerId,day]);
   if(duplicate.rows?.[0])return Object.freeze({recorded:false,reason:"duplicate_daily_viewer_impression"});
   const counts=await db.query("SELECT count(*)::integer AS total,count(*) FILTER(WHERE viewer_id=$2)::integer AS viewer_total FROM nexora_core.owned_ad_impressions WHERE campaign_id=$1 AND impression_day=$3::date",[campaignId,viewerId,day]);
   if(counts.rows[0].total>=c.daily_impression_target)return Object.freeze({recorded:false,reason:"daily_campaign_target_reached"});
   if(counts.rows[0].viewer_total>=c.daily_frequency_cap)return Object.freeze({recorded:false,reason:"viewer_frequency_cap_reached"});
   const r=await db.query(`INSERT INTO nexora_core.owned_ad_impressions(campaign_id,viewer_id,placement,impression_day,visible_ratio,visible_ms,observed_at)
    VALUES($1,$2,$3,$4::date,$5,$6,$7) ON CONFLICT(campaign_id,viewer_id,impression_day) DO NOTHING
    RETURNING id,campaign_id,viewer_id,placement,impression_day,observed_at`,[campaignId,viewerId,placement,day,visibleRatio,visibleMs,t]);
   return r.rows[0]?Object.freeze({recorded:true,impression:Object.freeze(r.rows[0]),dailyTotal:counts.rows[0].total+1}):Object.freeze({recorded:false,reason:"duplicate_daily_viewer_impression"});
  });
 }
 async function selectCampaign({viewerId,placement}) {
  uuid(viewerId,"viewer ID");
  if(!["feed","stories","video_feed","stores"].includes(placement)) throw new TypeError("Invalid placement");
  const at=now();
  const day=at.toISOString().slice(0,10);
  return tx(async db=>{
   const r=await db.query(`SELECT c.id,c.creative,c.placements,c.starts_at,c.ends_at
    FROM nexora_core.owned_ad_campaigns c
    WHERE c.status='approved_for_internal_distribution'
      AND c.payment_status='paid'
      AND c.starts_at <= $1 AND c.ends_at > $1
      AND c.placements @> $2::jsonb
      AND (SELECT count(*) FROM nexora_core.owned_ad_impressions i
           WHERE i.campaign_id=c.id AND i.impression_day=$3::date) < c.daily_impression_target
      AND (SELECT count(*) FROM nexora_core.owned_ad_impressions i
           WHERE i.campaign_id=c.id AND i.viewer_id=$4 AND i.impression_day=$3::date) < c.daily_frequency_cap
    ORDER BY c.created_at ASC,c.id ASC
    LIMIT 1
    FOR UPDATE OF c SKIP LOCKED`,[at,JSON.stringify([placement]),day,viewerId]);
   const row=r.rows?.[0];
   return row?Object.freeze({campaignId:row.id,creative:Object.freeze(row.creative),placement,startsAt:row.starts_at,endsAt:row.ends_at}):null;
  });
 }
 async function listCampaigns({ownerId}) {
  uuid(ownerId,"owner ID");
  const r=await pool.query(`SELECT id,status,placements,starts_at,ends_at,daily_frequency_cap,daily_impression_target,created_at,updated_at FROM nexora_core.owned_ad_campaigns WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100`,[ownerId]);
  return Object.freeze(r.rows.map(row=>Object.freeze(row)));
 }
 async function updateCampaignStatus({ownerId,campaignId,status}) {
  uuid(ownerId,"owner ID"); uuid(campaignId,"campaign ID");
  if(!["paused","cancelled","approved_for_internal_distribution"].includes(status)) throw new TypeError("Invalid campaign status");
  const r=await pool.query(`UPDATE nexora_core.owned_ad_campaigns SET status=$3,updated_at=now()
   WHERE id=$1 AND owner_id=$2 AND (
    (status='approved_for_internal_distribution' AND $3 IN ('paused','cancelled')) OR
    (status='paused' AND $3 IN ('approved_for_internal_distribution','cancelled'))
   ) RETURNING id,status,starts_at,ends_at,updated_at`,[campaignId,ownerId,status]);
  return r.rows[0]?Object.freeze(r.rows[0]):null;
 }
 async function getCampaignAnalytics({ownerId,campaignId}) {
  uuid(ownerId,"owner ID"); uuid(campaignId,"campaign ID");
  const r=await pool.query(`SELECT c.id,c.status,c.starts_at,c.ends_at,
   l.gross_campaign_revenue_minor_units,l.creator_payout_minor_units,l.nexora_net_revenue_minor_units,l.external_platform_spend_minor_units,l.currency,
   count(i.id)::bigint AS recorded_impressions,
   count(i.id) FILTER(WHERE i.placement='feed')::bigint AS feed_impressions,
   count(i.id) FILTER(WHERE i.placement='stories')::bigint AS story_impressions,
   count(i.id) FILTER(WHERE i.placement='video_feed')::bigint AS video_impressions,
   count(i.id) FILTER(WHERE i.placement='stores')::bigint AS store_impressions
   FROM nexora_core.owned_ad_campaigns c
   JOIN nexora_core.owned_ad_revenue_ledger l ON l.campaign_id=c.id
   LEFT JOIN nexora_core.owned_ad_impressions i ON i.campaign_id=c.id
   WHERE c.id=$1 AND c.owner_id=$2
   GROUP BY c.id,l.gross_campaign_revenue_minor_units,l.creator_payout_minor_units,l.nexora_net_revenue_minor_units,l.external_platform_spend_minor_units,l.currency`,[campaignId,ownerId]);
  return r.rows[0]?Object.freeze(r.rows[0]):null;
 }
 async function expireCampaigns({limit=100,at=now()}={}) {
  if(!Number.isSafeInteger(limit)||limit<1||limit>1000)throw new TypeError("Invalid campaign expiry batch limit");
  const cutoff=at instanceof Date?at:new Date(at);
  if(!Number.isFinite(cutoff.getTime()))throw new TypeError("Invalid campaign expiry timestamp");
  return tx(async db=>{
   const r=await db.query(`WITH due AS (
    SELECT id FROM nexora_core.owned_ad_campaigns
    WHERE status='approved_for_internal_distribution' AND ends_at <= $1
    ORDER BY ends_at,id
    LIMIT $2
    FOR UPDATE SKIP LOCKED
   )
   UPDATE nexora_core.owned_ad_campaigns c
   SET status='completed',updated_at=$1
   FROM due
   WHERE c.id=due.id
   RETURNING c.id,c.owner_id,c.status,c.ends_at,c.updated_at`,[cutoff,limit]);
   return Object.freeze(r.rows.map(row=>Object.freeze(row)));
  });
 }
 async function getRevenueSummary({ownerId}){uuid(ownerId,"owner ID");const r=await pool.query(`SELECT l.currency,count(*)::integer AS campaign_count,COALESCE(sum(l.gross_campaign_revenue_minor_units),0)::bigint AS gross_campaign_revenue_minor_units,COALESCE(sum(l.creator_payout_minor_units),0)::bigint AS creator_payout_minor_units,COALESCE(sum(l.nexora_net_revenue_minor_units),0)::bigint AS nexora_net_revenue_minor_units,COALESCE(sum(l.external_platform_spend_minor_units),0)::bigint AS external_platform_spend_minor_units FROM nexora_core.owned_ad_campaigns c JOIN nexora_core.owned_ad_revenue_ledger l ON l.campaign_id=c.id WHERE c.owner_id=$1 GROUP BY l.currency ORDER BY l.currency`,[ownerId]);const byCurrency=r.rows.map(row=>Object.freeze(row));return Object.freeze({campaign_count:byCurrency.reduce((total,row)=>total+Number(row.campaign_count),0),by_currency:Object.freeze(byCurrency)})}
 return Object.freeze({createCampaign,recordImpression,selectCampaign,listCampaigns,updateCampaignStatus,getCampaignAnalytics,expireCampaigns,getRevenueSummary});
}