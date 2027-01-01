CREATE SCHEMA IF NOT EXISTS nexora_core;
CREATE TABLE IF NOT EXISTS nexora_core.owned_ad_campaigns (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL,
 payment_reference text NOT NULL UNIQUE CHECK(length(payment_reference) BETWEEN 8 AND 200),
 placements jsonb NOT NULL CHECK(jsonb_typeof(placements)='array' AND jsonb_array_length(placements) BETWEEN 1 AND 4),
 targeting jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(targeting)='object'),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 daily_frequency_cap integer NOT NULL CHECK(daily_frequency_cap BETWEEN 1 AND 20),
 daily_impression_target integer NOT NULL CHECK(daily_impression_target>0),
 creative jsonb NOT NULL CHECK(jsonb_typeof(creative)='object'),
 creative_sha256 char(64) NOT NULL CHECK(creative_sha256 ~ '^[a-f0-9]{64}$'),
 payment_status text NOT NULL CHECK(payment_status='paid'), payment_verified_at timestamptz NOT NULL,
 campaign_fee_minor_units bigint NOT NULL CHECK(campaign_fee_minor_units>=0),
 creator_payout_minor_units bigint NOT NULL DEFAULT 0 CHECK(creator_payout_minor_units>=0 AND creator_payout_minor_units<=campaign_fee_minor_units),
 status text NOT NULL DEFAULT 'approved_for_internal_distribution' CHECK(status IN ('approved_for_internal_distribution','paused','completed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS owned_ad_campaign_active_idx ON nexora_core.owned_ad_campaigns(starts_at,ends_at) WHERE status='approved_for_internal_distribution';
CREATE TABLE IF NOT EXISTS nexora_core.owned_ad_impressions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 campaign_id uuid NOT NULL REFERENCES nexora_core.owned_ad_campaigns(id) ON DELETE RESTRICT,
 viewer_id uuid NOT NULL, placement text NOT NULL CHECK(placement IN ('feed','stories','video_feed','stores')),
 impression_day date NOT NULL, visible_ratio numeric(4,3) NOT NULL CHECK(visible_ratio BETWEEN 0.5 AND 1),
 visible_ms integer NOT NULL CHECK(visible_ms>=1000), observed_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(campaign_id,viewer_id,impression_day)
);
CREATE INDEX IF NOT EXISTS owned_ad_impressions_campaign_day_idx ON nexora_core.owned_ad_impressions(campaign_id,impression_day);
CREATE TABLE IF NOT EXISTS nexora_core.owned_ad_revenue_ledger (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 campaign_id uuid NOT NULL UNIQUE REFERENCES nexora_core.owned_ad_campaigns(id) ON DELETE RESTRICT,
 gross_campaign_revenue_minor_units bigint NOT NULL CHECK(gross_campaign_revenue_minor_units>=0),
 creator_payout_minor_units bigint NOT NULL CHECK(creator_payout_minor_units>=0 AND creator_payout_minor_units<=gross_campaign_revenue_minor_units),
 nexora_net_revenue_minor_units bigint NOT NULL CHECK(nexora_net_revenue_minor_units=gross_campaign_revenue_minor_units-creator_payout_minor_units),
 external_platform_spend_minor_units bigint NOT NULL DEFAULT 0 CHECK(external_platform_spend_minor_units=0),
 currency char(3) NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
-- Private schema: no grants to anon/authenticated. Backend role grants require separate security review.
