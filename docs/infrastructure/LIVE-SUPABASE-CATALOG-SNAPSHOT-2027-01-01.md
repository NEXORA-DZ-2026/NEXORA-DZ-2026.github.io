# NEXORA live PostgreSQL catalog snapshot — 2027-01-01

**Source:** read-only catalog queries against Supabase project `axobukkkzamsejlemzhn`, PostgreSQL 17.  
**Purpose:** schema-recovery baseline only. This is metadata, not a data backup or a restorable SQL dump.

## Scope and counts

| Object | Count |
|---|---:|
| Tables (public + private) | 105 |
| Public tables | 102 |
| Private tables | 3 |
| Columns | 1034 |
| Constraints | 515 |
| Indexes | 313 |
| RLS policies | 299 |
| Views | 3 |
| Functions | 172 |
| Non-internal triggers | 32 |

No table rows, user profiles, message contents, phone numbers, token values, secrets, or function bodies were exported.

## Security exception — two private tables have RLS disabled

- `private.nexora_phone_signup_attempts`
- `private.nexora_verified_rpc_function_backup`

The Supabase table inventory flags these as RLS-disabled. A separate privilege check narrows the exposure assessment:
- `anon` has no USAGE privilege on schema `private`.
- `authenticated` has USAGE on `private`, but neither `anon`, `authenticated`, nor `PUBLIC` had direct table privileges on these two tables in the checked privilege catalog.
- The table privileges observed were limited to `postgres` and `service_role`.
- `public.nexora_allow_phone_signup(text,text)` is SECURITY DEFINER, has an empty search_path, and its explicit EXECUTE ACL lists only `postgres` and `service_role`. It writes hashed phone/IP attempt records to `private.nexora_phone_signup_attempts`.
- The catalog search did not find another public function body referencing `nexora_verified_rpc_function_backup` or `nexora_phone_signup_attempts`.

**Interpretation:** RLS disabled is a defense-in-depth gap, but this metadata does not show direct anon/authenticated table access. The generic Supabase advisory wording should not be read as proof that anonymous clients can currently read these rows. Before enabling RLS, inspect all server-side callers and preserve the intended service-role path. No changes were made.

## Tables and columns

### private.nexora_phone_signup_attempts
RLS: DISABLED

| Column | Type | Nullable |
|---|---|---|
| `id` | `bigint` | no |
| `phone_hash` | `text` | no |
| `ip_hash` | `text` | no |
| `attempted_at` | `timestamp with time zone` | no |

### private.nexora_signup_verifications
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `code_hash` | `text` | yes |
| `expires_at` | `timestamp with time zone` | no |
| `attempts` | `integer` | no |
| `sent_at` | `timestamp with time zone` | no |
| `verified_at` | `timestamp with time zone` | yes |

### private.nexora_verified_rpc_function_backup
RLS: DISABLED

| Column | Type | Nullable |
|---|---|---|
| `function_oid` | `oid` | no |
| `function_signature` | `text` | no |
| `original_definition` | `text` | no |
| `backed_up_at` | `timestamp with time zone` | no |

### public.commandes
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `bigint` | no |
| `created_at` | `timestamp with time zone` | yes |
| `nom_client` | `text` | yes |
| `telephone` | `text` | yes |
| `adresse` | `text` | yes |
| `produit` | `text` | yes |
| `statut` | `text` | yes |
| `prix` | `numeric` | yes |
| `type_service` | `text` | yes |
| `zone` | `text` | yes |
| `lieu_retrait` | `text` | yes |
| `adresse_livraison` | `text` | yes |
| `details` | `text` | yes |

### public.comments
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `post_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `content` | `text` | no |
| `created_at` | `timestamp with time zone` | yes |
| `parent_id` | `uuid` | yes |
| `page_id` | `uuid` | yes |

### public.conversation_members
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `conversation_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `role` | `text` | no |
| `joined_at` | `timestamp with time zone` | no |
| `last_read_at` | `timestamp with time zone` | yes |

### public.conversations
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `title` | `text` | yes |
| `is_group` | `boolean` | no |
| `created_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |
| `last_message_at` | `timestamp with time zone` | no |

### public.follows
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `follower_id` | `uuid` | no |
| `following_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.friend_requests
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `sender_id` | `uuid` | no |
| `receiver_id` | `uuid` | no |
| `status` | `text` | yes |
| `created_at` | `timestamp with time zone` | yes |

### public.group_conversations
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `name` | `text` | no |
| `avatar_url` | `text` | yes |
| `created_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.group_members
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `group_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `role` | `text` | no |
| `joined_at` | `timestamp with time zone` | no |

### public.group_messages
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `group_id` | `uuid` | no |
| `sender_id` | `uuid` | no |
| `content` | `text` | yes |
| `media_url` | `text` | yes |
| `media_type` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.likes
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `post_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | yes |
| `emoji` | `text` | no |

### public.message_attachments
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `conversation_id` | `uuid` | no |
| `uploaded_by` | `uuid` | no |
| `message_id` | `uuid` | yes |
| `file_path` | `text` | no |
| `media_type` | `text` | no |
| `file_name` | `text` | yes |
| `file_size` | `bigint` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.messages
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `sender_id` | `uuid` | no |
| `receiver_id` | `uuid` | yes |
| `content` | `text` | yes |
| `media_url` | `text` | yes |
| `created_at` | `timestamp with time zone` | yes |
| `read_at` | `timestamp with time zone` | yes |
| `conversation_id` | `uuid` | yes |

### public.music_admin_permissions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `granted_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.music_library
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `title` | `text` | no |
| `artist` | `text` | yes |
| `category` | `text` | no |
| `status` | `text` | no |
| `audio_url` | `text` | no |
| `cover_url` | `text` | yes |
| `created_by` | `uuid` | yes |
| `is_active` | `boolean` | no |
| `play_count` | `bigint` | no |
| `created_at` | `timestamp with time zone` | no |
| `source_type` | `text` | no |
| `source_url` | `text` | yes |
| `rights_note` | `text` | yes |
| `sort_order` | `integer` | no |

### public.nexora_ad_campaigns
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `campaign_type` | `text` | no |
| `title` | `text` | no |
| `description` | `text` | yes |
| `creative_url` | `text` | yes |
| `target_url` | `text` | yes |
| `budget_dzd` | `integer` | no |
| `duration_days` | `integer` | no |
| `payment_method` | `text` | yes |
| `payment_reference` | `text` | yes |
| `payment_status` | `text` | no |
| `status` | `text` | no |
| `started_at` | `timestamp with time zone` | yes |
| `ends_at` | `timestamp with time zone` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `is_free` | `boolean` | no |
| `promotion_target_type` | `text` | yes |
| `promotion_target_id` | `uuid` | yes |
| `audience_type` | `text` | no |
| `audience_location` | `text` | yes |
| `creative_storage_path` | `text` | yes |
| `impressions` | `bigint` | no |
| `clicks` | `bigint` | no |
| `visits` | `bigint` | no |
| `unit_price_dzd` | `integer` | no |
| `payment_proof_storage_path` | `text` | yes |
| `payment_confirmed_at` | `timestamp with time zone` | yes |

### public.nexora_ad_event_dedup
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `campaign_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `event_type` | `text` | no |
| `window_start` | `timestamp with time zone` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_ad_pricing
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `campaign_type` | `text` | no |
| `price_per_day_dzd` | `integer` | no |
| `enabled` | `boolean` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ad_settings
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `boolean` | no |
| `adsense_enabled` | `boolean` | no |
| `adsense_client` | `text` | yes |
| `adsense_slot` | `text` | yes |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ai_chat_usage
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `minute_bucket` | `timestamp with time zone` | no |
| `minute_count` | `integer` | no |
| `day_bucket` | `date` | no |
| `day_count` | `integer` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ai_eval_cases
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `suite_id` | `uuid` | no |
| `case_key` | `text` | no |
| `input_payload` | `jsonb` | no |
| `expected_checks` | `jsonb` | no |
| `risk_level` | `text` | no |
| `language_tag` | `text` | no |
| `enabled` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_ai_eval_results
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `run_id` | `uuid` | no |
| `case_id` | `uuid` | yes |
| `case_key` | `text` | no |
| `passed` | `boolean` | no |
| `score` | `numeric(6,5)` | yes |
| `latency_ms` | `integer` | yes |
| `token_usage` | `jsonb` | no |
| `checks` | `jsonb` | no |
| `failure_code` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_ai_eval_runs
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `model_key` | `text` | no |
| `model_version` | `text` | no |
| `suite_key` | `text` | no |
| `runtime_version` | `text` | no |
| `status` | `text` | no |
| `total_cases` | `integer` | no |
| `passed_cases` | `integer` | no |
| `failed_cases` | `integer` | no |
| `metrics` | `jsonb` | no |
| `started_at` | `timestamp with time zone` | yes |
| `completed_at` | `timestamp with time zone` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_ai_eval_suites
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `suite_key` | `text` | no |
| `title` | `text` | no |
| `description` | `text` | no |
| `language_tags` | `text[]` | no |
| `is_active` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ai_generation_jobs
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `capability` | `text` | no |
| `model_key` | `text` | yes |
| `model_version` | `text` | yes |
| `status` | `text` | no |
| `client_request_id` | `text` | yes |
| `request_fingerprint` | `text` | yes |
| `input_metadata` | `jsonb` | no |
| `output_object_path` | `text` | yes |
| `error_code` | `text` | yes |
| `usage_metadata` | `jsonb` | no |
| `created_at` | `timestamp with time zone` | no |
| `started_at` | `timestamp with time zone` | yes |
| `completed_at` | `timestamp with time zone` | yes |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ai_image_usage
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `usage_date` | `date` | no |
| `successful_count` | `integer` | no |
| `pending_count` | `integer` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ai_model_registry
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `model_key` | `text` | no |
| `model_version` | `text` | no |
| `capabilities` | `text[]` | no |
| `source_kind` | `text` | no |
| `license_reference` | `text` | yes |
| `artifact_sha256` | `text` | yes |
| `runtime_adapter_version` | `text` | yes |
| `hardware_profile` | `jsonb` | no |
| `limits` | `jsonb` | no |
| `evaluation_report` | `jsonb` | no |
| `deployment_state` | `text` | no |
| `external_network_approved` | `boolean` | no |
| `approval_reference` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_ai_runtime_events
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `bigint` | no |
| `event_key` | `text` | no |
| `severity` | `text` | no |
| `model_key` | `text` | yes |
| `model_version` | `text` | yes |
| `request_id` | `text` | yes |
| `latency_ms` | `integer` | yes |
| `metadata` | `jsonb` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_app_installations
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `install_id` | `uuid` | no |
| `platform` | `text` | no |
| `first_seen_at` | `timestamp with time zone` | no |

### public.nexora_aqdili_owner_cards
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `order_id` | `uuid` | no |
| `customer_id` | `uuid` | no |
| `service_status` | `text` | no |
| `owner_received_at` | `timestamp with time zone` | no |
| `courier_reported_at` | `timestamp with time zone` | yes |
| `delivered_at` | `timestamp with time zone` | yes |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_applications
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `full_name` | `text` | no |
| `phone` | `text` | no |
| `gender` | `text` | yes |
| `wilaya` | `text` | yes |
| `municipality` | `text` | yes |
| `address` | `text` | yes |
| `transport_type` | `text` | no |
| `has_transport` | `boolean` | no |
| `experience` | `text` | yes |
| `availability` | `text` | yes |
| `photo_url` | `text` | yes |
| `transport_photo_url` | `text` | yes |
| `notes` | `text` | yes |
| `status` | `text` | no |
| `reviewed_by` | `uuid` | yes |
| `reviewed_at` | `timestamp with time zone` | yes |
| `created_at` | `timestamp with time zone` | no |
| `age` | `integer` | yes |

### public.nexora_delivery_assignments
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `courier_id` | `uuid` | no |
| `assigned_by` | `uuid` | no |
| `status` | `text` | no |
| `assigned_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_complaints
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `submitted_by` | `uuid` | no |
| `complainant_role` | `text` | no |
| `complaint_type` | `text` | no |
| `description` | `text` | no |
| `photo_url` | `text` | yes |
| `status` | `text` | no |
| `admin_decision` | `text` | yes |
| `reviewed_by` | `uuid` | yes |
| `reviewed_at` | `timestamp with time zone` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_conversations
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `customer_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_courier_locations
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `courier_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `latitude` | `double precision` | no |
| `longitude` | `double precision` | no |
| `accuracy_m` | `double precision` | yes |
| `recorded_at` | `timestamp with time zone` | no |

### public.nexora_delivery_courier_payouts
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `courier_id` | `uuid` | no |
| `amount` | `numeric(12,2)` | no |
| `payment_method` | `text` | no |
| `transfer_reference` | `text` | no |
| `paid_at` | `timestamp with time zone` | no |
| `paid_by` | `uuid` | no |
| `notes` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_couriers
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `application_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `full_name` | `text` | no |
| `phone` | `text` | no |
| `gender` | `text` | yes |
| `wilaya` | `text` | yes |
| `municipality` | `text` | yes |
| `address` | `text` | yes |
| `transport_type` | `text` | no |
| `has_transport` | `boolean` | no |
| `status` | `text` | no |
| `approved_by` | `uuid` | no |
| `approved_at` | `timestamp with time zone` | no |
| `created_at` | `timestamp with time zone` | no |
| `is_online` | `boolean` | no |
| `last_seen_at` | `timestamp with time zone` | yes |
| `age` | `integer` | yes |
| `can_view_own_delivery_history` | `boolean` | no |
| `can_view_customer_names` | `boolean` | no |

### public.nexora_delivery_customer_memberships
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `full_name` | `text` | no |
| `phone` | `text` | no |
| `wilaya` | `text` | no |
| `municipality` | `text` | no |
| `address` | `text` | no |
| `status` | `text` | no |
| `membership_code` | `text` | yes |
| `reviewed_by` | `uuid` | yes |
| `reviewed_at` | `timestamp with time zone` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_events
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `courier_id` | `uuid` | no |
| `event_type` | `text` | no |
| `details` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_merchant_parcels
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `merchant_id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `tracking_code` | `text` | no |
| `pickup_mode` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_merchants
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `full_name` | `text` | no |
| `phone` | `text` | no |
| `shop_address` | `text` | no |
| `trade_type` | `text` | no |
| `business_type` | `text` | no |
| `shop_location` | `text` | yes |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `reviewed_by` | `uuid` | yes |
| `reviewed_at` | `timestamp with time zone` | yes |
| `store_name` | `text` | no |
| `store_description` | `text` | yes |
| `store_category` | `text` | yes |
| `store_avatar_url` | `text` | yes |
| `updated_at` | `timestamp with time zone` | no |
| `shop_wilaya` | `text` | yes |
| `store_cover_url` | `text` | yes |
| `whatsapp_phone` | `text` | yes |
| `instagram_url` | `text` | yes |
| `facebook_url` | `text` | yes |
| `opening_hours` | `text` | yes |
| `delivery_available` | `boolean` | no |
| `minimum_order_amount` | `numeric(12,2)` | no |
| `is_featured` | `boolean` | no |
| `featured_until` | `timestamp with time zone` | yes |

### public.nexora_delivery_messages
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `conversation_id` | `uuid` | no |
| `order_id` | `uuid` | yes |
| `sender_id` | `uuid` | no |
| `sender_role` | `text` | no |
| `message` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_order_details
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `order_id` | `uuid` | no |
| `customer_id` | `uuid` | no |
| `customer_name` | `text` | no |
| `customer_phone` | `text` | no |
| `pickup_contact` | `text` | yes |
| `pickup_phone` | `text` | yes |
| `pickup_address` | `text` | no |
| `delivery_address` | `text` | no |
| `item_description` | `text` | no |
| `item_size` | `text` | yes |
| `approximate_weight` | `numeric(10,2)` | yes |
| `photo_url` | `text` | yes |
| `purchase_budget` | `numeric(12,2)` | yes |
| `notes` | `text` | yes |
| `payment_method` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `sender_surname` | `text` | yes |
| `sender_wilaya` | `text` | yes |
| `sender_municipality` | `text` | yes |
| `sender_address` | `text` | yes |
| `pickup_method` | `text` | no |
| `recipient_name` | `text` | yes |
| `recipient_surname` | `text` | yes |
| `recipient_phone` | `text` | yes |
| `recipient_wilaya` | `text` | yes |
| `recipient_municipality` | `text` | yes |
| `recipient_address` | `text` | yes |
| `allow_recipient_open_before_payment` | `boolean` | no |
| `purchase_place_name` | `text` | yes |
| `purchase_place_type` | `text` | yes |
| `purchase_place_phone` | `text` | yes |
| `purchase_place_address` | `text` | yes |
| `purchase_place_latitude` | `numeric` | yes |
| `purchase_place_longitude` | `numeric` | yes |
| `purchase_item` | `text` | yes |
| `purchase_quantity` | `text` | yes |
| `customer_latitude` | `numeric` | yes |
| `customer_longitude` | `numeric` | yes |
| `recipient_latitude` | `numeric` | yes |
| `recipient_longitude` | `numeric` | yes |
| `purchase_place_wilaya` | `text` | yes |
| `delivery_fee_payer` | `text` | no |

### public.nexora_delivery_order_receipts
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `order_id` | `uuid` | no |
| `confirmed_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_orders
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `customer_id` | `uuid` | no |
| `service_type` | `text` | no |
| `status` | `text` | no |
| `price` | `numeric(12,2)` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `customer_confirmed_at` | `timestamp with time zone` | yes |
| `service_fee` | `numeric` | yes |
| `courier_earning` | `numeric` | yes |
| `discount_amount` | `numeric` | no |
| `tracking_code` | `text` | yes |
| `customer_approved_at` | `timestamp with time zone` | yes |
| `customer_declined_at` | `timestamp with time zone` | yes |
| `cash_collection_status` | `text` | no |
| `cash_collected_at` | `timestamp with time zone` | yes |
| `cash_collected_by` | `uuid` | yes |
| `payment_method` | `text` | no |
| `payment_status` | `text` | no |
| `payment_reference` | `text` | yes |
| `payment_submitted_at` | `timestamp with time zone` | yes |
| `payment_verified_at` | `timestamp with time zone` | yes |
| `payment_verified_by` | `uuid` | yes |
| `delivery_distance_km` | `numeric(10,2)` | yes |
| `delivery_pricing_wilaya` | `text` | yes |
| `delivery_pricing_municipality` | `text` | yes |
| `courier_rate_per_km` | `numeric(10,2)` | yes |
| `platform_rate_per_km` | `numeric(10,2)` | yes |
| `distance_delivery_total` | `numeric(12,2)` | yes |

### public.nexora_delivery_owner
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `singleton_id` | `boolean` | no |
| `owner_user_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_purchase_entries
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `courier_id` | `uuid` | no |
| `items` | `jsonb` | no |
| `items_total` | `numeric(12,2)` | no |
| `receipt_url` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_purchase_invoices
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `customer_id` | `uuid` | no |
| `items` | `jsonb` | no |
| `items_total` | `numeric(12,2)` | no |
| `service_fee` | `numeric(12,2)` | no |
| `delivery_fee` | `numeric(12,2)` | no |
| `total` | `numeric(12,2)` | no |
| `receipt_url` | `text` | yes |
| `status` | `text` | no |
| `created_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |
| `finalized_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_delivery_ratings
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `order_id` | `uuid` | no |
| `courier_id` | `uuid` | no |
| `customer_id` | `uuid` | no |
| `rating` | `integer` | no |
| `comment` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_delivery_settings
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `singleton_id` | `boolean` | no |
| `accepting_orders` | `boolean` | no |
| `allow_parcel` | `boolean` | no |
| `allow_purchase` | `boolean` | no |
| `allow_transport` | `boolean` | no |
| `public_notice` | `text` | yes |
| `updated_by` | `uuid` | yes |
| `updated_at` | `timestamp with time zone` | no |
| `allow_delivery_outside_algeria` | `boolean` | no |
| `allow_taxi_outside_algeria` | `boolean` | no |

### public.nexora_delivery_staff
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `can_view_orders` | `boolean` | no |
| `can_manage_orders` | `boolean` | no |
| `can_view_customer_data` | `boolean` | no |
| `can_manage_couriers` | `boolean` | no |
| `can_assign_couriers` | `boolean` | no |
| `can_manage_prices` | `boolean` | no |
| `can_view_reports` | `boolean` | no |
| `can_manage_settings` | `boolean` | no |
| `can_manage_staff` | `boolean` | no |
| `is_active` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `can_manage_complaints` | `boolean` | no |
| `can_reply_to_customers` | `boolean` | no |
| `can_view_courier_history` | `boolean` | no |
| `can_confirm_cash` | `boolean` | no |
| `can_manage_merchants` | `boolean` | no |
| `can_view_courier_locations` | `boolean` | no |
| `can_receive_payment_notifications` | `boolean` | no |
| `can_verify_baridimob` | `boolean` | no |
| `can_manage_jobs` | `boolean` | no |

### public.nexora_delivery_zone_pricing
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `wilaya` | `text` | no |
| `municipality` | `text` | no |
| `courier_rate_per_km` | `numeric(10,2)` | no |
| `platform_rate_per_km` | `numeric(10,2)` | no |
| `is_enabled` | `boolean` | no |
| `created_by` | `uuid` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_external_news
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `source_id` | `uuid` | yes |
| `external_id` | `text` | no |
| `title` | `text` | no |
| `summary` | `text` | yes |
| `article_url` | `text` | no |
| `image_url` | `text` | yes |
| `category` | `text` | no |
| `published_at` | `timestamp with time zone` | yes |
| `is_published` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |
| `source_name` | `text` | yes |

### public.nexora_external_news_interactions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `news_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `kind` | `text` | no |
| `content` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_external_video_interactions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `video_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `kind` | `text` | no |
| `content` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_external_videos
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `video_id` | `text` | no |
| `external_id` | `text` | no |
| `title` | `text` | no |
| `description` | `text` | yes |
| `channel_name` | `text` | no |
| `source_name` | `text` | no |
| `category` | `text` | no |
| `thumbnail_url` | `text` | yes |
| `embed_url` | `text` | no |
| `watch_url` | `text` | no |
| `published_at` | `timestamp with time zone` | yes |
| `is_published` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_fcm_device_tokens
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `fcm_token` | `text` | no |
| `platform` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_jobs_applicant_private
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `full_name` | `text` | no |
| `phone` | `text` | no |
| `address` | `text` | no |
| `age` | `smallint` | no |
| `education_level` | `text` | no |
| `certificates` | `text` | yes |
| `experience` | `text` | yes |
| `skills` | `text` | yes |
| `preferred_work` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_jobs_applications
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `listing_id` | `uuid` | no |
| `applicant_id` | `uuid` | no |
| `age` | `smallint` | no |
| `preferred_work` | `text` | no |
| `education_level` | `text` | no |
| `certificates` | `text` | yes |
| `experience` | `text` | yes |
| `skills` | `text` | yes |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_jobs_contact_requests
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `application_id` | `uuid` | no |
| `listing_id` | `uuid` | no |
| `employer_id` | `uuid` | no |
| `applicant_id` | `uuid` | no |
| `consent_status` | `text` | no |
| `requested_at` | `timestamp with time zone` | no |
| `responded_at` | `timestamp with time zone` | yes |

### public.nexora_jobs_employer_private
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `full_name` | `text` | no |
| `phone` | `text` | no |
| `address` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_jobs_listings
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `employer_id` | `uuid` | no |
| `work_type` | `text` | no |
| `description` | `text` | yes |
| `location` | `text` | no |
| `worker_age` | `smallint` | yes |
| `worker_gender` | `text` | yes |
| `required_certificate` | `text` | yes |
| `required_experience` | `text` | yes |
| `salary` | `text` | yes |
| `schedule` | `text` | yes |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_live_blocks
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `session_id` | `uuid` | no |
| `host_id` | `uuid` | no |
| `blocked_user_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_live_comments
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `session_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `body` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_live_join_requests
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `session_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_live_participants
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `session_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `role` | `text` | no |
| `state` | `text` | no |
| `camera_enabled` | `boolean` | no |
| `mic_enabled` | `boolean` | no |
| `joined_at` | `timestamp with time zone` | no |
| `left_at` | `timestamp with time zone` | yes |
| `host_muted` | `boolean` | no |

### public.nexora_live_sessions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `host_id` | `uuid` | no |
| `title` | `text` | no |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `ended_at` | `timestamp with time zone` | yes |
| `is_paused` | `boolean` | no |
| `audio_only` | `boolean` | no |

### public.nexora_marketplace_orders
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `store_id` | `uuid` | no |
| `product_id` | `uuid` | yes |
| `customer_id` | `uuid` | no |
| `product_title` | `text` | no |
| `quantity` | `integer` | no |
| `unit_price` | `numeric(12,2)` | no |
| `customer_name` | `text` | no |
| `customer_phone` | `text` | no |
| `recipient_wilaya` | `text` | no |
| `recipient_municipality` | `text` | no |
| `recipient_address` | `text` | no |
| `notes` | `text` | yes |
| `status` | `text` | no |
| `delivery_order_id` | `uuid` | yes |
| `tracking_code` | `text` | yes |
| `sent_to_merchant_at` | `timestamp with time zone` | yes |
| `merchant_responded_at` | `timestamp with time zone` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `payment_method` | `text` | no |

### public.nexora_marketplace_product_comments
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `product_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `body` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_marketplace_product_reactions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `product_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `emoji` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_marketplace_products
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `merchant_id` | `uuid` | no |
| `title` | `text` | no |
| `description` | `text` | no |
| `price` | `numeric(12,2)` | no |
| `category` | `text` | no |
| `image_url` | `text` | yes |
| `stock_quantity` | `integer` | no |
| `is_available` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `brand` | `text` | yes |
| `sku` | `text` | yes |
| `compare_at_price` | `numeric(12,2)` | yes |
| `is_featured` | `boolean` | no |

### public.nexora_news_sources
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `name` | `text` | no |
| `feed_url` | `text` | no |
| `category` | `text` | no |
| `is_active` | `boolean` | no |
| `created_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `last_fetched_at` | `timestamp with time zone` | yes |
| `last_error` | `text` | yes |

### public.nexora_owner_content_metrics
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `content_id` | `uuid` | no |
| `captured_at` | `timestamp with time zone` | no |
| `views` | `bigint` | yes |
| `reach` | `bigint` | yes |
| `impressions` | `bigint` | yes |
| `likes` | `bigint` | yes |
| `comments` | `bigint` | yes |
| `shares` | `bigint` | yes |
| `saves` | `bigint` | yes |
| `watch_time_seconds` | `bigint` | yes |
| `followers_gained` | `bigint` | yes |
| `estimated_revenue` | `numeric(14,2)` | yes |
| `revenue_currency` | `text` | no |
| `metric_source` | `text` | no |
| `raw_metrics` | `jsonb` | no |
| `performance_level` | `text` | no |
| `recommendations` | `jsonb` | no |

### public.nexora_owner_creative_project_versions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `project_id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `version` | `integer` | no |
| `title` | `text` | no |
| `project_type` | `text` | no |
| `status` | `text` | no |
| `brief` | `jsonb` | no |
| `working_content` | `text` | no |
| `last_checkpoint` | `text` | no |
| `next_step` | `text` | no |
| `platform_targets` | `text[]` | no |
| `monetization_plan` | `jsonb` | no |
| `saved_at` | `timestamp with time zone` | no |

### public.nexora_owner_creative_projects
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `title` | `text` | no |
| `project_type` | `text` | no |
| `status` | `text` | no |
| `brief` | `jsonb` | no |
| `working_content` | `text` | no |
| `last_checkpoint` | `text` | no |
| `next_step` | `text` | no |
| `platform_targets` | `text[]` | no |
| `monetization_plan` | `jsonb` | no |
| `version` | `integer` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_owner_creator_revenue
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `project_id` | `uuid` | yes |
| `revenue_type` | `text` | no |
| `platform` | `text` | no |
| `title` | `text` | no |
| `amount_dzd` | `numeric(14,2)` | no |
| `entry_status` | `text` | no |
| `entry_date` | `date` | no |
| `notes` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_owner_expenses
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `amount_dzd` | `numeric(14,2)` | no |
| `category` | `text` | no |
| `description` | `text` | no |
| `expense_date` | `date` | no |
| `created_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_owner_published_content
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `project_id` | `uuid` | yes |
| `social_account_id` | `uuid` | yes |
| `platform` | `text` | no |
| `title` | `text` | no |
| `content_url` | `text` | no |
| `external_content_id` | `text` | no |
| `published_at` | `timestamp with time zone` | yes |
| `tracking_status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_owner_saved_targets
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `target_type` | `text` | no |
| `target_id` | `uuid` | no |
| `duration_days` | `integer` | no |
| `started_at` | `timestamp with time zone` | no |
| `ends_at` | `timestamp with time zone` | no |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_owner_social_accounts
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `owner_id` | `uuid` | no |
| `platform` | `text` | no |
| `account_label` | `text` | no |
| `external_account_id` | `text` | no |
| `connection_status` | `text` | no |
| `granted_scopes` | `text[]` | no |
| `last_synced_at` | `timestamp with time zone` | yes |
| `last_sync_status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_page_admins
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `page_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `can_publish` | `boolean` | no |
| `can_delete_posts` | `boolean` | no |
| `can_reply_comments` | `boolean` | no |
| `can_edit_page` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_page_followers
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `page_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | yes |

### public.nexora_pages
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `name` | `text` | yes |
| `owner_id` | `uuid` | no |
| `username` | `text` | no |
| `description` | `text` | yes |
| `category` | `text` | yes |
| `avatar_url` | `text` | yes |
| `cover_url` | `text` | yes |
| `is_public` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `allow_comments` | `boolean` | no |
| `allow_reactions` | `boolean` | no |
| `allow_sharing` | `boolean` | no |
| `linked_profile_id` | `uuid` | yes |

### public.nexora_password_recovery_requests
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `phone` | `text` | no |
| `request_key` | `text` | no |
| `status` | `text` | no |
| `request_count` | `integer` | no |
| `created_at` | `timestamp with time zone` | no |
| `last_requested_at` | `timestamp with time zone` | no |

### public.nexora_platform_settings
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `boolean` | no |
| `show_member_discovery` | `boolean` | no |
| `updated_at` | `timestamp with time zone` | no |
| `updated_by` | `uuid` | yes |

### public.nexora_saved_videos
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `post_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.nexora_social_promotion_requests
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `target_type` | `text` | no |
| `platform` | `text[]` | no |
| `target_url` | `text` | no |
| `display_name` | `text` | no |
| `campaign_goal` | `text` | no |
| `target_countries` | `text[]` | no |
| `target_languages` | `text[]` | no |
| `audience_description` | `text` | yes |
| `duration_days` | `integer` | no |
| `client_ad_budget` | `numeric(12,2)` | no |
| `budget_currency` | `text` | no |
| `service_fee_quote` | `numeric(12,2)` | yes |
| `ad_budget_quote` | `numeric(12,2)` | yes |
| `client_contact` | `text` | yes |
| `request_notes` | `text` | yes |
| `status` | `text` | no |
| `owner_notes` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_taxi_driver_applications
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `first_name` | `text` | no |
| `last_name` | `text` | no |
| `phone` | `text` | no |
| `residence` | `text` | no |
| `vehicle_type` | `text` | no |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.nexora_taxi_requests
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `first_name` | `text` | no |
| `last_name` | `text` | no |
| `phone` | `text` | no |
| `pickup_location` | `text` | no |
| `destination` | `text` | no |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |
| `passengers` | `integer` | no |
| `assigned_driver_id` | `uuid` | yes |

### public.nexora_user_presence
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `user_id` | `uuid` | no |
| `show_online` | `boolean` | no |
| `last_seen_at` | `timestamp with time zone` | no |

### public.nexora_video_sources
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `name` | `text` | no |
| `channel_id` | `text` | no |
| `category` | `text` | no |
| `is_active` | `boolean` | no |
| `last_fetched_at` | `timestamp with time zone` | yes |
| `last_error` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.notifications
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `actor_id` | `uuid` | yes |
| `type` | `text` | no |
| `content` | `text` | yes |
| `is_read` | `boolean` | yes |
| `created_at` | `timestamp with time zone` | yes |
| `target_post_id` | `uuid` | yes |
| `target_comment_id` | `uuid` | yes |
| `target_page_id` | `uuid` | yes |
| `target_external_news_id` | `uuid` | yes |

### public.post_shares
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `post_id` | `uuid` | no |
| `shared_by` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

### public.posts
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `content` | `text` | yes |
| `media_url` | `text` | yes |
| `media_type` | `text` | yes |
| `created_at` | `timestamp with time zone` | yes |
| `allow_sharing` | `boolean` | no |
| `visibility` | `text` | no |
| `interaction_permission` | `text` | no |
| `download_permission` | `text` | no |
| `tag_permission` | `text` | no |
| `share_permission` | `text` | no |
| `media_urls` | `text[]` | no |
| `music_track_id` | `uuid` | yes |
| `music_url` | `text` | yes |
| `music_title` | `text` | yes |
| `music_artist` | `text` | yes |
| `page_id` | `uuid` | yes |

### public.profiles
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `display_name` | `text` | yes |
| `username` | `text` | yes |
| `avatar_url` | `text` | yes |
| `bio` | `text` | yes |
| `created_at` | `timestamp with time zone` | yes |
| `hide_friends` | `boolean` | no |
| `hide_followers` | `boolean` | no |
| `country` | `text` | yes |
| `chat_avatar_shape` | `text` | no |
| `account_visibility` | `text` | no |
| `friend_requests_enabled` | `boolean` | no |
| `message_privacy` | `text` | no |
| `account_mode` | `text` | no |
| `profile_work_type` | `text` | yes |
| `profile_gender` | `text` | yes |
| `profile_birth_date` | `date` | yes |
| `profile_marital_status` | `text` | yes |
| `profile_visibility` | `jsonb` | no |
| `cover_url` | `text` | yes |

### public.reports
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `reporter_id` | `uuid` | no |
| `reported_user_id` | `uuid` | yes |
| `post_id` | `uuid` | yes |
| `reason` | `text` | no |
| `details` | `text` | yes |
| `status` | `text` | no |
| `created_at` | `timestamp with time zone` | no |

### public.social_group_members
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `group_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `role` | `text` | no |
| `status` | `text` | no |
| `can_publish_without_approval` | `boolean` | no |
| `joined_at` | `timestamp with time zone` | no |

### public.social_group_publications
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `group_id` | `uuid` | no |
| `post_id` | `uuid` | no |
| `published_by` | `uuid` | no |
| `status` | `text` | no |
| `reviewed_by` | `uuid` | yes |
| `reviewed_at` | `timestamp with time zone` | yes |
| `review_note` | `text` | yes |
| `created_at` | `timestamp with time zone` | no |

### public.social_groups
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `name` | `text` | no |
| `description` | `text` | yes |
| `avatar_url` | `text` | yes |
| `created_by` | `uuid` | no |
| `membership_type` | `text` | no |
| `posting_approval_required` | `boolean` | no |
| `created_at` | `timestamp with time zone` | no |

### public.stories
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `media_url` | `text` | no |
| `media_type` | `text` | yes |
| `created_at` | `timestamp with time zone` | yes |
| `expires_at` | `timestamp with time zone` | yes |
| `visibility` | `text` | no |
| `media_urls` | `jsonb` | no |
| `caption` | `text` | yes |
| `caption_position` | `jsonb` | yes |
| `media_transform` | `jsonb` | yes |
| `audio_path` | `text` | yes |

### public.story_reactions
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `story_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `emoji` | `text` | no |
| `created_at` | `timestamp with time zone` | no |
| `updated_at` | `timestamp with time zone` | no |

### public.story_views
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `story_id` | `uuid` | no |
| `user_id` | `uuid` | no |
| `viewed_at` | `timestamp with time zone` | no |

### public.user_blocks
RLS: enabled

| Column | Type | Nullable |
|---|---|---|
| `id` | `uuid` | no |
| `blocker_id` | `uuid` | no |
| `blocked_id` | `uuid` | no |
| `created_at` | `timestamp with time zone` | no |

## Constraints

| Table | Constraint | Type | Columns | Referenced table |
|---|---|---|---|---|
| private.nexora_phone_signup_attempts | nexora_phone_signup_attempts_pkey | PRIMARY KEY | id |  |
| private.nexora_signup_verifications | nexora_signup_verifications_pkey | PRIMARY KEY | user_id |  |
| private.nexora_signup_verifications | nexora_signup_verifications_user_id_fkey | FOREIGN KEY | user_id | users |
| private.nexora_verified_rpc_function_backup | nexora_verified_rpc_function_backup_pkey | PRIMARY KEY | function_oid |  |
| public.commandes | commandes_pkey | PRIMARY KEY | id |  |
| public.comments | comments_page_id_fkey | FOREIGN KEY | page_id | nexora_pages |
| public.comments | comments_parent_id_fkey | FOREIGN KEY | parent_id | comments |
| public.comments | comments_pkey | PRIMARY KEY | id |  |
| public.comments | comments_post_id_fkey | FOREIGN KEY | post_id | posts |
| public.comments | comments_user_id_fkey | FOREIGN KEY | user_id | users |
| public.conversation_members | conversation_members_conversation_id_fkey | FOREIGN KEY | conversation_id | conversations |
| public.conversation_members | conversation_members_pkey | PRIMARY KEY | conversation_id, user_id |  |
| public.conversation_members | conversation_members_user_id_fkey | FOREIGN KEY | user_id | users |
| public.conversations | conversations_created_by_fkey | FOREIGN KEY | created_by | users |
| public.conversations | conversations_pkey | PRIMARY KEY | id |  |
| public.follows | follows_follower_id_fkey | FOREIGN KEY | follower_id | users |
| public.follows | follows_following_id_fkey | FOREIGN KEY | following_id | users |
| public.follows | follows_no_self_follow | CHECK | follower_id, following_id |  |
| public.follows | follows_pkey | PRIMARY KEY | id |  |
| public.follows | follows_unique_pair | UNIQUE | follower_id, following_id |  |
| public.friend_requests | friend_requests_check | CHECK | sender_id, receiver_id |  |
| public.friend_requests | friend_requests_pkey | PRIMARY KEY | id |  |
| public.friend_requests | friend_requests_receiver_id_fkey | FOREIGN KEY | receiver_id | users |
| public.friend_requests | friend_requests_sender_id_fkey | FOREIGN KEY | sender_id | users |
| public.friend_requests | friend_requests_sender_id_receiver_id_key | UNIQUE | sender_id, receiver_id |  |
| public.friend_requests | friend_requests_status_check | CHECK | status |  |
| public.group_conversations | group_conversations_created_by_fkey | FOREIGN KEY | created_by | users |
| public.group_conversations | group_conversations_pkey | PRIMARY KEY | id |  |
| public.group_members | group_members_group_id_fkey | FOREIGN KEY | group_id | group_conversations |
| public.group_members | group_members_group_id_user_id_key | UNIQUE | group_id, user_id |  |
| public.group_members | group_members_pkey | PRIMARY KEY | id |  |
| public.group_members | group_members_role_check | CHECK | role |  |
| public.group_members | group_members_user_id_fkey | FOREIGN KEY | user_id | users |
| public.group_messages | group_messages_group_id_fkey | FOREIGN KEY | group_id | group_conversations |
| public.group_messages | group_messages_pkey | PRIMARY KEY | id |  |
| public.group_messages | group_messages_sender_id_fkey | FOREIGN KEY | sender_id | users |
| public.likes | likes_pkey | PRIMARY KEY | id |  |
| public.likes | likes_post_id_fkey | FOREIGN KEY | post_id | posts |
| public.likes | likes_post_id_user_id_key | UNIQUE | post_id, user_id |  |
| public.likes | likes_user_id_fkey | FOREIGN KEY | user_id | users |
| public.message_attachments | message_attachments_conversation_id_fkey | FOREIGN KEY | conversation_id | conversations |
| public.message_attachments | message_attachments_file_path_key | UNIQUE | file_path |  |
| public.message_attachments | message_attachments_media_type_check | CHECK | media_type |  |
| public.message_attachments | message_attachments_message_id_fkey | FOREIGN KEY | message_id | messages |
| public.message_attachments | message_attachments_pkey | PRIMARY KEY | id |  |
| public.message_attachments | message_attachments_uploaded_by_fkey | FOREIGN KEY | uploaded_by | users |
| public.messages | messages_conversation_id_fkey | FOREIGN KEY | conversation_id | conversations |
| public.messages | messages_pkey | PRIMARY KEY | id |  |
| public.messages | messages_receiver_id_fkey | FOREIGN KEY | receiver_id | users |
| public.messages | messages_sender_id_fkey | FOREIGN KEY | sender_id | users |
| public.music_admin_permissions | music_admin_permissions_pkey | PRIMARY KEY | user_id |  |
| public.music_admin_permissions | music_admin_permissions_user_id_fkey | FOREIGN KEY | user_id | users |
| public.music_library | music_library_created_by_fkey | FOREIGN KEY | created_by | users |
| public.music_library | music_library_pkey | PRIMARY KEY | id |  |
| public.music_library | music_library_source_type_check | CHECK | source_type |  |
| public.music_library | music_library_status_check | CHECK | status |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_audience_location_check | CHECK | audience_type, audience_location |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_audience_type_check | CHECK | audience_type |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_budget_dzd_check | CHECK | budget_dzd |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_campaign_type_check | CHECK | campaign_type |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_duration_days_check | CHECK | duration_days |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_payment_method_check | CHECK | payment_method |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_payment_status_check | CHECK | payment_status |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_pkey | PRIMARY KEY | id |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_status_check | CHECK | status |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_title_check | CHECK | title |  |
| public.nexora_ad_campaigns | nexora_ad_campaigns_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_ad_campaigns | nexora_ads_active_requires_paid | CHECK | status, payment_status, is_free |  |
| public.nexora_ad_campaigns | nexora_ads_free_target_check | CHECK | is_free, promotion_target_type, promotion_target_id, budget_dzd, payment_status |  |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_campaign_id_fkey | FOREIGN KEY | campaign_id | nexora_ad_campaigns |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_event_type_check | CHECK | event_type |  |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_pkey | PRIMARY KEY | campaign_id, user_id, event_type, window_start |  |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_ad_pricing | nexora_ad_pricing_campaign_type_check | CHECK | campaign_type |  |
| public.nexora_ad_pricing | nexora_ad_pricing_pkey | PRIMARY KEY | campaign_type |  |
| public.nexora_ad_pricing | nexora_ad_pricing_price_per_day_dzd_check | CHECK | price_per_day_dzd |  |
| public.nexora_ad_pricing | nexora_ad_pricing_price_range | CHECK | price_per_day_dzd |  |
| public.nexora_ad_settings | nexora_ad_settings_client_format_check | CHECK | adsense_client |  |
| public.nexora_ad_settings | nexora_ad_settings_id_check | CHECK | id |  |
| public.nexora_ad_settings | nexora_ad_settings_pkey | PRIMARY KEY | id |  |
| public.nexora_ad_settings | nexora_ad_settings_slot_format_check | CHECK | adsense_slot |  |
| public.nexora_ai_chat_usage | nexora_ai_chat_usage_day_count_check | CHECK | day_count |  |
| public.nexora_ai_chat_usage | nexora_ai_chat_usage_minute_count_check | CHECK | minute_count |  |
| public.nexora_ai_chat_usage | nexora_ai_chat_usage_pkey | PRIMARY KEY | user_id |  |
| public.nexora_ai_chat_usage | nexora_ai_chat_usage_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_risk_level_check | CHECK | risk_level |  |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_suite_id_case_key_key | UNIQUE | suite_id, case_key |  |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_suite_id_fkey | FOREIGN KEY | suite_id | nexora_ai_eval_suites |
| public.nexora_ai_eval_results | nexora_ai_eval_results_case_id_fkey | FOREIGN KEY | case_id | nexora_ai_eval_cases |
| public.nexora_ai_eval_results | nexora_ai_eval_results_latency_ms_check | CHECK | latency_ms |  |
| public.nexora_ai_eval_results | nexora_ai_eval_results_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_eval_results | nexora_ai_eval_results_run_id_case_key_key | UNIQUE | run_id, case_key |  |
| public.nexora_ai_eval_results | nexora_ai_eval_results_run_id_fkey | FOREIGN KEY | run_id | nexora_ai_eval_runs |
| public.nexora_ai_eval_results | nexora_ai_eval_results_score_check | CHECK | score |  |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_failed_cases_check | CHECK | failed_cases |  |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_passed_cases_check | CHECK | passed_cases |  |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_status_check | CHECK | status |  |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_total_cases_check | CHECK | total_cases |  |
| public.nexora_ai_eval_suites | nexora_ai_eval_suites_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_eval_suites | nexora_ai_eval_suites_suite_key_key | UNIQUE | suite_key |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_capability_check | CHECK | capability |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_client_request_id_check | CHECK | client_request_id |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_request_fingerprint_check | CHECK | request_fingerprint |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_status_check | CHECK | status |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_user_id_client_request_id_key | UNIQUE | user_id, client_request_id |  |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_ai_image_usage | nexora_ai_image_usage_pending_count_check | CHECK | pending_count |  |
| public.nexora_ai_image_usage | nexora_ai_image_usage_pkey | PRIMARY KEY | user_id, usage_date |  |
| public.nexora_ai_image_usage | nexora_ai_image_usage_successful_count_check | CHECK | successful_count |  |
| public.nexora_ai_image_usage | nexora_ai_image_usage_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_ai_model_registry | nexora_ai_model_registry_deployment_state_check | CHECK | deployment_state |  |
| public.nexora_ai_model_registry | nexora_ai_model_registry_model_key_check | CHECK | model_key |  |
| public.nexora_ai_model_registry | nexora_ai_model_registry_model_key_model_version_key | UNIQUE | model_key, model_version |  |
| public.nexora_ai_model_registry | nexora_ai_model_registry_model_version_check | CHECK | model_version |  |
| public.nexora_ai_model_registry | nexora_ai_model_registry_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_model_registry | nexora_ai_model_registry_source_kind_check | CHECK | source_kind |  |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_latency_ms_check | CHECK | latency_ms |  |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_pkey | PRIMARY KEY | id |  |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_severity_check | CHECK | severity |  |
| public.nexora_app_installations | nexora_app_installations_pkey | PRIMARY KEY | install_id |  |
| public.nexora_app_installations | nexora_app_installations_platform_check | CHECK | platform |  |
| public.nexora_aqdili_owner_cards | nexora_aqdili_owner_cards_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_aqdili_owner_cards | nexora_aqdili_owner_cards_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_aqdili_owner_cards | nexora_aqdili_owner_cards_pkey | PRIMARY KEY | order_id |  |
| public.nexora_delivery_applications | nexora_delivery_applications_gender_check | CHECK | gender |  |
| public.nexora_delivery_applications | nexora_delivery_applications_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_applications | nexora_delivery_applications_reviewed_by_fkey | FOREIGN KEY | reviewed_by | users |
| public.nexora_delivery_applications | nexora_delivery_applications_status_check | CHECK | status |  |
| public.nexora_delivery_applications | nexora_delivery_applications_transport_type_check | CHECK | transport_type |  |
| public.nexora_delivery_applications | nexora_delivery_applications_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_delivery_assignments | nexora_delivery_assignments_assigned_by_fkey | FOREIGN KEY | assigned_by | users |
| public.nexora_delivery_assignments | nexora_delivery_assignments_courier_id_fkey | FOREIGN KEY | courier_id | nexora_delivery_couriers |
| public.nexora_delivery_assignments | nexora_delivery_assignments_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_assignments | nexora_delivery_assignments_order_id_key | UNIQUE | order_id |  |
| public.nexora_delivery_assignments | nexora_delivery_assignments_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_assignments | nexora_delivery_assignments_status_check | CHECK | status |  |
| public.nexora_delivery_complaints | nexora_delivery_complaints_complainant_role_check | CHECK | complainant_role |  |
| public.nexora_delivery_complaints | nexora_delivery_complaints_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_complaints | nexora_delivery_complaints_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_complaints | nexora_delivery_complaints_reviewed_by_fkey | FOREIGN KEY | reviewed_by | users |
| public.nexora_delivery_complaints | nexora_delivery_complaints_status_check | CHECK | status |  |
| public.nexora_delivery_complaints | nexora_delivery_complaints_submitted_by_fkey | FOREIGN KEY | submitted_by | users |
| public.nexora_delivery_complaints | nexora_delivery_complaints_type_check | CHECK | complaint_type |  |
| public.nexora_delivery_conversations | nexora_delivery_conversations_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_delivery_conversations | nexora_delivery_conversations_customer_id_key | UNIQUE | customer_id |  |
| public.nexora_delivery_conversations | nexora_delivery_conversations_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_courier_locations | nexora_delivery_courier_locations_courier_id_fkey | FOREIGN KEY | courier_id | nexora_delivery_couriers |
| public.nexora_delivery_courier_locations | nexora_delivery_courier_locations_latitude_check | CHECK | latitude |  |
| public.nexora_delivery_courier_locations | nexora_delivery_courier_locations_longitude_check | CHECK | longitude |  |
| public.nexora_delivery_courier_locations | nexora_delivery_courier_locations_pkey | PRIMARY KEY | courier_id |  |
| public.nexora_delivery_courier_locations | nexora_delivery_courier_locations_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_delivery_courier_payouts | nexora_delivery_courier_payouts_amount_check | CHECK | amount |  |
| public.nexora_delivery_courier_payouts | nexora_delivery_courier_payouts_courier_id_fkey | FOREIGN KEY | courier_id | nexora_delivery_couriers |
| public.nexora_delivery_courier_payouts | nexora_delivery_courier_payouts_payment_method_check | CHECK | payment_method |  |
| public.nexora_delivery_courier_payouts | nexora_delivery_courier_payouts_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_courier_payouts | nexora_delivery_courier_payouts_transfer_reference_check | CHECK | transfer_reference |  |
| public.nexora_delivery_couriers | nexora_delivery_couriers_application_id_fkey | FOREIGN KEY | application_id | nexora_delivery_applications |
| public.nexora_delivery_couriers | nexora_delivery_couriers_application_id_key | UNIQUE | application_id |  |
| public.nexora_delivery_couriers | nexora_delivery_couriers_approved_by_fkey | FOREIGN KEY | approved_by | users |
| public.nexora_delivery_couriers | nexora_delivery_couriers_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_couriers | nexora_delivery_couriers_status_check | CHECK | status |  |
| public.nexora_delivery_couriers | nexora_delivery_couriers_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_delivery_couriers | nexora_delivery_couriers_user_id_key | UNIQUE | user_id |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_address_check | CHECK | address |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_full_name_check | CHECK | full_name |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_membership_code_key | UNIQUE | membership_code |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_municipality_check | CHECK | municipality |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_phone_check | CHECK | phone |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_reviewed_by_fkey | FOREIGN KEY | reviewed_by | users |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_status_check | CHECK | status |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_user_id_key | UNIQUE | user_id |  |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_wilaya_check | CHECK | wilaya |  |
| public.nexora_delivery_events | nexora_delivery_events_courier_id_fkey | FOREIGN KEY | courier_id | nexora_delivery_couriers |
| public.nexora_delivery_events | nexora_delivery_events_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_events | nexora_delivery_events_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_merchant_id_fkey | FOREIGN KEY | merchant_id | nexora_delivery_merchants |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_order_id_key | UNIQUE | order_id |  |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_pickup_mode_check | CHECK | pickup_mode |  |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_tracking_code_key | UNIQUE | tracking_code |  |
| public.nexora_delivery_merchants | nexora_delivery_merchants_business_type_check | CHECK | business_type |  |
| public.nexora_delivery_merchants | nexora_delivery_merchants_minimum_order_nonnegative | CHECK | minimum_order_amount |  |
| public.nexora_delivery_merchants | nexora_delivery_merchants_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_merchants | nexora_delivery_merchants_reviewed_by_fkey | FOREIGN KEY | reviewed_by | users |
| public.nexora_delivery_merchants | nexora_delivery_merchants_status_check | CHECK | status |  |
| public.nexora_delivery_merchants | nexora_delivery_merchants_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_delivery_merchants | nexora_delivery_merchants_user_id_key | UNIQUE | user_id |  |
| public.nexora_delivery_messages | nexora_delivery_messages_conversation_id_fkey | FOREIGN KEY | conversation_id | nexora_delivery_conversations |
| public.nexora_delivery_messages | nexora_delivery_messages_message_check | CHECK | message |  |
| public.nexora_delivery_messages | nexora_delivery_messages_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_messages | nexora_delivery_messages_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_messages | nexora_delivery_messages_sender_id_fkey | FOREIGN KEY | sender_id | users |
| public.nexora_delivery_messages | nexora_delivery_messages_sender_role_check | CHECK | sender_role |  |
| public.nexora_delivery_order_details | nexora_delivery_order_details_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_delivery_order_details | nexora_delivery_order_details_delivery_fee_payer_check | CHECK | delivery_fee_payer |  |
| public.nexora_delivery_order_details | nexora_delivery_order_details_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_order_details | nexora_delivery_order_details_payment_method_check | CHECK | payment_method |  |
| public.nexora_delivery_order_details | nexora_delivery_order_details_pkey | PRIMARY KEY | order_id |  |
| public.nexora_delivery_order_details | nx_delivery_customer_lat_check | CHECK | customer_latitude |  |
| public.nexora_delivery_order_details | nx_delivery_customer_lng_check | CHECK | customer_longitude |  |
| public.nexora_delivery_order_details | nx_delivery_purchase_place_lat_check | CHECK | purchase_place_latitude |  |
| public.nexora_delivery_order_details | nx_delivery_purchase_place_lng_check | CHECK | purchase_place_longitude |  |
| public.nexora_delivery_order_receipts | nexora_delivery_order_receipts_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_order_receipts | nexora_delivery_order_receipts_pkey | PRIMARY KEY | order_id |  |
| public.nexora_delivery_orders | nexora_delivery_orders_cash_collection_status_check | CHECK | cash_collection_status |  |
| public.nexora_delivery_orders | nexora_delivery_orders_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_delivery_orders | nexora_delivery_orders_payment_method_check | CHECK | payment_method |  |
| public.nexora_delivery_orders | nexora_delivery_orders_payment_status_check | CHECK | payment_status |  |
| public.nexora_delivery_orders | nexora_delivery_orders_payment_verified_by_fkey | FOREIGN KEY | payment_verified_by | users |
| public.nexora_delivery_orders | nexora_delivery_orders_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_orders | nexora_delivery_orders_service_type_check | CHECK | service_type |  |
| public.nexora_delivery_orders | nexora_delivery_orders_status_check | CHECK | status |  |
| public.nexora_delivery_owner | nexora_delivery_owner_owner_user_id_fkey | FOREIGN KEY | owner_user_id | users |
| public.nexora_delivery_owner | nexora_delivery_owner_owner_user_id_key | UNIQUE | owner_user_id |  |
| public.nexora_delivery_owner | nexora_delivery_owner_pkey | PRIMARY KEY | singleton_id |  |
| public.nexora_delivery_owner | nexora_delivery_owner_singleton_id_check | CHECK | singleton_id |  |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_courier_id_fkey | FOREIGN KEY | courier_id | nexora_delivery_couriers |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_items_array | CHECK | items |  |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_items_total_check | CHECK | items_total |  |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_order_id_key | UNIQUE | order_id |  |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_receipt_url_https | CHECK | receipt_url |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_created_by_fkey | FOREIGN KEY | created_by | users |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_delivery_fee_check | CHECK | delivery_fee |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_items_check | CHECK | items |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_items_total_check | CHECK | items_total |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_order_id_key | UNIQUE | order_id |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_service_fee_check | CHECK | service_fee |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_status_check | CHECK | status |  |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_total_check | CHECK | total |  |
| public.nexora_delivery_ratings | nexora_delivery_ratings_courier_id_fkey | FOREIGN KEY | courier_id | nexora_delivery_couriers |
| public.nexora_delivery_ratings | nexora_delivery_ratings_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_delivery_ratings | nexora_delivery_ratings_order_id_fkey | FOREIGN KEY | order_id | nexora_delivery_orders |
| public.nexora_delivery_ratings | nexora_delivery_ratings_order_id_key | UNIQUE | order_id |  |
| public.nexora_delivery_ratings | nexora_delivery_ratings_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_ratings | nexora_delivery_ratings_rating_check | CHECK | rating |  |
| public.nexora_delivery_settings | nexora_delivery_settings_pkey | PRIMARY KEY | singleton_id |  |
| public.nexora_delivery_settings | nexora_delivery_settings_singleton_id_check | CHECK | singleton_id |  |
| public.nexora_delivery_settings | nexora_delivery_settings_updated_by_fkey | FOREIGN KEY | updated_by | users |
| public.nexora_delivery_staff | nexora_delivery_staff_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_staff | nexora_delivery_staff_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_delivery_staff | nexora_delivery_staff_user_id_key | UNIQUE | user_id |  |
| public.nexora_delivery_zone_pricing | nexora_delivery_zone_pricing_courier_rate_per_km_check | CHECK | courier_rate_per_km |  |
| public.nexora_delivery_zone_pricing | nexora_delivery_zone_pricing_created_by_fkey | FOREIGN KEY | created_by | users |
| public.nexora_delivery_zone_pricing | nexora_delivery_zone_pricing_pkey | PRIMARY KEY | id |  |
| public.nexora_delivery_zone_pricing | nexora_delivery_zone_pricing_platform_rate_per_km_check | CHECK | platform_rate_per_km |  |
| public.nexora_external_news | nexora_external_news_external_id_key | UNIQUE | external_id |  |
| public.nexora_external_news | nexora_external_news_pkey | PRIMARY KEY | id |  |
| public.nexora_external_news | nexora_external_news_source_id_fkey | FOREIGN KEY | source_id | nexora_news_sources |
| public.nexora_external_news_interactions | nexora_external_news_comment_content | CHECK | kind, content |  |
| public.nexora_external_news_interactions | nexora_external_news_interactions_kind_check | CHECK | kind |  |
| public.nexora_external_news_interactions | nexora_external_news_interactions_news_id_fkey | FOREIGN KEY | news_id | nexora_external_news |
| public.nexora_external_news_interactions | nexora_external_news_interactions_pkey | PRIMARY KEY | id |  |
| public.nexora_external_news_interactions | nexora_external_news_interactions_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_external_video_interactions | nexora_external_video_comment_content_check | CHECK | kind, content |  |
| public.nexora_external_video_interactions | nexora_external_video_interactions_kind_check | CHECK | kind |  |
| public.nexora_external_video_interactions | nexora_external_video_interactions_pkey | PRIMARY KEY | id |  |
| public.nexora_external_video_interactions | nexora_external_video_interactions_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_external_video_interactions | nexora_external_video_interactions_video_id_fkey | FOREIGN KEY | video_id | nexora_external_videos |
| public.nexora_external_videos | nexora_external_videos_embed_url_check | CHECK | embed_url |  |
| public.nexora_external_videos | nexora_external_videos_external_id_key | UNIQUE | external_id |  |
| public.nexora_external_videos | nexora_external_videos_pkey | PRIMARY KEY | id |  |
| public.nexora_external_videos | nexora_external_videos_video_id_check | CHECK | video_id |  |
| public.nexora_external_videos | nexora_external_videos_video_id_key | UNIQUE | video_id |  |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_fcm_token_key | UNIQUE | fcm_token |  |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_pkey | PRIMARY KEY | id |  |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_platform_check | CHECK | platform |  |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_jobs_applicant_private | nexora_jobs_applicant_private_age_check | CHECK | age |  |
| public.nexora_jobs_applicant_private | nexora_jobs_applicant_private_pkey | PRIMARY KEY | user_id |  |
| public.nexora_jobs_applicant_private | nexora_jobs_applicant_private_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_jobs_applications | nexora_jobs_applications_age_check | CHECK | age |  |
| public.nexora_jobs_applications | nexora_jobs_applications_applicant_id_fkey | FOREIGN KEY | applicant_id | users |
| public.nexora_jobs_applications | nexora_jobs_applications_listing_id_applicant_id_key | UNIQUE | listing_id, applicant_id |  |
| public.nexora_jobs_applications | nexora_jobs_applications_listing_id_fkey | FOREIGN KEY | listing_id | nexora_jobs_listings |
| public.nexora_jobs_applications | nexora_jobs_applications_pkey | PRIMARY KEY | id |  |
| public.nexora_jobs_applications | nexora_jobs_applications_status_check | CHECK | status |  |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_applicant_id_fkey | FOREIGN KEY | applicant_id | users |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_application_id_fkey | FOREIGN KEY | application_id | nexora_jobs_applications |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_application_id_key | UNIQUE | application_id |  |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_consent_status_check | CHECK | consent_status |  |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_employer_id_fkey | FOREIGN KEY | employer_id | users |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_listing_id_fkey | FOREIGN KEY | listing_id | nexora_jobs_listings |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_pkey | PRIMARY KEY | id |  |
| public.nexora_jobs_employer_private | nexora_jobs_employer_private_pkey | PRIMARY KEY | user_id |  |
| public.nexora_jobs_employer_private | nexora_jobs_employer_private_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_jobs_listings | nexora_jobs_listings_employer_id_fkey | FOREIGN KEY | employer_id | users |
| public.nexora_jobs_listings | nexora_jobs_listings_pkey | PRIMARY KEY | id |  |
| public.nexora_jobs_listings | nexora_jobs_listings_status_check | CHECK | status |  |
| public.nexora_jobs_listings | nexora_jobs_listings_worker_age_check | CHECK | worker_age |  |
| public.nexora_jobs_listings | nexora_jobs_listings_worker_gender_check | CHECK | worker_gender |  |
| public.nexora_live_blocks | nexora_live_blocks_blocked_user_id_fkey | FOREIGN KEY | blocked_user_id | users |
| public.nexora_live_blocks | nexora_live_blocks_check | CHECK | host_id, blocked_user_id |  |
| public.nexora_live_blocks | nexora_live_blocks_host_id_fkey | FOREIGN KEY | host_id | users |
| public.nexora_live_blocks | nexora_live_blocks_pkey | PRIMARY KEY | id |  |
| public.nexora_live_blocks | nexora_live_blocks_session_id_blocked_user_id_key | UNIQUE | session_id, blocked_user_id |  |
| public.nexora_live_blocks | nexora_live_blocks_session_id_fkey | FOREIGN KEY | session_id | nexora_live_sessions |
| public.nexora_live_comments | nexora_live_comments_body_check | CHECK | body |  |
| public.nexora_live_comments | nexora_live_comments_pkey | PRIMARY KEY | id |  |
| public.nexora_live_comments | nexora_live_comments_session_id_fkey | FOREIGN KEY | session_id | nexora_live_sessions |
| public.nexora_live_comments | nexora_live_comments_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_live_join_requests | nexora_live_join_requests_pkey | PRIMARY KEY | id |  |
| public.nexora_live_join_requests | nexora_live_join_requests_session_id_fkey | FOREIGN KEY | session_id | nexora_live_sessions |
| public.nexora_live_join_requests | nexora_live_join_requests_session_id_user_id_key | UNIQUE | session_id, user_id |  |
| public.nexora_live_join_requests | nexora_live_join_requests_status_check | CHECK | status |  |
| public.nexora_live_join_requests | nexora_live_join_requests_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_live_participants | nexora_live_participants_pkey | PRIMARY KEY | id |  |
| public.nexora_live_participants | nexora_live_participants_role_check | CHECK | role |  |
| public.nexora_live_participants | nexora_live_participants_session_id_fkey | FOREIGN KEY | session_id | nexora_live_sessions |
| public.nexora_live_participants | nexora_live_participants_session_id_user_id_key | UNIQUE | session_id, user_id |  |
| public.nexora_live_participants | nexora_live_participants_state_check | CHECK | state |  |
| public.nexora_live_participants | nexora_live_participants_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_live_sessions | nexora_live_sessions_host_id_fkey | FOREIGN KEY | host_id | users |
| public.nexora_live_sessions | nexora_live_sessions_pkey | PRIMARY KEY | id |  |
| public.nexora_live_sessions | nexora_live_sessions_status_check | CHECK | status |  |
| public.nexora_live_sessions | nexora_live_sessions_title_check | CHECK | title |  |
| public.nexora_marketplace_orders | nexora_marketplace_orders_customer_id_fkey | FOREIGN KEY | customer_id | users |
| public.nexora_marketplace_orders | nexora_marketplace_orders_delivery_order_id_fkey | FOREIGN KEY | delivery_order_id | nexora_delivery_orders |
| public.nexora_marketplace_orders | nexora_marketplace_orders_pkey | PRIMARY KEY | id |  |
| public.nexora_marketplace_orders | nexora_marketplace_orders_product_id_fkey | FOREIGN KEY | product_id | nexora_marketplace_products |
| public.nexora_marketplace_orders | nexora_marketplace_orders_quantity_check | CHECK | quantity |  |
| public.nexora_marketplace_orders | nexora_marketplace_orders_status_check | CHECK | status |  |
| public.nexora_marketplace_orders | nexora_marketplace_orders_store_id_fkey | FOREIGN KEY | store_id | nexora_delivery_merchants |
| public.nexora_marketplace_orders | nexora_marketplace_orders_unit_price_check | CHECK | unit_price |  |
| public.nexora_marketplace_product_comments | nexora_marketplace_product_comments_body_check | CHECK | body |  |
| public.nexora_marketplace_product_comments | nexora_marketplace_product_comments_pkey | PRIMARY KEY | id |  |
| public.nexora_marketplace_product_comments | nexora_marketplace_product_comments_product_id_fkey | FOREIGN KEY | product_id | nexora_marketplace_products |
| public.nexora_marketplace_product_comments | nexora_marketplace_product_comments_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_emoji_check | CHECK | emoji |  |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_pkey | PRIMARY KEY | id |  |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_product_id_fkey | FOREIGN KEY | product_id | nexora_marketplace_products |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_product_id_user_id_key | UNIQUE | product_id, user_id |  |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_marketplace_products | nexora_marketplace_products_category_check | CHECK | category |  |
| public.nexora_marketplace_products | nexora_marketplace_products_compare_price_valid | CHECK | compare_at_price, price |  |
| public.nexora_marketplace_products | nexora_marketplace_products_description_check | CHECK | description |  |
| public.nexora_marketplace_products | nexora_marketplace_products_merchant_id_fkey | FOREIGN KEY | merchant_id | nexora_delivery_merchants |
| public.nexora_marketplace_products | nexora_marketplace_products_pkey | PRIMARY KEY | id |  |
| public.nexora_marketplace_products | nexora_marketplace_products_price_check | CHECK | price |  |
| public.nexora_marketplace_products | nexora_marketplace_products_price_positive | CHECK | price |  |
| public.nexora_marketplace_products | nexora_marketplace_products_stock_quantity_check | CHECK | stock_quantity |  |
| public.nexora_marketplace_products | nexora_marketplace_products_title_check | CHECK | title |  |
| public.nexora_news_sources | nexora_news_sources_feed_url_key | UNIQUE | feed_url |  |
| public.nexora_news_sources | nexora_news_sources_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_content_id_fkey | FOREIGN KEY | content_id | nexora_owner_published_content |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_metric_source_check | CHECK | metric_source |  |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_nonnegative | CHECK | views, reach, impressions, likes, comments, shares, saves, watch_time_seconds, followers_gained, estimated_revenue |  |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_owner_check | CHECK | owner_id |  |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_owner_check | CHECK | owner_id |  |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_project_id_fkey | FOREIGN KEY | project_id | nexora_owner_creative_projects |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_unique | UNIQUE | project_id, version |  |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_version_check | CHECK | version |  |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_owner_check | CHECK | owner_id |  |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_project_type_check | CHECK | project_type |  |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_status_check | CHECK | status |  |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_title_check | CHECK | title |  |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_version_check | CHECK | version |  |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_amount_dzd_check | CHECK | amount_dzd |  |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_entry_status_check | CHECK | entry_status |  |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_owner_check | CHECK | owner_id |  |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_project_id_fkey | FOREIGN KEY | project_id | nexora_owner_creative_projects |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_revenue_type_check | CHECK | revenue_type |  |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_title_check | CHECK | title |  |
| public.nexora_owner_expenses | nexora_owner_expenses_amount_dzd_check | CHECK | amount_dzd |  |
| public.nexora_owner_expenses | nexora_owner_expenses_category_check | CHECK | category |  |
| public.nexora_owner_expenses | nexora_owner_expenses_created_by_fkey | FOREIGN KEY | created_by | users |
| public.nexora_owner_expenses | nexora_owner_expenses_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_published_content | nexora_owner_published_content_owner_check | CHECK | owner_id |  |
| public.nexora_owner_published_content | nexora_owner_published_content_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_published_content | nexora_owner_published_content_platform_check | CHECK | platform |  |
| public.nexora_owner_published_content | nexora_owner_published_content_project_id_fkey | FOREIGN KEY | project_id | nexora_owner_creative_projects |
| public.nexora_owner_published_content | nexora_owner_published_content_social_account_id_fkey | FOREIGN KEY | social_account_id | nexora_owner_social_accounts |
| public.nexora_owner_published_content | nexora_owner_published_content_title_check | CHECK | title |  |
| public.nexora_owner_published_content | nexora_owner_published_content_tracking_status_check | CHECK | tracking_status |  |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_duration_days_check | CHECK | duration_days |  |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_owner_id_fkey | FOREIGN KEY | owner_id | users |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_status_check | CHECK | status |  |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_target_type_check | CHECK | target_type |  |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_valid_dates | CHECK | ends_at, started_at |  |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_account_label_check | CHECK | account_label |  |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_connection_status_check | CHECK | connection_status |  |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_owner_check | CHECK | owner_id |  |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_pkey | PRIMARY KEY | id |  |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_platform_check | CHECK | platform |  |
| public.nexora_page_admins | nexora_page_admins_page_id_fkey | FOREIGN KEY | page_id | nexora_pages |
| public.nexora_page_admins | nexora_page_admins_page_id_user_id_key | UNIQUE | page_id, user_id |  |
| public.nexora_page_admins | nexora_page_admins_pkey | PRIMARY KEY | id |  |
| public.nexora_page_admins | nexora_page_admins_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_page_followers | nexora_page_followers_page_id_fkey | FOREIGN KEY | page_id | nexora_pages |
| public.nexora_page_followers | nexora_page_followers_page_user_unique | UNIQUE | page_id, user_id |  |
| public.nexora_page_followers | nexora_page_followers_pkey | PRIMARY KEY | id |  |
| public.nexora_page_followers | nexora_page_followers_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_pages | nexora_pages_linked_profile_id_fkey | FOREIGN KEY | linked_profile_id | profiles |
| public.nexora_pages | nexora_pages_owner_id_fkey | FOREIGN KEY | owner_id | users |
| public.nexora_pages | nexora_pages_pkey | PRIMARY KEY | id |  |
| public.nexora_pages | nexora_pages_username_unique | UNIQUE | username |  |
| public.nexora_password_recovery_requests | nexora_password_recovery_requests_pkey | PRIMARY KEY | id |  |
| public.nexora_password_recovery_requests | nexora_password_recovery_requests_request_count_check | CHECK | request_count |  |
| public.nexora_password_recovery_requests | nexora_password_recovery_requests_request_key_key | UNIQUE | request_key |  |
| public.nexora_password_recovery_requests | nexora_password_recovery_requests_status_check | CHECK | status |  |
| public.nexora_platform_settings | nexora_platform_settings_id_check | CHECK | id |  |
| public.nexora_platform_settings | nexora_platform_settings_pkey | PRIMARY KEY | id |  |
| public.nexora_platform_settings | nexora_platform_settings_updated_by_fkey | FOREIGN KEY | updated_by | users |
| public.nexora_saved_videos | nexora_saved_videos_pkey | PRIMARY KEY | id |  |
| public.nexora_saved_videos | nexora_saved_videos_post_id_fkey | FOREIGN KEY | post_id | posts |
| public.nexora_saved_videos | nexora_saved_videos_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_saved_videos | nexora_saved_videos_user_post_unique | UNIQUE | user_id, post_id |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_ad_budget_quote_check | CHECK | ad_budget_quote |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_budget_currency_check | CHECK | budget_currency |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_campaign_goal_check | CHECK | campaign_goal |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_client_ad_budget_check | CHECK | client_ad_budget |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_display_name_check | CHECK | display_name |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_duration_days_check | CHECK | duration_days |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_pkey | PRIMARY KEY | id |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_platform_check | CHECK | platform |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_service_fee_quote_check | CHECK | service_fee_quote |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_status_check | CHECK | status |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_target_type_check | CHECK | target_type |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_target_url_check | CHECK | target_url |  |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_applications_pkey | PRIMARY KEY | id |  |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_applications_status_check | CHECK | status |  |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_applications_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_taxi_requests | nexora_taxi_requests_assigned_driver_id_fkey | FOREIGN KEY | assigned_driver_id | users |
| public.nexora_taxi_requests | nexora_taxi_requests_passengers_check | CHECK | passengers |  |
| public.nexora_taxi_requests | nexora_taxi_requests_pkey | PRIMARY KEY | id |  |
| public.nexora_taxi_requests | nexora_taxi_requests_status_check | CHECK | status |  |
| public.nexora_taxi_requests | nexora_taxi_requests_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_user_presence | nexora_user_presence_pkey | PRIMARY KEY | user_id |  |
| public.nexora_user_presence | nexora_user_presence_user_id_fkey | FOREIGN KEY | user_id | users |
| public.nexora_video_sources | nexora_video_sources_channel_id_key | UNIQUE | channel_id |  |
| public.nexora_video_sources | nexora_video_sources_pkey | PRIMARY KEY | id |  |
| public.notifications | notifications_actor_id_fkey | FOREIGN KEY | actor_id | users |
| public.notifications | notifications_pkey | PRIMARY KEY | id |  |
| public.notifications | notifications_target_comment_id_fkey | FOREIGN KEY | target_comment_id | comments |
| public.notifications | notifications_target_external_news_id_fkey | FOREIGN KEY | target_external_news_id | nexora_external_news |
| public.notifications | notifications_target_page_id_fkey | FOREIGN KEY | target_page_id | nexora_pages |
| public.notifications | notifications_target_post_id_fkey | FOREIGN KEY | target_post_id | posts |
| public.notifications | notifications_user_id_fkey | FOREIGN KEY | user_id | users |
| public.post_shares | post_shares_pkey | PRIMARY KEY | id |  |
| public.post_shares | post_shares_post_id_fkey | FOREIGN KEY | post_id | posts |
| public.post_shares | post_shares_shared_by_fkey | FOREIGN KEY | shared_by | users |
| public.post_shares | post_shares_unique | UNIQUE | post_id, shared_by |  |
| public.posts | posts_download_permission_check | CHECK | download_permission |  |
| public.posts | posts_interaction_permission_check | CHECK | interaction_permission |  |
| public.posts | posts_media_type_check | CHECK | media_type |  |
| public.posts | posts_music_track_id_fkey | FOREIGN KEY | music_track_id | music_library |
| public.posts | posts_page_id_fkey | FOREIGN KEY | page_id | nexora_pages |
| public.posts | posts_pkey | PRIMARY KEY | id |  |
| public.posts | posts_share_permission_check | CHECK | share_permission |  |
| public.posts | posts_tag_permission_check | CHECK | tag_permission |  |
| public.posts | posts_user_id_fkey | FOREIGN KEY | user_id | users |
| public.posts | posts_visibility_check | CHECK | visibility |  |
| public.profiles | profiles_account_mode_check | CHECK | account_mode |  |
| public.profiles | profiles_account_visibility_check | CHECK | account_visibility |  |
| public.profiles | profiles_chat_avatar_shape_check | CHECK | chat_avatar_shape |  |
| public.profiles | profiles_id_fkey | FOREIGN KEY | id | users |
| public.profiles | profiles_message_privacy_check | CHECK | message_privacy |  |
| public.profiles | profiles_pkey | PRIMARY KEY | id |  |
| public.profiles | profiles_profile_visibility_shape_check | CHECK | profile_visibility |  |
| public.profiles | profiles_username_key | UNIQUE | username |  |
| public.reports | reports_pkey | PRIMARY KEY | id |  |
| public.reports | reports_reported_user_id_fkey | FOREIGN KEY | reported_user_id | users |
| public.reports | reports_reporter_id_fkey | FOREIGN KEY | reporter_id | users |
| public.reports | reports_status_check | CHECK | status |  |
| public.reports | reports_target_check | CHECK | reported_user_id, post_id |  |
| public.social_group_members | social_group_members_group_id_fkey | FOREIGN KEY | group_id | social_groups |
| public.social_group_members | social_group_members_pkey | PRIMARY KEY | id |  |
| public.social_group_members | social_group_members_role_check | CHECK | role |  |
| public.social_group_members | social_group_members_status_check | CHECK | status |  |
| public.social_group_members | social_group_members_unique | UNIQUE | group_id, user_id |  |
| public.social_group_members | social_group_members_user_id_fkey | FOREIGN KEY | user_id | users |
| public.social_group_publications | social_group_publications_group_id_fkey | FOREIGN KEY | group_id | social_groups |
| public.social_group_publications | social_group_publications_pkey | PRIMARY KEY | id |  |
| public.social_group_publications | social_group_publications_post_id_fkey | FOREIGN KEY | post_id | posts |
| public.social_group_publications | social_group_publications_published_by_fkey | FOREIGN KEY | published_by | users |
| public.social_group_publications | social_group_publications_reviewed_by_fkey | FOREIGN KEY | reviewed_by | users |
| public.social_group_publications | social_group_publications_status_check | CHECK | status |  |
| public.social_group_publications | social_group_publications_unique | UNIQUE | group_id, post_id, published_by |  |
| public.social_groups | social_groups_created_by_fkey | FOREIGN KEY | created_by | users |
| public.social_groups | social_groups_membership_type_check | CHECK | membership_type |  |
| public.social_groups | social_groups_pkey | PRIMARY KEY | id |  |
| public.stories | stories_media_type_check | CHECK | media_type |  |
| public.stories | stories_pkey | PRIMARY KEY | id |  |
| public.stories | stories_user_id_fkey | FOREIGN KEY | user_id | users |
| public.stories | stories_visibility_check | CHECK | visibility |  |
| public.story_reactions | story_reactions_emoji_check | CHECK | emoji |  |
| public.story_reactions | story_reactions_pkey | PRIMARY KEY | id |  |
| public.story_reactions | story_reactions_story_id_fkey | FOREIGN KEY | story_id | stories |
| public.story_reactions | story_reactions_story_id_user_emoji_key | UNIQUE | story_id, user_id, emoji |  |
| public.story_reactions | story_reactions_user_id_fkey | FOREIGN KEY | user_id | users |
| public.story_views | story_views_pkey | PRIMARY KEY | id |  |
| public.story_views | story_views_story_id_fkey | FOREIGN KEY | story_id | stories |
| public.story_views | story_views_story_id_user_id_key | UNIQUE | story_id, user_id |  |
| public.story_views | story_views_user_id_fkey | FOREIGN KEY | user_id | users |
| public.user_blocks | no_self_block | CHECK | blocker_id, blocked_id |  |
| public.user_blocks | unique_user_block | UNIQUE | blocker_id, blocked_id |  |
| public.user_blocks | user_blocks_blocked_id_fkey | FOREIGN KEY | blocked_id | users |
| public.user_blocks | user_blocks_blocker_id_fkey | FOREIGN KEY | blocker_id | users |
| public.user_blocks | user_blocks_pkey | PRIMARY KEY | id |  |

## Index inventory (names only)

| Table | Index |
|---|---|
| private.nexora_phone_signup_attempts | nexora_phone_signup_attempts_ip_time_idx |
| private.nexora_phone_signup_attempts | nexora_phone_signup_attempts_phone_time_idx |
| private.nexora_phone_signup_attempts | nexora_phone_signup_attempts_pkey |
| private.nexora_signup_verifications | nexora_signup_verifications_pkey |
| private.nexora_verified_rpc_function_backup | nexora_verified_rpc_function_backup_pkey |
| public.commandes | commandes_pkey |
| public.comments | comments_pkey |
| public.comments | comments_post_id_created_at_idx |
| public.comments | idx_comments_page_id |
| public.comments | idx_comments_parent_id |
| public.comments | idx_comments_user_id |
| public.conversation_members | conversation_members_pkey |
| public.conversation_members | idx_conversation_members_user |
| public.conversations | conversations_pkey |
| public.conversations | idx_conversations_created_by_fk |
| public.follows | follows_follower_following_uidx |
| public.follows | follows_pkey |
| public.follows | follows_unique_pair |
| public.follows | idx_follows_following_id |
| public.friend_requests | friend_requests_pkey |
| public.friend_requests | friend_requests_sender_id_receiver_id_key |
| public.friend_requests | idx_friend_requests_receiver_id |
| public.group_conversations | group_conversations_pkey |
| public.group_conversations | idx_group_conversations_created_by_fk |
| public.group_members | group_members_group_id_user_id_key |
| public.group_members | group_members_pkey |
| public.group_members | idx_group_members_user_id |
| public.group_messages | group_messages_pkey |
| public.group_messages | idx_group_messages_group_id |
| public.group_messages | idx_group_messages_sender_id |
| public.likes | idx_likes_user_id |
| public.likes | likes_pkey |
| public.likes | likes_post_id_user_id_key |
| public.message_attachments | idx_message_attachments_conversation_id |
| public.message_attachments | idx_message_attachments_message_id |
| public.message_attachments | idx_message_attachments_uploaded_by |
| public.message_attachments | message_attachments_file_path_key |
| public.message_attachments | message_attachments_pkey |
| public.messages | idx_messages_conversation_created |
| public.messages | messages_inbox |
| public.messages | messages_outbox |
| public.messages | messages_pkey |
| public.music_admin_permissions | music_admin_permissions_pkey |
| public.music_library | idx_music_library_created_by_fk |
| public.music_library | music_library_pkey |
| public.nexora_ad_campaigns | nexora_ad_campaigns_ends_at_idx |
| public.nexora_ad_campaigns | nexora_ad_campaigns_pkey |
| public.nexora_ad_campaigns | nexora_ad_campaigns_status_created_idx |
| public.nexora_ad_campaigns | nexora_ad_campaigns_user_created_idx |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_created_idx |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_pkey |
| public.nexora_ad_event_dedup | nexora_ad_event_dedup_user_id_idx |
| public.nexora_ad_pricing | nexora_ad_pricing_pkey |
| public.nexora_ad_settings | nexora_ad_settings_pkey |
| public.nexora_ai_chat_usage | nexora_ai_chat_usage_pkey |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_pkey |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_suite_enabled_idx |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_suite_id_case_key_key |
| public.nexora_ai_eval_results | nexora_ai_eval_results_pkey |
| public.nexora_ai_eval_results | nexora_ai_eval_results_run_id_case_key_key |
| public.nexora_ai_eval_results | nexora_ai_eval_results_run_passed_idx |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_model_created_idx |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_pkey |
| public.nexora_ai_eval_suites | nexora_ai_eval_suites_pkey |
| public.nexora_ai_eval_suites | nexora_ai_eval_suites_suite_key_key |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_pkey |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_status_created_idx |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_user_created_idx |
| public.nexora_ai_generation_jobs | nexora_ai_generation_jobs_user_id_client_request_id_key |
| public.nexora_ai_image_usage | nexora_ai_image_usage_pkey |
| public.nexora_ai_model_registry | nexora_ai_model_registry_model_key_model_version_key |
| public.nexora_ai_model_registry | nexora_ai_model_registry_pkey |
| public.nexora_ai_model_registry | nexora_ai_model_registry_state_idx |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_created_idx |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_pkey |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_request_idx |
| public.nexora_app_installations | nexora_app_installations_pkey |
| public.nexora_aqdili_owner_cards | idx_nexora_aqdili_owner_cards_customer_id_fk |
| public.nexora_aqdili_owner_cards | nexora_aqdili_owner_cards_pkey |
| public.nexora_delivery_applications | idx_nexora_delivery_applications_reviewed_by_fk |
| public.nexora_delivery_applications | idx_nexora_delivery_applications_user_id_fk |
| public.nexora_delivery_applications | nexora_delivery_applications_pkey |
| public.nexora_delivery_assignments | idx_nexora_delivery_assignments_assigned_by_fk |
| public.nexora_delivery_assignments | idx_nexora_delivery_assignments_courier_id_fk |
| public.nexora_delivery_assignments | nexora_delivery_assignments_order_id_key |
| public.nexora_delivery_assignments | nexora_delivery_assignments_pkey |
| public.nexora_delivery_complaints | idx_nexora_delivery_complaints_order_id_fk |
| public.nexora_delivery_complaints | idx_nexora_delivery_complaints_reviewed_by_fk |
| public.nexora_delivery_complaints | idx_nexora_delivery_complaints_submitted_by_fk |
| public.nexora_delivery_complaints | nexora_delivery_complaints_pkey |
| public.nexora_delivery_conversations | nexora_delivery_conversations_customer_id_key |
| public.nexora_delivery_conversations | nexora_delivery_conversations_pkey |
| public.nexora_delivery_courier_locations | idx_nexora_delivery_courier_locations_user_id_fk |
| public.nexora_delivery_courier_locations | nexora_delivery_courier_locations_pkey |
| public.nexora_delivery_courier_payouts | idx_nexora_delivery_courier_payouts_courier_id_fk |
| public.nexora_delivery_courier_payouts | nexora_delivery_courier_payouts_pkey |
| public.nexora_delivery_couriers | idx_nexora_delivery_couriers_approved_by_fk |
| public.nexora_delivery_couriers | nexora_delivery_couriers_application_id_key |
| public.nexora_delivery_couriers | nexora_delivery_couriers_pkey |
| public.nexora_delivery_couriers | nexora_delivery_couriers_user_id_key |
| public.nexora_delivery_customer_memberships | idx_nexora_delivery_customer_memberships_reviewed_by_fk |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_membership_code_key |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_pkey |
| public.nexora_delivery_customer_memberships | nexora_delivery_customer_memberships_user_id_key |
| public.nexora_delivery_events | idx_nexora_delivery_events_courier_id_fk |
| public.nexora_delivery_events | idx_nexora_delivery_events_order_id_fk |
| public.nexora_delivery_events | nexora_delivery_events_pkey |
| public.nexora_delivery_merchant_parcels | idx_nexora_delivery_merchant_parcels_merchant_id |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_order_id_key |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_pkey |
| public.nexora_delivery_merchant_parcels | nexora_delivery_merchant_parcels_tracking_code_key |
| public.nexora_delivery_merchants | idx_nexora_delivery_merchants_reviewed_by |
| public.nexora_delivery_merchants | nexora_delivery_merchants_pkey |
| public.nexora_delivery_merchants | nexora_delivery_merchants_user_id_key |
| public.nexora_delivery_messages | idx_nexora_delivery_messages_order_id_fk |
| public.nexora_delivery_messages | idx_nexora_delivery_messages_sender_id_fk |
| public.nexora_delivery_messages | nexora_delivery_messages_conversation_created_idx |
| public.nexora_delivery_messages | nexora_delivery_messages_pkey |
| public.nexora_delivery_order_details | idx_nexora_delivery_order_details_customer_id_fk |
| public.nexora_delivery_order_details | nexora_delivery_order_details_pkey |
| public.nexora_delivery_order_receipts | nexora_delivery_order_receipts_pkey |
| public.nexora_delivery_orders | idx_nexora_delivery_orders_customer_id_fk |
| public.nexora_delivery_orders | idx_nexora_delivery_orders_payment_verified_by_fk |
| public.nexora_delivery_orders | nexora_delivery_orders_pkey |
| public.nexora_delivery_orders | nexora_delivery_orders_tracking_code_uidx |
| public.nexora_delivery_owner | nexora_delivery_owner_owner_user_id_key |
| public.nexora_delivery_owner | nexora_delivery_owner_pkey |
| public.nexora_delivery_purchase_entries | idx_nexora_delivery_purchase_entries_courier_id_fk |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_order_id_key |
| public.nexora_delivery_purchase_entries | nexora_delivery_purchase_entries_pkey |
| public.nexora_delivery_purchase_invoices | idx_nexora_delivery_purchase_invoices_created_by_fk |
| public.nexora_delivery_purchase_invoices | idx_nexora_delivery_purchase_invoices_customer_id_fk |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_order_id_key |
| public.nexora_delivery_purchase_invoices | nexora_delivery_purchase_invoices_pkey |
| public.nexora_delivery_ratings | idx_nexora_delivery_ratings_courier_id_fk |
| public.nexora_delivery_ratings | idx_nexora_delivery_ratings_customer_id_fk |
| public.nexora_delivery_ratings | nexora_delivery_ratings_order_id_key |
| public.nexora_delivery_ratings | nexora_delivery_ratings_pkey |
| public.nexora_delivery_settings | idx_nexora_delivery_settings_updated_by_fk |
| public.nexora_delivery_settings | nexora_delivery_settings_pkey |
| public.nexora_delivery_staff | nexora_delivery_staff_pkey |
| public.nexora_delivery_staff | nexora_delivery_staff_user_id_key |
| public.nexora_delivery_zone_pricing | idx_nexora_delivery_zone_pricing_created_by_fk |
| public.nexora_delivery_zone_pricing | nexora_delivery_zone_pricing_pkey |
| public.nexora_delivery_zone_pricing | nexora_delivery_zone_pricing_unique |
| public.nexora_external_news | idx_nexora_external_news_source_id_fk |
| public.nexora_external_news | nexora_external_news_external_id_key |
| public.nexora_external_news | nexora_external_news_feed_idx |
| public.nexora_external_news | nexora_external_news_feed_order_idx |
| public.nexora_external_news | nexora_external_news_pkey |
| public.nexora_external_news_interactions | idx_nexora_external_news_interactions_user_id_fk |
| public.nexora_external_news_interactions | nexora_external_news_interactions_feed_idx |
| public.nexora_external_news_interactions | nexora_external_news_interactions_pkey |
| public.nexora_external_news_interactions | nexora_external_news_one_like_per_user |
| public.nexora_external_news_interactions | nexora_external_news_one_share_per_user |
| public.nexora_external_video_interactions | idx_nexora_external_video_interactions_user_id_fk |
| public.nexora_external_video_interactions | nexora_external_video_interactions_pkey |
| public.nexora_external_video_interactions | nexora_external_video_interactions_video_kind_created_idx |
| public.nexora_external_video_interactions | nexora_external_video_one_like_per_user |
| public.nexora_external_videos | nexora_external_videos_external_id_key |
| public.nexora_external_videos | nexora_external_videos_feed_idx |
| public.nexora_external_videos | nexora_external_videos_pkey |
| public.nexora_external_videos | nexora_external_videos_video_id_key |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_fcm_token_key |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_pkey |
| public.nexora_fcm_device_tokens | nexora_fcm_device_tokens_user_id_idx |
| public.nexora_jobs_applicant_private | nexora_jobs_applicant_private_pkey |
| public.nexora_jobs_applications | nexora_jobs_applications_applicant_idx |
| public.nexora_jobs_applications | nexora_jobs_applications_listing_id_applicant_id_key |
| public.nexora_jobs_applications | nexora_jobs_applications_listing_idx |
| public.nexora_jobs_applications | nexora_jobs_applications_pkey |
| public.nexora_jobs_contact_requests | idx_nexora_jobs_contact_requests_applicant_id_fk |
| public.nexora_jobs_contact_requests | idx_nexora_jobs_contact_requests_employer_id_fk |
| public.nexora_jobs_contact_requests | idx_nexora_jobs_contact_requests_listing_id_fk |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_application_id_key |
| public.nexora_jobs_contact_requests | nexora_jobs_contact_requests_pkey |
| public.nexora_jobs_employer_private | nexora_jobs_employer_private_pkey |
| public.nexora_jobs_listings | nexora_jobs_listings_employer_idx |
| public.nexora_jobs_listings | nexora_jobs_listings_pkey |
| public.nexora_jobs_listings | nexora_jobs_listings_status_created_idx |
| public.nexora_live_blocks | idx_nexora_live_blocks_blocked_user_id_fk |
| public.nexora_live_blocks | idx_nexora_live_blocks_host_id_fk |
| public.nexora_live_blocks | nexora_live_blocks_pkey |
| public.nexora_live_blocks | nexora_live_blocks_session_id_blocked_user_id_key |
| public.nexora_live_comments | idx_nexora_live_comments_user_id_fk |
| public.nexora_live_comments | nexora_live_comments_pkey |
| public.nexora_live_comments | nexora_live_comments_session_created_idx |
| public.nexora_live_join_requests | idx_nexora_live_join_requests_user_id_fk |
| public.nexora_live_join_requests | nexora_live_join_requests_pkey |
| public.nexora_live_join_requests | nexora_live_join_requests_session_id_user_id_key |
| public.nexora_live_participants | idx_nexora_live_participants_user_id_fk |
| public.nexora_live_participants | nexora_live_participants_pkey |
| public.nexora_live_participants | nexora_live_participants_session_id_user_id_key |
| public.nexora_live_participants | nexora_live_participants_session_state_idx |
| public.nexora_live_sessions | idx_nexora_live_sessions_host_id_fk |
| public.nexora_live_sessions | nexora_live_sessions_pkey |
| public.nexora_live_sessions | nexora_live_sessions_status_created_idx |
| public.nexora_marketplace_orders | idx_nexora_marketplace_orders_product_id |
| public.nexora_marketplace_orders | nexora_marketplace_orders_customer_idx |
| public.nexora_marketplace_orders | nexora_marketplace_orders_delivery_idx |
| public.nexora_marketplace_orders | nexora_marketplace_orders_pkey |
| public.nexora_marketplace_orders | nexora_marketplace_orders_store_idx |
| public.nexora_marketplace_orders | nexora_marketplace_orders_store_status_created_idx |
| public.nexora_marketplace_product_comments | idx_nexora_marketplace_product_comments_user_id_fk |
| public.nexora_marketplace_product_comments | nexora_marketplace_comments_product_idx |
| public.nexora_marketplace_product_comments | nexora_marketplace_product_comments_pkey |
| public.nexora_marketplace_product_reactions | idx_nexora_marketplace_product_reactions_user_id_fk |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_pkey |
| public.nexora_marketplace_product_reactions | nexora_marketplace_product_reactions_product_id_user_id_key |
| public.nexora_marketplace_products | nexora_marketplace_products_merchant_stock_idx |
| public.nexora_marketplace_products | nexora_marketplace_products_pkey |
| public.nexora_marketplace_products | nexora_marketplace_products_public_sort_idx |
| public.nexora_marketplace_products | nexora_marketplace_products_store_idx |
| public.nexora_news_sources | nexora_news_sources_active_idx |
| public.nexora_news_sources | nexora_news_sources_feed_url_key |
| public.nexora_news_sources | nexora_news_sources_pkey |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_content_id_fk_idx |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_content_idx |
| public.nexora_owner_content_metrics | nexora_owner_content_metrics_pkey |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_lookup_idx |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_pkey |
| public.nexora_owner_creative_project_versions | nexora_owner_creative_project_versions_unique |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_pkey |
| public.nexora_owner_creative_projects | nexora_owner_creative_projects_updated_idx |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_owner_date_idx |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_pkey |
| public.nexora_owner_creator_revenue | nexora_owner_creator_revenue_project_id_fk_idx |
| public.nexora_owner_expenses | idx_nexora_owner_expenses_created_by_fk |
| public.nexora_owner_expenses | nexora_owner_expenses_pkey |
| public.nexora_owner_published_content | nexora_owner_published_content_owner_idx |
| public.nexora_owner_published_content | nexora_owner_published_content_pkey |
| public.nexora_owner_published_content | nexora_owner_published_content_project_id_fk_idx |
| public.nexora_owner_published_content | nexora_owner_published_content_social_account_id_fk_idx |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_owner_created_idx |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_pkey |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_pkey |
| public.nexora_owner_social_accounts | nexora_owner_social_accounts_unique |
| public.nexora_page_admins | idx_nexora_page_admins_user_id_fk |
| public.nexora_page_admins | nexora_page_admins_page_id_user_id_key |
| public.nexora_page_admins | nexora_page_admins_pkey |
| public.nexora_page_followers | idx_nexora_page_followers_user_id_fk |
| public.nexora_page_followers | nexora_page_followers_page_user_unique |
| public.nexora_page_followers | nexora_page_followers_pkey |
| public.nexora_pages | idx_nexora_pages_owner_id_fk |
| public.nexora_pages | nexora_pages_one_linked_page_per_profile |
| public.nexora_pages | nexora_pages_pkey |
| public.nexora_pages | nexora_pages_username_unique |
| public.nexora_password_recovery_requests | nexora_password_recovery_requests_pkey |
| public.nexora_password_recovery_requests | nexora_password_recovery_requests_request_key_key |
| public.nexora_platform_settings | idx_nexora_platform_settings_updated_by_fk |
| public.nexora_platform_settings | nexora_platform_settings_pkey |
| public.nexora_saved_videos | idx_nexora_saved_videos_post_id_fk |
| public.nexora_saved_videos | nexora_saved_videos_pkey |
| public.nexora_saved_videos | nexora_saved_videos_user_created_idx |
| public.nexora_saved_videos | nexora_saved_videos_user_post_unique |
| public.nexora_social_promotion_requests | nexora_social_promotion_requests_pkey |
| public.nexora_social_promotion_requests | nx_social_promo_status_created_idx |
| public.nexora_social_promotion_requests | nx_social_promo_user_created_idx |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_applications_pkey |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_applications_user_created_idx |
| public.nexora_taxi_requests | nexora_taxi_requests_assigned_driver_idx |
| public.nexora_taxi_requests | nexora_taxi_requests_pkey |
| public.nexora_taxi_requests | nexora_taxi_requests_user_created_idx |
| public.nexora_user_presence | nexora_user_presence_pkey |
| public.nexora_video_sources | nexora_video_sources_channel_id_key |
| public.nexora_video_sources | nexora_video_sources_pkey |
| public.notifications | idx_notifications_actor_id |
| public.notifications | idx_notifications_target_comment_id |
| public.notifications | idx_notifications_target_external_news_id_fk |
| public.notifications | idx_notifications_target_post_id |
| public.notifications | idx_notifications_user_id_fk |
| public.notifications | notifications_pkey |
| public.notifications | notifications_target_page_id_idx |
| public.post_shares | idx_post_shares_post |
| public.post_shares | idx_post_shares_shared_by |
| public.post_shares | post_shares_pkey |
| public.post_shares | post_shares_unique |
| public.posts | idx_posts_music_track_id |
| public.posts | posts_page_id_created_at_idx |
| public.posts | posts_pkey |
| public.posts | posts_user_created |
| public.profiles | profiles_pkey |
| public.profiles | profiles_username_key |
| public.reports | idx_reports_reported_user_id_fk |
| public.reports | reports_pkey |
| public.reports | reports_reporter_idx |
| public.social_group_members | idx_social_group_members_group |
| public.social_group_members | idx_social_group_members_user |
| public.social_group_members | social_group_members_pkey |
| public.social_group_members | social_group_members_unique |
| public.social_group_publications | idx_social_group_publications_group_status |
| public.social_group_publications | idx_social_group_publications_post |
| public.social_group_publications | idx_social_group_publications_published_by_fk |
| public.social_group_publications | idx_social_group_publications_reviewed_by_fk |
| public.social_group_publications | social_group_publications_pkey |
| public.social_group_publications | social_group_publications_unique |
| public.social_groups | idx_social_groups_created_by |
| public.social_groups | social_groups_pkey |
| public.stories | stories_expires_at_idx |
| public.stories | stories_pkey |
| public.stories | stories_user_created_idx |
| public.story_reactions | idx_story_reactions_user_id_fk |
| public.story_reactions | story_reactions_pkey |
| public.story_reactions | story_reactions_story_id_idx |
| public.story_reactions | story_reactions_story_id_user_emoji_key |
| public.story_views | idx_story_views_user_id_fk |
| public.story_views | story_views_pkey |
| public.story_views | story_views_story_id_idx |
| public.story_views | story_views_story_id_user_id_key |
| public.user_blocks | idx_user_blocks_blocked_id_fk |
| public.user_blocks | unique_user_block |
| public.user_blocks | user_blocks_blocker_idx |
| public.user_blocks | user_blocks_pkey |

## RLS policy inventory (names and scope only)

Policy expressions are intentionally omitted from this public repository snapshot because expressions may contain internal identifiers. This inventory is not a policy correctness audit.

| Table | Policy | Command | Roles |
|---|---|---|---|
| public.commandes | nx_gate_c80deb6f6b08 | ALL | authenticated |
| public.comments | Authenticated view comments | SELECT | authenticated |
| public.comments | Create own comments | INSERT | authenticated |
| public.comments | Delete own comments | DELETE | authenticated |
| public.conversation_members | nexora_members_read_members | SELECT | authenticated |
| public.conversation_members | nx_gate_64aa4ea602cd | ALL | authenticated |
| public.conversations | nexora_members_read_conversations | SELECT | authenticated |
| public.conversations | nx_gate_0dec489c787f | ALL | authenticated |
| public.follows | follows_delete_own | DELETE | authenticated |
| public.follows | follows_insert_own | INSERT | authenticated |
| public.follows | follows_read_visible | SELECT | authenticated |
| public.follows | nx_gate_4d481ce26522 | ALL | authenticated |
| public.friend_requests | Receiver accepts or rejects pending requests | UPDATE | authenticated |
| public.friend_requests | Send friend requests | INSERT | authenticated |
| public.friend_requests | View own friend requests | SELECT | authenticated |
| public.friend_requests | nx_gate_42d9a8500758 | ALL | authenticated |
| public.group_conversations | Group admins update conversations | UPDATE | authenticated |
| public.group_conversations | Group members view conversations | SELECT | authenticated |
| public.group_conversations | nx_gate_558cf084fcee | ALL | authenticated |
| public.group_members | Group admins remove members | DELETE | authenticated |
| public.group_members | Group members view members | SELECT | authenticated |
| public.group_members | nx_gate_f85c659a1fe6 | ALL | authenticated |
| public.group_messages | Members read group messages | SELECT | authenticated |
| public.group_messages | Members send group messages | INSERT | authenticated |
| public.group_messages | nx_gate_4a76808af3fe | ALL | authenticated |
| public.likes | Authenticated view likes on visible posts | SELECT | authenticated |
| public.likes | Create own likes | INSERT | authenticated |
| public.likes | Delete own likes | DELETE | authenticated |
| public.message_attachments | nexora_attachments_delete | DELETE | authenticated |
| public.message_attachments | nexora_attachments_insert | INSERT | authenticated |
| public.message_attachments | nexora_attachments_read | SELECT | authenticated |
| public.message_attachments | nx_gate_5dccb7c5c874 | ALL | authenticated |
| public.messages | nexora_messages_read_members | SELECT | authenticated |
| public.messages | nexora_messages_send_members | INSERT | authenticated |
| public.messages | nexora_messages_sender_unsend | DELETE | authenticated |
| public.messages | nexora_messages_update_read | UPDATE | authenticated |
| public.messages | nx_gate_364c52a649f8 | ALL | authenticated |
| public.music_admin_permissions | Owner manages music permissions | ALL | authenticated |
| public.music_admin_permissions | nx_gate_e71d554cf18c | ALL | authenticated |
| public.music_library | Anyone can read active music | SELECT | public |
| public.music_library | Music admins can delete music | DELETE | authenticated |
| public.music_library | Music admins can insert music | INSERT | authenticated |
| public.music_library | Music admins can update music | UPDATE | authenticated |
| public.music_library | nx_gate_036180912d60 | UPDATE | authenticated |
| public.music_library | nx_gate_a1c5d0c5e216 | DELETE | authenticated |
| public.music_library | nx_gate_fd6fe58fe4a1 | INSERT | authenticated |
| public.nexora_ad_campaigns | nexora_ads_insert_own_pending | INSERT | authenticated |
| public.nexora_ad_campaigns | nexora_ads_owner_delete | DELETE | authenticated |
| public.nexora_ad_campaigns | nexora_ads_owner_update | UPDATE | authenticated |
| public.nexora_ad_campaigns | nexora_ads_select_own_or_owner | SELECT | authenticated |
| public.nexora_ad_campaigns | nx_gate_e6f3e5bf47ae | ALL | authenticated |
| public.nexora_ad_pricing | nexora_ad_pricing_owner_delete | DELETE | authenticated |
| public.nexora_ad_pricing | nexora_ad_pricing_owner_insert | INSERT | authenticated |
| public.nexora_ad_pricing | nexora_ad_pricing_owner_update | UPDATE | authenticated |
| public.nexora_ad_pricing | nexora_ad_pricing_signed_in_read | SELECT | authenticated |
| public.nexora_ad_pricing | nx_gate_cb1ebcf83318 | ALL | authenticated |
| public.nexora_ad_settings | nexora_ad_settings_owner_insert | INSERT | authenticated |
| public.nexora_ad_settings | nexora_ad_settings_owner_update | UPDATE | authenticated |
| public.nexora_ad_settings | nexora_ad_settings_signed_in_read | SELECT | authenticated |
| public.nexora_ad_settings | nx_gate_3f9aa6f3d0ae | ALL | authenticated |
| public.nexora_ai_chat_usage | nexora_ai_usage_insert_own | INSERT | authenticated |
| public.nexora_ai_chat_usage | nexora_ai_usage_read_own | SELECT | authenticated |
| public.nexora_ai_chat_usage | nexora_ai_usage_update_own | UPDATE | authenticated |
| public.nexora_ai_eval_cases | nexora_ai_eval_cases_owner_read | SELECT | authenticated |
| public.nexora_ai_eval_results | nexora_ai_eval_results_owner_read | SELECT | authenticated |
| public.nexora_ai_eval_runs | nexora_ai_eval_runs_owner_read | SELECT | authenticated |
| public.nexora_ai_eval_suites | nexora_ai_eval_suites_owner_read | SELECT | authenticated |
| public.nexora_ai_generation_jobs | Users can read own NEXORA AI jobs | SELECT | authenticated |
| public.nexora_ai_runtime_events | nexora_ai_runtime_events_owner_read | SELECT | authenticated |
| public.nexora_aqdili_owner_cards | Only delivery owner can view Aqdili owner cards | SELECT | authenticated |
| public.nexora_aqdili_owner_cards | nx_gate_0852bef39267 | ALL | authenticated |
| public.nexora_delivery_applications | Applicants and owner view courier applications | SELECT | authenticated |
| public.nexora_delivery_applications | Delivery owner deletes courier applications | DELETE | authenticated |
| public.nexora_delivery_applications | Delivery owner updates courier applications | UPDATE | authenticated |
| public.nexora_delivery_applications | Permitted users submit courier applications | INSERT | authenticated |
| public.nexora_delivery_applications | nx_gate_ec7d22c85cc6 | ALL | authenticated |
| public.nexora_delivery_assignments | Delivery owner deletes assignments | DELETE | authenticated |
| public.nexora_delivery_assignments | Delivery owner inserts assignments | INSERT | authenticated |
| public.nexora_delivery_assignments | Delivery owner updates assignments | UPDATE | authenticated |
| public.nexora_delivery_assignments | Permitted users view delivery assignments | SELECT | authenticated |
| public.nexora_delivery_assignments | nx_gate_0d76183db13e | ALL | authenticated |
| public.nexora_delivery_complaints | Delivery owner deletes complaints | DELETE | authenticated |
| public.nexora_delivery_complaints | Delivery owner inserts complaints | INSERT | authenticated |
| public.nexora_delivery_complaints | Delivery owner updates complaints | UPDATE | authenticated |
| public.nexora_delivery_complaints | Delivery participants read permitted complaints | SELECT | authenticated |
| public.nexora_delivery_complaints | nx_gate_bdf80a767e05 | ALL | authenticated |
| public.nexora_delivery_conversations | Delivery owner deletes conversations | DELETE | authenticated |
| public.nexora_delivery_conversations | Delivery owner updates conversations | UPDATE | authenticated |
| public.nexora_delivery_conversations | Permitted participants create delivery conversations | INSERT | authenticated |
| public.nexora_delivery_conversations | Permitted participants read delivery conversations | SELECT | authenticated |
| public.nexora_delivery_conversations | nx_gate_be3b001fe749 | ALL | authenticated |
| public.nexora_delivery_courier_locations | Couriers insert own delivery location | INSERT | authenticated |
| public.nexora_delivery_courier_locations | Couriers update own delivery location | UPDATE | authenticated |
| public.nexora_delivery_courier_locations | Permitted users view courier delivery locations | SELECT | authenticated |
| public.nexora_delivery_courier_locations | nx_gate_60483b3f5bd5 | ALL | authenticated |
| public.nexora_delivery_courier_payouts | NEXORA owner views courier payouts | SELECT | authenticated |
| public.nexora_delivery_courier_payouts | nx_gate_864dc91fd5b3 | ALL | authenticated |
| public.nexora_delivery_couriers | Delivery owner deletes couriers | DELETE | authenticated |
| public.nexora_delivery_couriers | Delivery owner inserts couriers | INSERT | authenticated |
| public.nexora_delivery_couriers | Owner and couriers update permitted courier profiles | UPDATE | authenticated |
| public.nexora_delivery_couriers | Permitted users view delivery couriers | SELECT | authenticated |
| public.nexora_delivery_couriers | nx_gate_caaabfeaaa28 | ALL | authenticated |
| public.nexora_delivery_customer_memberships | Delivery owner and customers read permitted memberships | SELECT | authenticated |
| public.nexora_delivery_events | Permitted participants view delivery events | SELECT | authenticated |
| public.nexora_delivery_events | nx_gate_94daab06141f | ALL | authenticated |
| public.nexora_delivery_merchant_parcels | Delivery owner deletes merchant parcels | DELETE | authenticated |
| public.nexora_delivery_merchant_parcels | Delivery owner inserts merchant parcels | INSERT | authenticated |
| public.nexora_delivery_merchant_parcels | Delivery owner updates merchant parcels | UPDATE | authenticated |
| public.nexora_delivery_merchant_parcels | Permitted users view merchant parcels | SELECT | authenticated |
| public.nexora_delivery_merchant_parcels | nx_gate_93974b437a03 | ALL | authenticated |
| public.nexora_delivery_merchants | Delivery owner deletes merchants | DELETE | authenticated |
| public.nexora_delivery_merchants | Delivery owner inserts merchants | INSERT | authenticated |
| public.nexora_delivery_merchants | Delivery owner updates merchants | UPDATE | authenticated |
| public.nexora_delivery_merchants | Merchants and owner view permitted profiles | SELECT | authenticated |
| public.nexora_delivery_merchants | nx_gate_738ac099f194 | ALL | authenticated |
| public.nexora_delivery_messages | Delivery owner deletes messages | DELETE | authenticated |
| public.nexora_delivery_messages | Delivery owner updates messages | UPDATE | authenticated |
| public.nexora_delivery_messages | Permitted participants read delivery messages | SELECT | authenticated |
| public.nexora_delivery_messages | Permitted participants send delivery messages | INSERT | authenticated |
| public.nexora_delivery_messages | nx_gate_b738fe8fcbde | ALL | authenticated |
| public.nexora_delivery_order_details | Customers add own order details | INSERT | authenticated |
| public.nexora_delivery_order_details | Delivery owner deletes private order details | DELETE | authenticated |
| public.nexora_delivery_order_details | Delivery owner updates private order details | UPDATE | authenticated |
| public.nexora_delivery_order_details | Permitted participants view delivery order details | SELECT | authenticated |
| public.nexora_delivery_order_details | nx_gate_7191ae10f8d9 | ALL | authenticated |
| public.nexora_delivery_order_receipts | nx_gate_210f5cc84486 | ALL | authenticated |
| public.nexora_delivery_orders | Customers create own delivery orders | INSERT | authenticated |
| public.nexora_delivery_orders | Delivery owner deletes orders | DELETE | authenticated |
| public.nexora_delivery_orders | Delivery owner updates orders | UPDATE | authenticated |
| public.nexora_delivery_orders | Permitted participants view delivery orders | SELECT | authenticated |
| public.nexora_delivery_orders | nx_gate_4fbc1030e205 | ALL | authenticated |
| public.nexora_delivery_owner | Delivery owner reads owner record | SELECT | authenticated |
| public.nexora_delivery_owner | nx_gate_c16d88b1fb63 | ALL | authenticated |
| public.nexora_delivery_purchase_entries | Owner views courier purchase entries | SELECT | authenticated |
| public.nexora_delivery_purchase_invoices | Customers and owner view permitted purchase invoices | SELECT | authenticated |
| public.nexora_delivery_ratings | Delivery customers and authorized managers read ratings | SELECT | authenticated |
| public.nexora_delivery_ratings | nx_gate_3ebeeddca950 | ALL | authenticated |
| public.nexora_delivery_settings | Owner and settings managers view delivery settings | SELECT | authenticated |
| public.nexora_delivery_settings | nx_gate_698cbc114480 | ALL | authenticated |
| public.nexora_delivery_staff | Delivery owner deletes staff | DELETE | authenticated |
| public.nexora_delivery_staff | Delivery owner inserts staff | INSERT | authenticated |
| public.nexora_delivery_staff | Delivery owner updates staff | UPDATE | authenticated |
| public.nexora_delivery_staff | Permitted users view delivery staff | SELECT | authenticated |
| public.nexora_delivery_staff | nx_gate_f33124882211 | ALL | authenticated |
| public.nexora_delivery_zone_pricing | Delivery pricing managers can read zone prices | SELECT | authenticated |
| public.nexora_external_news | NEXORA news owner and published read | SELECT | authenticated |
| public.nexora_external_news | NEXORA news owner delete | DELETE | authenticated |
| public.nexora_external_news | NEXORA news owner insert | INSERT | authenticated |
| public.nexora_external_news | NEXORA news owner update | UPDATE | authenticated |
| public.nexora_external_news_interactions | Authenticated members interact with published news | INSERT | authenticated |
| public.nexora_external_news_interactions | Members delete own external news interactions | DELETE | authenticated |
| public.nexora_external_news_interactions | NEXORA external news interactions read published | SELECT | authenticated |
| public.nexora_external_video_interactions | Authenticated members interact with published external videos | INSERT | authenticated |
| public.nexora_external_video_interactions | Members delete own external video interactions | DELETE | authenticated |
| public.nexora_external_video_interactions | Read interactions on published external videos | SELECT | authenticated |
| public.nexora_external_videos | Published external videos are readable | SELECT | anon, authenticated |
| public.nexora_fcm_device_tokens | Users manage their own FCM tokens | ALL | authenticated |
| public.nexora_fcm_device_tokens | nexora_fcm_verified_gate_delete | DELETE | authenticated |
| public.nexora_fcm_device_tokens | nexora_fcm_verified_gate_insert | INSERT | authenticated |
| public.nexora_fcm_device_tokens | nexora_fcm_verified_gate_select | SELECT | authenticated |
| public.nexora_fcm_device_tokens | nexora_fcm_verified_gate_update | UPDATE | authenticated |
| public.nexora_jobs_applicant_private | job applicant private own insert | INSERT | authenticated |
| public.nexora_jobs_applicant_private | job applicant private own or nexora admin read | SELECT | authenticated |
| public.nexora_jobs_applicant_private | job applicant private own update | UPDATE | authenticated |
| public.nexora_jobs_applicant_private | nx_gate_f7b4dfb63633 | ALL | authenticated |
| public.nexora_jobs_applications | Applicants owner and jobs staff update applications | UPDATE | authenticated |
| public.nexora_jobs_applications | Permitted applicants employers and jobs staff read applications | SELECT | authenticated |
| public.nexora_jobs_applications | applicant submits own application | INSERT | authenticated |
| public.nexora_jobs_applications | nx_gate_f661749dd1eb | ALL | authenticated |
| public.nexora_jobs_contact_requests | applicant responds to contact request | UPDATE | authenticated |
| public.nexora_jobs_contact_requests | contact requests visible to involved users and admin | SELECT | authenticated |
| public.nexora_jobs_contact_requests | employer requests applicant contact via nexora | INSERT | authenticated |
| public.nexora_jobs_contact_requests | nx_gate_59cbdfc6fdfa | ALL | authenticated |
| public.nexora_jobs_employer_private | job employer private own insert | INSERT | authenticated |
| public.nexora_jobs_employer_private | job employer private own or nexora admin read | SELECT | authenticated |
| public.nexora_jobs_employer_private | job employer private own update | UPDATE | authenticated |
| public.nexora_jobs_employer_private | nx_gate_56da528c8a5f | ALL | authenticated |
| public.nexora_jobs_listings | Employers owner and jobs staff update listings | UPDATE | authenticated |
| public.nexora_jobs_listings | Published employers owner and jobs staff read listings | SELECT | authenticated |
| public.nexora_jobs_listings | employer creates own job listing | INSERT | authenticated |
| public.nexora_jobs_listings | employer deletes own job listing | DELETE | authenticated |
| public.nexora_jobs_listings | nx_gate_31baa6159a56 | ALL | authenticated |
| public.nexora_live_blocks | nexora_live_blocks_host_read | SELECT | authenticated |
| public.nexora_live_blocks | nx_gate_f0a0170cf3c5 | ALL | authenticated |
| public.nexora_live_comments | nexora_live_comments_read | SELECT | authenticated |
| public.nexora_live_comments | nx_gate_6ea394945529 | ALL | authenticated |
| public.nexora_live_join_requests | live join requests visible to requester and host | SELECT | authenticated |
| public.nexora_live_participants | nexora_live_participants_read | SELECT | authenticated |
| public.nexora_live_participants | nx_gate_493a13e56a43 | ALL | authenticated |
| public.nexora_live_sessions | nexora_live_sessions_read | SELECT | authenticated |
| public.nexora_live_sessions | nx_gate_d9275f8b7e82 | ALL | authenticated |
| public.nexora_marketplace_orders | Marketplace orders visible to buyer store and owner | SELECT | authenticated |
| public.nexora_marketplace_orders | nx_gate_977961a04a2a | ALL | authenticated |
| public.nexora_marketplace_product_comments | Marketplace comments visible for active products | SELECT | authenticated |
| public.nexora_marketplace_product_comments | Marketplace users comment as themselves | INSERT | authenticated |
| public.nexora_marketplace_product_comments | Marketplace users delete own comments | DELETE | authenticated |
| public.nexora_marketplace_product_comments | nx_gate_41bab681d1d0 | ALL | authenticated |
| public.nexora_marketplace_product_reactions | Marketplace reactions visible | SELECT | authenticated |
| public.nexora_marketplace_product_reactions | Marketplace users react as themselves | INSERT | authenticated |
| public.nexora_marketplace_product_reactions | Marketplace users remove own reactions | DELETE | authenticated |
| public.nexora_marketplace_product_reactions | Marketplace users update own reactions | UPDATE | authenticated |
| public.nexora_marketplace_product_reactions | nx_gate_4a1b092b2e1e | ALL | authenticated |
| public.nexora_marketplace_products | Marketplace active merchants delete own products | DELETE | authenticated |
| public.nexora_marketplace_products | Marketplace merchants add own products | INSERT | authenticated |
| public.nexora_marketplace_products | Marketplace merchants update own products | UPDATE | authenticated |
| public.nexora_marketplace_products | Marketplace users view active products | SELECT | authenticated |
| public.nexora_marketplace_products | nx_gate_6e678cdf1e92 | ALL | authenticated |
| public.nexora_news_sources | NEXORA news sources owner manage | ALL | authenticated |
| public.nexora_owner_content_metrics | owner manages private content metrics | ALL | authenticated |
| public.nexora_owner_creative_project_versions | owner manages creative project versions | ALL | authenticated |
| public.nexora_owner_creative_projects | owner manages own creative projects | ALL | authenticated |
| public.nexora_owner_creator_revenue | owner manages own creator revenue | ALL | authenticated |
| public.nexora_owner_expenses | nx_gate_5723a5272712 | ALL | authenticated |
| public.nexora_owner_published_content | owner manages private published content | ALL | authenticated |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_delete | DELETE | authenticated |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_insert | INSERT | authenticated |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_select | SELECT | authenticated |
| public.nexora_owner_saved_targets | nexora_owner_saved_targets_update | UPDATE | authenticated |
| public.nexora_owner_saved_targets | nx_gate_ec1951a52f62 | ALL | authenticated |
| public.nexora_owner_social_accounts | owner manages private social accounts | ALL | authenticated |
| public.nexora_page_admins | NEXORA owner can add page admin assignments | INSERT | authenticated |
| public.nexora_page_admins | NEXORA owner can remove page admin assignments | DELETE | authenticated |
| public.nexora_page_admins | NEXORA owner can update page admin assignments | UPDATE | authenticated |
| public.nexora_page_admins | Page owners admins and NEXORA owner read assignments | SELECT | authenticated |
| public.nexora_page_admins | nx_gate_2210b7b2b8fb | ALL | authenticated |
| public.nexora_page_followers | Follow public pages | INSERT | authenticated |
| public.nexora_page_followers | Permitted users read page followers | SELECT | authenticated |
| public.nexora_page_followers | Unfollow own pages | DELETE | authenticated |
| public.nexora_page_followers | nx_gate_a32deb51245a | ALL | authenticated |
| public.nexora_pages | Create own pages | INSERT | authenticated |
| public.nexora_pages | Page owners admins and NEXORA owner update pages | UPDATE | authenticated |
| public.nexora_pages | Page owners and NEXORA owner delete pages | DELETE | authenticated |
| public.nexora_pages | Public page owners admins and NEXORA owner read pages | SELECT | authenticated |
| public.nexora_pages | nx_gate_002f618ade89 | ALL | authenticated |
| public.nexora_password_recovery_requests | nx_gate_9723ad15d03c | ALL | authenticated |
| public.nexora_saved_videos | Users read their saved videos | SELECT | authenticated |
| public.nexora_saved_videos | Users remove their saved videos | DELETE | authenticated |
| public.nexora_saved_videos | Users save visible video posts | INSERT | authenticated |
| public.nexora_social_promotion_requests | nx_social_promo_insert_verified | INSERT | authenticated |
| public.nexora_social_promotion_requests | nx_social_promo_owner_update | UPDATE | authenticated |
| public.nexora_social_promotion_requests | nx_social_promo_select_owner_or_self | SELECT | authenticated |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_insert_own | INSERT | authenticated |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_owner_update | UPDATE | authenticated |
| public.nexora_taxi_driver_applications | nexora_taxi_driver_read_own_or_owner | SELECT | authenticated |
| public.nexora_taxi_driver_applications | nx_gate_954944eedffa | ALL | authenticated |
| public.nexora_taxi_requests | nexora_taxi_requests_insert_own | INSERT | authenticated |
| public.nexora_taxi_requests | nexora_taxi_requests_owner_update | UPDATE | authenticated |
| public.nexora_taxi_requests | nexora_taxi_requests_read_own_or_owner | SELECT | authenticated |
| public.nexora_taxi_requests | nx_gate_b47148ed9463 | ALL | authenticated |
| public.nexora_user_presence | nx_gate_77d29b3803ac | ALL | authenticated |
| public.notifications | Mark own notifications | UPDATE | authenticated |
| public.notifications | NEXORA ad campaign owner sends member notices | INSERT | authenticated |
| public.notifications | View own notifications | SELECT | authenticated |
| public.notifications | nx_gate_59fac8494fb1 | UPDATE | authenticated |
| public.notifications | nx_gate_b085f9aa42aa | INSERT | authenticated |
| public.notifications | nx_gate_b5691f1c51f8 | SELECT | authenticated |
| public.notifications | nx_gate_d0e2b4e27c14 | DELETE | authenticated |
| public.post_shares | nx_gate_9f5b426f8fa4 | ALL | authenticated |
| public.post_shares | post_shares_create | INSERT | authenticated |
| public.post_shares | post_shares_delete | DELETE | authenticated |
| public.post_shares | post_shares_view | SELECT | authenticated |
| public.posts | Authenticated view posts | SELECT | authenticated |
| public.posts | Create own posts | INSERT | authenticated |
| public.posts | Delete own posts | DELETE | authenticated |
| public.posts | Update own posts | UPDATE | authenticated |
| public.posts | nx_gate_2adc02a1e31a | ALL | authenticated |
| public.profiles | Profiles visible by account privacy | SELECT | authenticated |
| public.profiles | Users create own profile | INSERT | authenticated |
| public.profiles | Users update own profile | UPDATE | authenticated |
| public.reports | Owner updates content report decisions | UPDATE | authenticated |
| public.reports | Reporters and NEXORA owner read reports | SELECT | authenticated |
| public.reports | Users submit own reports | INSERT | authenticated |
| public.reports | nx_gate_ebe56d982787 | ALL | authenticated |
| public.social_group_members | nx_gate_c689915eac25 | ALL | authenticated |
| public.social_group_members | social_group_members_view | SELECT | authenticated |
| public.social_group_publications | nx_gate_6565f89189b1 | ALL | authenticated |
| public.social_group_publications | social_group_publications_create | INSERT | authenticated |
| public.social_group_publications | social_group_publications_view | SELECT | authenticated |
| public.social_groups | nx_gate_681c140724f0 | ALL | authenticated |
| public.social_groups | social_groups_create | INSERT | authenticated |
| public.social_groups | social_groups_view | SELECT | authenticated |
| public.stories | Create own stories | INSERT | authenticated |
| public.stories | Delete own stories | DELETE | authenticated |
| public.stories | View active stories | SELECT | authenticated |
| public.stories | nx_gate_6c64e25b4c3d | ALL | authenticated |
| public.stories | stories_update | UPDATE | authenticated |
| public.story_reactions | Add story reactions | INSERT | authenticated |
| public.story_reactions | Delete own story reactions | DELETE | authenticated |
| public.story_reactions | Read story reactions | SELECT | authenticated |
| public.story_reactions | nx_gate_8f8693e2a3ba | ALL | authenticated |
| public.story_reactions | story_reactions_update | UPDATE | authenticated |
| public.story_views | Users record story views | INSERT | authenticated |
| public.story_views | nx_gate_1a04cf52269c | ALL | authenticated |
| public.story_views | story_views_select | SELECT | authenticated |
| public.story_views | story_views_update | UPDATE | authenticated |
| public.user_blocks | Users create own blocks | INSERT | authenticated |
| public.user_blocks | Users remove own blocks | DELETE | authenticated |
| public.user_blocks | Users view own blocks | SELECT | authenticated |
| public.user_blocks | nx_gate_5ddb406fa9be | ALL | authenticated |

## Views

- `public.nexora_ai_eval_dashboard`
- `public.nexora_ai_model_readiness`
- `public.nexora_chat_messages_safe`

## Function inventory

Function bodies are intentionally omitted. SECURITY DEFINER and search_path settings are included for later review.

| Function | Arguments | SECURITY DEFINER | Settings |
|---|---|---|---|
| private.nexora_ad_payment_notification |  | yes | search_path="" |
| private.nexora_ad_start_after_payment |  | yes | search_path="" |
| private.nexora_auto_assign_delivery_order | p_order_id uuid | yes | search_path="" |
| private.nexora_dispatch_notification_push |  | yes | search_path="" |
| private.nexora_get_friends_presence |  | yes | search_path="" |
| private.nexora_mark_stale_couriers_offline |  | yes | search_path="" |
| private.nexora_set_my_presence | p_show_online boolean | yes | search_path="" |
| public.create_nexora_conversation | p_title text, p_is_group boolean, p_user_ids uuid[] | yes | search_path="" |
| public.get_nexora_user_country_stats |  | yes | search_path="" |
| public.is_nexora_music_admin |  | yes | search_path="" |
| public.nexora_ad_track_event | p_campaign_id uuid, p_event text | yes | search_path="" |
| public.nexora_ai_usage_counter_guard |  | no | search_path="" |
| public.nexora_allow_phone_signup | p_phone_hash text, p_ip_hash text | yes | search_path="" |
| public.nexora_approve_courier_application | p_application_id uuid | yes | search_path="" |
| public.nexora_are_friends | user_a uuid, user_b uuid | yes | search_path="" |
| public.nexora_assign_delivery_courier | p_order_id uuid, p_courier_id uuid | yes | search_path="" |
| public.nexora_assign_delivery_tracking_code |  | no | search_path="" |
| public.nexora_can_manage_jobs |  | yes | search_path="" |
| public.nexora_can_receive_friend_request | p_receiver_id uuid | yes | search_path="" |
| public.nexora_can_view_post | post_owner uuid, post_visibility text | yes | search_path="" |
| public.nexora_can_view_profile | profile_owner uuid | yes | search_path="" |
| public.nexora_can_view_story | p_owner_id uuid, p_visibility text | yes | search_path="" |
| public.nexora_check_signup_otp | p_user_id uuid, p_code_hash text | no | search_path="" |
| public.nexora_confirm_delivery_cash | p_order_id uuid | yes | search_path="" |
| public.nexora_courier_decline_assignment | p_assignment_id uuid | yes | search_path="" |
| public.nexora_courier_get_assigned_order_details | p_order_ids uuid[] | yes | search_path="" |
| public.nexora_courier_get_own_delivery_history_summary |  | yes | search_path="" |
| public.nexora_courier_get_own_payout_summary |  | yes | search_path="" |
| public.nexora_courier_report_cash_collection | p_order_id uuid | yes | search_path="" |
| public.nexora_courier_report_customer_refusal | p_order_id uuid | yes | search_path="" |
| public.nexora_courier_report_delivery | p_order_id uuid | yes | search_path="" |
| public.nexora_courier_report_return_received | p_order_id uuid | yes | search_path="" |
| public.nexora_courier_submit_purchase_items | p_assignment_id uuid, p_items jsonb, p_receipt_url text | yes | search_path="" |
| public.nexora_courier_update_live_location | p_latitude double precision, p_longitude double precision, p_accuracy_m double precision | yes | search_path="" |
| public.nexora_create_group | group_name text, member_ids uuid[] | yes | search_path="" |
| public.nexora_create_notification | p_user_id uuid, p_actor_id uuid, p_type text, p_content text | yes | search_path="" |
| public.nexora_customer_cancel_delivery_order | p_order_id uuid | yes | search_path="" |
| public.nexora_customer_rate_courier | p_order_id uuid, p_rating integer, p_comment text | yes | search_path="" |
| public.nexora_customer_request_delivery_return | p_order_id uuid | yes | search_path="" |
| public.nexora_customer_select_cash_payment | p_order_id uuid | yes | search_path="" |
| public.nexora_delivery_confirm_receipt | p_order_id uuid | yes | search_path="" |
| public.nexora_delivery_courier_history | p_courier_id uuid | yes | search_path="" |
| public.nexora_delivery_courier_update_status | p_assignment_id uuid, p_status text, p_details text | yes | search_path="" |
| public.nexora_delivery_customer_quote_response | p_order_id uuid, p_accept boolean | yes | search_path="" |
| public.nexora_delivery_merchant_admin_parcels |  | yes | search_path="" |
| public.nexora_delivery_notify_order_changes |  | yes | search_path="" |
| public.nexora_delivery_open_application_chat |  | yes | search_path="" |
| public.nexora_delivery_open_owner_chat |  | yes | search_path="" |
| public.nexora_delivery_public_settings |  | yes | search_path="" |
| public.nexora_delivery_requires_baridimob | p_sender_wilaya text, p_recipient_wilaya text | no | search_path="" |
| public.nexora_delivery_review_customer_membership | p_membership_id uuid, p_decision text | yes | search_path="" |
| public.nexora_delivery_staff_report_summary |  | yes | search_path="" |
| public.nexora_delivery_submit_customer_membership | p_full_name text, p_phone text, p_wilaya text, p_municipality text, p_address text | yes | search_path="" |
| public.nexora_delivery_update_settings | p_accepting_orders boolean, p_allow_parcel boolean, p_allow_purchase boolean, p_allow_transport boolean, p_public_notice text | yes | search_path="" |
| public.nexora_delivery_upsert_zone_pricing | p_wilaya text, p_municipality text, p_courier_rate numeric, p_platform_rate numeric, p_enabled boolean | yes | search_path="" |
| public.nexora_enforce_delivery_payment_by_wilaya |  | yes | search_path="" |
| public.nexora_finish_ai_image | p_user_id uuid, p_success boolean | yes | search_path="" |
| public.nexora_geo_access_settings |  | yes | search_path="" |
| public.nexora_get_active_ads |  | yes | search_path="" |
| public.nexora_get_friends_presence |  | no | search_path="" |
| public.nexora_get_member_discovery_setting |  | yes | search_path="" |
| public.nexora_get_push_hook_secret |  | yes | search_path="" |
| public.nexora_grant_page_admin | p_page_id uuid, p_user_id uuid, p_can_publish boolean, p_can_delete_posts boolean, p_can_reply_comments boolean, p_can_edit_page boolean | yes | search_path="" |
| public.nexora_guard_courier_self_update |  | no | search_path="" |
| public.nexora_guard_delivery_order_insert |  | yes | search_path="" |
| public.nexora_guard_delivery_order_update |  | yes | search_path="" |
| public.nexora_handle_notification_event |  | yes | search_path="" |
| public.nexora_is_conversation_member | p_conversation_id uuid | yes | search_path="" |
| public.nexora_is_delivery_owner |  | yes | search_path="" |
| public.nexora_is_delivery_owner_profile | p_user_id uuid | yes | search_path="" |
| public.nexora_is_delivery_staff_manager |  | yes | search_path="" |
| public.nexora_is_group_admin | gid uuid | yes | search_path="" |
| public.nexora_is_group_member | gid uuid | yes | search_path="" |
| public.nexora_issue_signup_otp | p_user_id uuid, p_code_hash text | no | search_path="" |
| public.nexora_jobs_notify_owner_staff |  | yes | search_path="" |
| public.nexora_live_accept_invite | p_session_id uuid | yes | search_path="" |
| public.nexora_live_block_user | p_session_id uuid, p_user_id uuid | yes | search_path="" |
| public.nexora_live_comment | p_session_id uuid, p_body text | yes | search_path="" |
| public.nexora_live_demote_guest | p_session_id uuid, p_user_id uuid | yes | search_path="" |
| public.nexora_live_end | p_session_id uuid | yes | search_path="" |
| public.nexora_live_invite_guest | p_session_id uuid, p_user_id uuid | yes | search_path="" |
| public.nexora_live_join | p_session_id uuid | yes | search_path="" |
| public.nexora_live_leave | p_session_id uuid | yes | search_path="" |
| public.nexora_live_request_join | p_session_id uuid | yes | search_path="" |
| public.nexora_live_review_join_request | p_request_id uuid, p_approve boolean | yes | search_path="" |
| public.nexora_live_set_guest_muted | p_session_id uuid, p_user_id uuid, p_muted boolean | yes | search_path="" |
| public.nexora_live_set_media | p_session_id uuid, p_camera boolean, p_microphone boolean | yes | search_path="" |
| public.nexora_live_set_mode | p_session_id uuid, p_audio_only boolean | yes | search_path="" |
| public.nexora_live_set_paused | p_session_id uuid, p_paused boolean | yes | search_path="" |
| public.nexora_live_start | p_title text | yes | search_path="" |
| public.nexora_marketplace_admin_stores |  | yes | search_path="" |
| public.nexora_marketplace_create_delivery | p_order_id uuid | yes | search_path="" |
| public.nexora_marketplace_merchant_respond | p_order_id uuid, p_accept boolean | yes | search_path="" |
| public.nexora_marketplace_public_stores |  | yes | search_path="" |
| public.nexora_marketplace_send_order_to_merchant | p_order_id uuid | yes | search_path="" |
| public.nexora_marketplace_set_store_featured | p_merchant_id uuid, p_featured boolean, p_until timestamp with time zone | yes | search_path="" |
| public.nexora_marketplace_submit_order | p_product_id uuid, p_quantity integer, p_customer_name text, p_customer_phone text, p_recipient_wilaya text, p_recipient_municipality text, p_recipient_address text, p_notes text, p_payment_method text | yes | search_path="" |
| public.nexora_marketplace_sync_delivery_status |  | yes | search_path="" |
| public.nexora_marketplace_update_store | p_store_name text, p_full_name text, p_phone text, p_shop_address text, p_trade_type text, p_business_type text, p_shop_location text, p_store_description text, p_store_category text, p_store_avatar_url text, p_shop_wilaya text | yes | search_path="" |
| public.nexora_marketplace_update_store_branding | p_store_cover_url text, p_whatsapp_phone text, p_instagram_url text, p_facebook_url text, p_opening_hours text, p_delivery_available boolean, p_minimum_order_amount numeric | yes | search_path="" |
| public.nexora_merchant_apply | p_full_name text, p_phone text, p_shop_address text, p_store_name text, p_trade_type text, p_business_type text, p_shop_location text, p_shop_wilaya text | yes | search_path="" |
| public.nexora_merchant_apply | p_full_name text, p_phone text, p_shop_address text, p_store_name text, p_trade_type text, p_business_type text, p_shop_location text, p_shop_wilaya text, p_store_description text, p_store_cover_url text | yes | search_path="" |
| public.nexora_merchant_create_parcel | p_recipient_name text, p_recipient_surname text, p_recipient_phone text, p_recipient_wilaya text, p_recipient_municipality text, p_recipient_address text, p_item_description text, p_pickup_mode text, p_notes text, p_item_size text, p_approximate_weight numeric, p_payment_method text, p_delivery_fee_payer text | yes | search_path="" |
| public.nexora_notify_courier_payment_code | p_order_id uuid | yes | search_path="" |
| public.nexora_notify_external_news_interaction |  | yes | search_path="" |
| public.nexora_notify_friend_request_change |  | yes | search_path=pg_catalog |
| public.nexora_notify_owner_app_install |  | yes | search_path="" |
| public.nexora_notify_owner_new_confirmed_member |  | yes | search_path="" |
| public.nexora_notify_owner_new_page |  | yes | search_path="" |
| public.nexora_owner_add_expense | p_amount numeric, p_category text, p_description text, p_expense_date date | yes | search_path="" |
| public.nexora_owner_complete_delivery_return | p_order_id uuid, p_details text | yes | search_path="" |
| public.nexora_owner_confirm_sender_cash_payment | p_order_id uuid | yes | search_path="" |
| public.nexora_owner_finalize_purchase_invoice | p_order_id uuid, p_items jsonb, p_service_fee numeric, p_delivery_fee numeric, p_receipt_url text | yes | search_path="" |
| public.nexora_owner_get_courier_payout_summary | p_courier_id uuid | yes | search_path="" |
| public.nexora_owner_open_courier_application_chat | p_application_id uuid | yes | search_path="" |
| public.nexora_owner_private_summary |  | yes | search_path="" |
| public.nexora_owner_record_courier_payout | p_courier_id uuid, p_amount numeric, p_transfer_reference text, p_notes text | yes | search_path="" |
| public.nexora_owner_review_courier_application | p_application_id uuid, p_decision text | yes | search_path="" |
| public.nexora_owner_review_delivery_complaint | p_complaint_id uuid, p_status text, p_admin_decision text | yes | search_path="" |
| public.nexora_owner_set_courier_history_access | p_courier_id uuid, p_enabled boolean | yes | search_path="" |
| public.nexora_owner_set_courier_name_access | p_courier_id uuid, p_enabled boolean | yes | search_path="" |
| public.nexora_owner_set_delivery_merchant_status | p_merchant_id uuid, p_status text | yes | search_path="" |
| public.nexora_owner_set_member_discovery | p_enabled boolean | yes | search_path="" |
| public.nexora_owner_start_delivery_return | p_order_id uuid, p_details text | yes | search_path="" |
| public.nexora_owner_verified_members |  | yes | search_path="" |
| public.nexora_owner_view_delivery_complaints |  | yes | search_path="" |
| public.nexora_owner_view_live_courier_locations |  | yes | search_path="" |
| public.nexora_page_is_visible | p_page_id uuid | yes | search_path="" |
| public.nexora_page_permission | p_page_id uuid, p_permission text | yes | search_path="" |
| public.nexora_post_reaction_counts | target_post_id uuid | yes | search_path="" |
| public.nexora_prevent_page_owner_change |  | no | search_path="" |
| public.nexora_profile_details | p_profile_id uuid | yes | search_path="" |
| public.nexora_public_submit_recipient_baridimob_payment | p_tracking_code text, p_reference text | yes | search_path="" |
| public.nexora_public_track_delivery_parcel | p_tracking_code text | yes | search_path="" |
| public.nexora_public_track_merchant_parcel | p_tracking_code text | yes | search_path="" |
| public.nexora_public_track_purchase | p_tracking_code text | yes | search_path="" |
| public.nexora_record_app_install | p_install_id uuid, p_platform text | yes | search_path="" |
| public.nexora_request_password_recovery | p_phone text, p_request_key text | no | search_path="" |
| public.nexora_reserve_ai_chat | p_user_id uuid | yes | search_path="" |
| public.nexora_reserve_ai_image | p_user_id uuid | yes | search_path="" |
| public.nexora_review_delivery_merchant | p_merchant_id uuid, p_decision text | yes | search_path="" |
| public.nexora_revoke_page_admin | p_page_id uuid, p_user_id uuid | yes | search_path="" |
| public.nexora_search_people | p_term text, p_profile_id uuid | yes | search_path="" |
| public.nexora_set_ad_campaign_price |  | no | search_path="" |
| public.nexora_set_my_presence | p_show_online boolean | no | search_path="" |
| public.nexora_signup_otp_last_sent | p_user_id uuid | no | search_path="" |
| public.nexora_social_group_add_owner |  | yes | search_path="" |
| public.nexora_social_group_can_publish_direct | target_group_id uuid | yes | search_path="" |
| public.nexora_social_group_delete | target_group_id uuid | yes | search_path="" |
| public.nexora_social_group_is_active_member | target_group_id uuid | yes | search_path="" |
| public.nexora_social_group_is_admin | target_group_id uuid | yes | search_path="" |
| public.nexora_social_group_request_join | target_group_id uuid | yes | search_path="" |
| public.nexora_social_group_review_member | target_group_id uuid, target_user_id uuid, decision text | yes | search_path="" |
| public.nexora_social_group_review_publication | target_publication_id uuid, decision text, note text | yes | search_path="" |
| public.nexora_social_group_set_member_publish_permission | target_group_id uuid, target_user_id uuid, permission_enabled boolean | yes | search_path="" |
| public.nexora_social_group_update_settings | target_group_id uuid, new_name text, new_description text, new_avatar_url text, new_membership_type text, new_approval_required boolean | yes | search_path="" |
| public.nexora_staff_ack_delivery_order | p_order_id uuid, p_purchase_place_wilaya text | yes | search_path="" |
| public.nexora_staff_assign_delivery_courier | p_order_id uuid, p_courier_id uuid | yes | search_path="" |
| public.nexora_staff_set_courier_active | p_courier_id uuid, p_active boolean | yes | search_path="" |
| public.nexora_staff_set_delivery_price | p_order_id uuid, p_service_fee numeric, p_courier_earning numeric | yes | search_path="" |
| public.nexora_staff_set_delivery_price_by_km | p_order_id uuid, p_wilaya text, p_municipality text, p_distance_km numeric | yes | search_path="" |
| public.nexora_staff_set_delivery_staff_active | p_staff_id uuid, p_active boolean | yes | search_path="" |
| public.nexora_staff_view_delivery_complaints |  | yes | search_path="" |
| public.nexora_submit_baridimob_payment | p_order_id uuid, p_reference text | yes | search_path="" |
| public.nexora_submit_delivery_complaint | p_order_id uuid, p_role text, p_complaint_type text, p_description text, p_photo_url text | yes | search_path="" |
| public.nexora_sync_aqdili_owner_card |  | yes | search_path="" |
| public.nexora_sync_friendship_follows |  | yes | search_path=pg_catalog |
| public.nexora_unsend_message | p_message_id uuid | yes | search_path="" |
| public.nexora_update_geo_access_settings | p_allow_delivery_outside_algeria boolean, p_allow_taxi_outside_algeria boolean | yes | search_path="" |
| public.nexora_validate_story |  | no | search_path="" |
| public.nexora_verify_baridimob_payment | p_order_id uuid, p_approved boolean | yes | search_path="" |
| public.nexora_verify_news_cron_secret | p_secret text | yes | search_path="" |

## Trigger inventory

| Table | Trigger | Function |
|---|---|---|
| public.comments | nexora_notify_comment_insert | nexora_handle_notification_event |
| public.friend_requests | nexora_friend_request_notifications | nexora_notify_friend_request_change |
| public.friend_requests | nexora_sync_friendship_follows | nexora_sync_friendship_follows |
| public.likes | nexora_notify_like_insert | nexora_handle_notification_event |
| public.likes | nexora_notify_like_update | nexora_handle_notification_event |
| public.nexora_ad_campaigns | nexora_ad_campaign_price_before_insert | nexora_set_ad_campaign_price |
| public.nexora_ad_campaigns | trg_nexora_ad_payment_notification | nexora_ad_payment_notification |
| public.nexora_ad_campaigns | trg_nexora_ad_start_after_payment | nexora_ad_start_after_payment |
| public.nexora_ai_chat_usage | nexora_ai_usage_counter_guard_trigger | nexora_ai_usage_counter_guard |
| public.nexora_app_installations | nexora_app_install_owner_notice | nexora_notify_owner_app_install |
| public.nexora_delivery_couriers | nexora_guard_courier_self_update | nexora_guard_courier_self_update |
| public.nexora_delivery_order_details | nexora_enforce_delivery_payment_by_wilaya | nexora_enforce_delivery_payment_by_wilaya |
| public.nexora_delivery_order_receipts | nx_aqdili_owner_card_on_receipt | nexora_sync_aqdili_owner_card |
| public.nexora_delivery_orders | nexora_assign_delivery_tracking_code | nexora_assign_delivery_tracking_code |
| public.nexora_delivery_orders | nexora_delivery_order_update_guard | nexora_guard_delivery_order_update |
| public.nexora_delivery_orders | nexora_guard_delivery_order_insert | nexora_guard_delivery_order_insert |
| public.nexora_delivery_orders | nexora_marketplace_delivery_status_sync | nexora_marketplace_sync_delivery_status |
| public.nexora_delivery_orders | nx_aqdili_owner_card_on_order_status | nexora_sync_aqdili_owner_card |
| public.nexora_delivery_orders | nx_delivery_notify_new_order | nexora_delivery_notify_order_changes |
| public.nexora_delivery_orders | nx_delivery_notify_status_change | nexora_delivery_notify_order_changes |
| public.nexora_external_news_interactions | nexora_external_news_interaction_notice | nexora_notify_external_news_interaction |
| public.nexora_jobs_applicant_private | nexora_jobs_notify_applicant | nexora_jobs_notify_owner_staff |
| public.nexora_jobs_applications | nexora_jobs_notify_application | nexora_jobs_notify_owner_staff |
| public.nexora_jobs_contact_requests | nexora_jobs_notify_contact_consent | nexora_jobs_notify_owner_staff |
| public.nexora_jobs_employer_private | nexora_jobs_notify_employer | nexora_jobs_notify_owner_staff |
| public.nexora_jobs_listings | nexora_jobs_notify_listing | nexora_jobs_notify_owner_staff |
| public.nexora_pages | nexora_page_created_owner_notification | nexora_notify_owner_new_page |
| public.nexora_pages | nexora_pages_owner_immutable | nexora_prevent_page_owner_change |
| public.notifications | nexora_push_after_notification_insert | nexora_dispatch_notification_push |
| public.post_shares | nexora_notify_share_insert | nexora_handle_notification_event |
| public.social_groups | social_group_add_owner_trigger | nexora_social_group_add_owner |
| public.stories | nexora_validate_story_trigger | nexora_validate_story |

## Limitations and next steps

- This snapshot covers application schemas `public` and `private`; it does not include managed schemas such as `auth`, `storage`, `realtime`, `vault`, or extensions.
- It does not contain view SQL, function bodies, trigger definitions, policy predicates, grants for every object, sequences, enum/domain definitions, extensions, publications, or row data.
- It is not a backup and cannot restore the project.
- Next recovery work: export the remaining catalog elements with sensitive literals redacted, obtain a provider-level backup or trusted original migration artifacts, and test restoration in an isolated database before any production action.
- All queries for this snapshot were read-only; no schema, grant, policy, function, trigger, Auth, Storage, or production setting was changed.
