# NEXORA live Supabase migration ledger — 2027-01-01

Read-only metadata export from Supabase migration history, compared with SQL filenames present in `supabase/migrations/` on the NEXORA repository's main/PR branch.

- Live migration records: 192
- Repository SQL files: 7
- Live migration names with a matching repository SQL filename: 6
- Live records without a matching repository SQL source file: 186
- Repository migration file with no matching live migration name: `20261231153000_nexora_social_promotion_requests.sql`

Important: this is a ledger of migration **version/name metadata**, not the original SQL source. Matching names do not prove byte-for-byte identity between the repository SQL and the SQL originally applied. Do not replay or mark migrations based on this ledger.

| Live version | Live migration name | Repository source |
|---|---|---|
| `20261227223415` | `create_nexora_taxi_tables_and_policies` | **MISSING** |
| `20261227223439` | `grant_authenticated_access_nexora_taxi` | **MISSING** |
| `20261227233457` | `add_courier_application_age_and_gender_sync` | **MISSING** |
| `20261228001450` | `nexora_live_stream_foundation` | **MISSING** |
| `20261228001511` | `nexora_live_guest_invites` | **MISSING** |
| `20261228025738` | `create_nexora_jobs_privacy_schema` | **MISSING** |
| `20261228025745` | `tighten_nexora_jobs_update_columns` | **MISSING** |
| `20261228030144` | `nexora_jobs_owner_staff_dashboards_notifications` | **MISSING** |
| `20261228030242` | `fix_nexora_jobs_contact_request_relationship_check` | **MISSING** |
| `20261228035212` | `secure_post_media_storage_access` | **MISSING** |
| `20261228035323` | `allow_owner_cleanup_legacy_post_media` | **MISSING** |
| `20261228154636` | `nexora_page_admins_and_public_interactions` | **MISSING** |
| `20261228154752` | `allow_page_edit_admins_without_owner_transfer` | **MISSING** |
| `20261228154814` | `enforce_page_comment_setting` | **MISSING** |
| `20261228155439` | `nexora_fix_page_comment_rls_and_rpc_grants` | **MISSING** |
| `20261228182117` | `nexora_marketplace_storefront_orders_and_delivery` | **MISSING** |
| `20261228182306` | `nexora_marketplace_phone_privacy_and_stock_restore` | **MISSING** |
| `20261228182345` | `nexora_keep_merchant_phone_private_in_delivery` | **MISSING** |
| `20261228182419` | `restrict_marketplace_status_trigger_function` | **MISSING** |
| `20261228182541` | `nexora_marketplace_product_image_storage` | **MISSING** |
| `20261228204807` | `revoke_public_execute_social_group_owner_trigger` | **MISSING** |
| `20261228204822` | `harden_story_validation_trigger_function` | **MISSING** |
| `20261228204855` | `restrict_friend_lookup_to_current_user` | **MISSING** |
| `20261228210342` | `nexora_delivery_cash_only_payments` | **MISSING** |
| `20261228210700` | `nexora_delivery_cash_only_price_message` | **MISSING** |
| `20261228212546` | `harden_delivery_security_definer_search_paths` | **MISSING** |
| `20261228212644` | `restrict_courier_assignment_and_event_mutations_to_rpc` | **MISSING** |
| `20261228212929` | `harden_remaining_public_definer_search_paths` | **MISSING** |
| `20261229001310` | `courier_customer_name_permission` | **MISSING** |
| `20261229001336` | `secure_courier_order_details_and_name_visibility` | **MISSING** |
| `20261229001424` | `restrict_courier_self_updates_to_availability` | **MISSING** |
| `20261229001635` | `courier_own_delivery_history_summary` | **MISSING** |
| `20261229001705` | `add_owner_courier_history_access_rpc` | **MISSING** |
| `20261229002455` | `courier_read_own_delivery_events` | **MISSING** |
| `20261229002518` | `grant_courier_read_own_delivery_events` | **MISSING** |
| `20261229002705` | `allow_customer_confirm_delivery_receipt` | **MISSING** |
| `20261229003732` | `extend_public_delivery_tracking_to_all_services` | **MISSING** |
| `20261229003953` | `restrict_merchant_public_tracking_execute_grants` | **MISSING** |
| `20261229004029` | `fix_merchant_parcel_creation_required_phone` | **MISSING** |
| `20261229004038` | `allow_merchant_and_suspended_courier_support_chat` | **MISSING** |
| `20261229004306` | `defer_delivery_tracking_codes_until_management_ack` | **MISSING** |
| `20261229004318` | `add_owner_only_aqdili_customer_cards` | **MISSING** |
| `20261229004407` | `hide_delivery_details_after_courier_decline` | **MISSING** |
| `20261229004809` | `limit_public_merchant_tracking_until_delivery_report` | **MISSING** |
| `20261229004912` | `allow_public_tracking_for_all_merchant_parcel_statuses` | **MISSING** |
| `20261229004939` | `add_authorized_merchant_suspend_and_reactivate` | **MISSING** |
| `20261229005014` | `prevent_unconfirmed_customer_tracking_codes` | **MISSING** |
| `20261229005052` | `restrict_delivery_file_access_to_current_assignments` | **MISSING** |
| `20261229005105` | `hide_order_photos_until_courier_acceptance` | **MISSING** |
| `20261229005107` | `strengthen_merchant_tracking_and_product_delete` | **MISSING** |
| `20261229005139` | `grant_complaint_select_for_rls_protected_storage_policies` | **MISSING** |
| `20261229005149` | `enforce_cash_only_delivery_payments` | **MISSING** |
| `20261229005214` | `index_merchant_delivery_foreign_keys` | **MISSING** |
| `20261229005230` | `stop_public_merchant_tracking_after_delivery_report` | **MISSING** |
| `20261229005827` | `recipient_wilaya_payment_rules` | **MISSING** |
| `20261229005854` | `baridimob_recipient_and_courier_payouts` | **MISSING** |
| `20261229010914` | `finalize_courier_delivery_and_payout_ui_support` | **MISSING** |
| `20261229010949` | `require_aqdili_payment_before_purchase` | **MISSING** |
| `20261229011123` | `preserve_final_delivery_status_and_customer_notifications` | **MISSING** |
| `20261229011200` | `support_sender_payment_and_cash_confirmation` | **MISSING** |
| `20261229011645` | `keep_tracking_until_final_delivery` | **MISSING** |
| `20261229011727` | `enforce_sender_paid_parcels_via_baridimob` | **MISSING** |
| `20261229012009` | `serialize_courier_payouts` | **MISSING** |
| `20261229012018` | `validate_delivery_payer_and_payment_fields` | **MISSING** |
| `20261229012151` | `block_recipient_cash_when_sender_pays` | **MISSING** |
| `20261229012211` | `canonicalize_wilaya_aliases_for_delivery_payments` | **MISSING** |
| `20261229012742` | `restrict_public_baridimob_payment_to_recipient` | **MISSING** |
| `20261229012824` | `enforce_sender_baridimob_for_merchant_parcels` | **MISSING** |
| `20261229020406` | `allow_sender_to_unsend_chat_messages` | **MISSING** |
| `20261229023922` | `nexora_fcm_device_tokens` | **MISSING** |
| `20261229030006` | `add_password_recovery_request_queue` | **MISSING** |
| `20261229031801` | `add_owner_controlled_ad_pricing` | **MISSING** |
| `20261229031831` | `bound_ad_daily_pricing` | **MISSING** |
| `20261229031848` | `grant_authenticated_ad_campaign_access` | **MISSING** |
| `20261229040214` | `require_online_courier_for_owner_assignment` | **MISSING** |
| `20261229040222` | `lock_online_courier_during_assignment` | **MISSING** |
| `20261229040332` | `restrict_courier_self_updates_to_availability` | **MISSING** |
| `20261229040421` | `automatically_offline_stale_delivery_couriers` | **MISSING** |
| `20261229040533` | `require_online_status_to_accept_delivery_assignment` | **MISSING** |
| `20261229040807` | `dispatch_push_for_new_notifications` | **MISSING** |
| `20261229040840` | `enable_pg_net_for_notification_push` | **MISSING** |
| `20261229040905` | `grant_push_dispatch_service_permissions` | **MISSING** |
| `20261229040953` | `send_delivery_assignment_and_status_pushes` | **MISSING** |
| `20261229041551` | `upgrade_marketplace_storefront_and_catalog` | **MISSING** |
| `20261229041658` | `extend_marketplace_admin_store_review` | **MISSING** |
| `20261229144255` | `owner_page_moderation_access` | **MISSING** |
| `20261229144756` | `owner_delivery_complaint_moderation` | **MISSING** |
| `20261229185831` | `harden_public_tracking_code_validation` | **MISSING** |
| `20261229185854` | `validate_public_baridimob_tracking_code` | **MISSING** |
| `20261229190815` | `enforce_verified_nexora_accounts_rls` | **MISSING** |
| `20261229191138` | `guard_security_definer_rpcs_for_unverified_accounts` | **MISSING** |
| `20261229191259` | `require_explicit_nexora_verification_for_authenticated_access` | **MISSING** |
| `20261229211157` | `nexora_phone_signup_rate_limit` | **MISSING** |
| `20261229211256` | `allow_pending_users_own_profile` | **MISSING** |
| `20261229212720` | `allow_public_music_read_before_verification` | **MISSING** |
| `20261229213439` | `nexora_independent_news_feed` | **MISSING** |
| `20261229213600` | `nexora_news_feed_sync_controls` | **MISSING** |
| `20261229213634` | `nexora_news_source_attribution` | **MISSING** |
| `20261229213645` | `nexora_news_source_attribution` | **MISSING** |
| `20261229213800` | `nexora_news_sync_status` | **MISSING** |
| `20261229223456` | `nexora_saved_videos` | **MISSING** |
| `20261229234237` | `fix_external_news_interaction_insert_policy` | **MISSING** |
| `20261229235906` | `allow_authenticated_members_without_missing_verification_flag_to_interact` | **MISSING** |
| `20261229235909` | `create_external_video_interactions` | **MISSING** |
| `20261229235914` | `secure_external_video_interaction_policies` | **MISSING** |
| `20261230000432` | `allow_authenticated_external_content_interactions` | **MISSING** |
| `20261230000819` | `align_post_share_verification_gate` | **MISSING** |
| `20261230014658` | `add_audio_only_live_mode` | **MISSING** |
| `20261230015022` | `live_guest_stage_controls_and_local_mute` | **MISSING** |
| `20261230021009` | `live_viewer_join_requests` | **MISSING** |
| `20261230021103` | `isolate_live_comments_per_session` | **MISSING** |
| `20261230031348` | `add_private_account_visibility` | **MISSING** |
| `20261230031424` | `enforce_private_post_interaction_visibility` | **MISSING** |
| `20261230034757` | `add_owner_member_discovery_control` | **MISSING** |
| `20261230095919` | `add_friend_and_message_privacy_controls` | **MISSING** |
| `20261230095939` | `secure_friend_request_preference_check` | **MISSING** |
| `20261230100101` | `lock_friend_request_receiver_updates_to_status_only` | **MISSING** |
| `20261230100227` | `link_nexora_pages_to_profiles` | **MISSING** |
| `20261230152740` | `nexora_install_and_member_analytics` | **MISSING** |
| `20261230152804` | `harden_nexora_member_notice_trigger` | **MISSING** |
| `20261230152810` | `lock_nexora_analytics_trigger_functions` | **MISSING** |
| `20261230202555` | `allow_customer_delivery_order_payment_sync_and_partial_cleanup` | **MISSING** |
| `20261230202655` | `respect_customer_selected_aqdili_payment_method` | **MISSING** |
| `20261230221018` | `issue_aqdili_tracking_code_on_submission` | **MISSING** |
| `20261230222256` | `owner_final_purchase_invoices_and_customer_read_access` | **MISSING** |
| `20261230222305` | `make_delivery_customer_cards_read_only` | **MISSING** |
| `20261230222453` | `restrict_delivery_rls_verified_gate` | **MISSING** |
| `20261230222626` | `preserve_delivery_workflow_rpc_actions` | **MISSING** |
| `20261230222705` | `owner_only_delivery_order_and_price_edits` | **MISSING** |
| `20261230224646` | `delivery_invoice_after_purchase_guard` | **MISSING** |
| `20261230225507` | `delivery_auto_reassign_after_courier_decline` | **MISSING** |
| `20261230225950` | `delivery_owner_accept_and_auto_courier_dispatch` | **MISSING** |
| `20261230235314` | `courier_assigned_order_safe_preview` | **MISSING** |
| `20261231010852` | `restrict_notification_delete_to_owner` | **MISSING** |
| `20261231015602` | `delivery_owner_final_price_auto_dispatch_no_second_confirmation` | **MISSING** |
| `20261231015645` | `delivery_verified_baridimob_auto_accept_and_dispatch` | **MISSING** |
| `20261231020031` | `courier_purchase_items_capture_for_aqdili_invoices` | **MISSING** |
| `20261231020206` | `require_purchase_entry_before_aqdili_purchased_status` | **MISSING** |
| `20261231020415` | `delivery_price_waits_only_for_baridimob_payment` | **MISSING** |
| `20261231020525` | `require_owner_price_before_baridimob_verification` | **MISSING** |
| `20261231020626` | `validate_courier_purchase_receipt_links` | **MISSING** |
| `20261231023055` | `nexora_delivery_zone_based_kilometer_pricing` | **MISSING** |
| `20261231023203` | `delivery_apply_zone_km_rates_and_order_snapshots` | **MISSING** |
| `20261231024043` | `fix_delivery_payment_methods_and_local_aqdili_quote` | **MISSING** |
| `20261231024209` | `preserve_delivery_payment_verification_and_sync_trigger` | **MISSING** |
| `20261231024408` | `allow_delivery_payment_reference_during_quote_and_public_recipient` | **MISSING** |
| `20261231025125` | `unify_delivery_tracking_code_format` | **MISSING** |
| `20261231025316` | `restore_merchant_nxp_tracking_prefix` | **MISSING** |
| `20261231025424` | `preserve_merchant_tracking_code_on_staff_ack` | **MISSING** |
| `20261231025528` | `support_legacy_aqdili_tracking_codes` | **MISSING** |
| `20261231025640` | `always_issue_aqdili_tracking_code_on_insert` | **MISSING** |
| `20261231030156` | `allow_local_parcel_sender_cash_or_baridimob` | **MISSING** |
| `20261231030609` | `allow_local_merchant_sender_cash_payment` | **MISSING** |
| `20261231031438` | `nexora_social_chat_fk_performance_indexes` | **MISSING** |
| `20261231031615` | `nexora_delivery_core_fk_indexes_v1` | **MISSING** |
| `20261231031637` | `nexora_remaining_fk_indexes_v1` | **MISSING** |
| `20261231031702` | `nexora_rls_auth_initplan_optimization_v1` | **MISSING** |
| `20261231032944` | `limit_story_upload_size` | **MISSING** |
| `20261231113724` | `remove_exact_duplicate_rls_policies` | **MISSING** |
| `20261231114830` | `consolidate_ad_campaign_insert_policy` | **MISSING** |
| `20261231114836` | `optimize_ad_campaign_insert_rls_auth_lookup` | **MISSING** |
| `20261231115820` | `split_delivery_order_owner_rls_permissions` | **MISSING** |
| `20261231115826` | `remove_duplicate_delivery_location_owner_select` | **MISSING** |
| `20261231115947` | `split_delivery_assignment_owner_rls` | **MISSING** |
| `20261231115952` | `consolidate_delivery_assignment_read_access` | **MISSING** |
| `20261231121849` | `consolidate_delivery_courier_location_and_event_select_policies` | **MISSING** |
| `20261231121856` | `consolidate_delivery_courier_update_policy` | **MISSING** |
| `20261231122118` | `consolidate_social_jobs_pages_rls_policies` | **MISSING** |
| `20261231124539` | `prevent_owner_assignment_to_busy_courier` | **MISSING** |
| `20261231131621` | `grant_authenticated_private_presence_schema_usage` | **MISSING** |
| `20261231131659` | `restore_rls_scoped_owner_payout_and_music_access` | **MISSING** |
| `20261231131853` | `restore_owner_notification_insert_access` | **MISSING** |
| `20261231132139` | `atomic_password_recovery_cooldown` | **MISSING** |
| `20261231132423` | `correct_algerian_phone_validation_in_recovery_rpc` | **MISSING** |
| `20261231143049` | `serialize_phone_signup_rate_limits` | **MISSING** |
| `20261231151245` | `owner_private_creator_workspace_and_revenue` | **MISSING** |
| `20261231151519` | `owner_creative_project_version_history` | **MISSING** |
| `20261231151606` | `owner_social_analytics_tracker` | **MISSING** |
| `20261231153657` | `optimize_owner_creator_rls_and_fk_indexes` | `20261231153657_optimize_owner_creator_rls_and_fk_indexes.sql` (name match, version match) |
| `20261231154025` | `add_secure_per_user_ai_chat_quota` | `20261231154025_add_secure_per_user_ai_chat_quota.sql` (name match, version match) |
| `20261231154821` | `nexora_ai_image_daily_quota` | `20261231180000_nexora_ai_image_daily_quota.sql` (name match, version differs) |
| `20261231154942` | `harden_nexora_ai_image_quota` | `20261231181000_harden_nexora_ai_image_quota.sql` (name match, version differs) |
| `20261231155033` | `use_algeria_local_day_for_image_quota` | `20261231182000_use_algeria_local_day_for_image_quota.sql` (name match, version differs) |
| `20261231160100` | `nexora_harden_ai_chat_quota_server_only` | `20261231183000_nexora_harden_ai_chat_quota_server_only.sql` (name match, version differs) |
| `20261231175229` | `nexora_ai_foundation` | **MISSING** |
| `20261231212210` | `profile_sensitive_column_select_lock` | **MISSING** |
| `20261231223317` | `safe_search_discoverable_profiles` | **MISSING** |
| `20261231223333` | `search_private_profiles_safely` | **MISSING** |
| `20261231224946` | `friend_request_notifications_trigger` | **MISSING** |
| `20261231230913` | `mutual_follow_on_friendship` | **MISSING** |
| `20261231235210` | `nexora_ai_evaluation_observability_v1` | **MISSING** |
| `20261231235405` | `nexora_ai_readiness_and_eval_views_v1` | **MISSING** |

## Repository-only migration file

| File version | Name | Live history |
|---|---|---|
| `20261231153000` | `nexora_social_promotion_requests` | No matching name found; determine whether unapplied, superseded, renamed, or otherwise absent before any action. |

## Recovery protocol

1. Preserve this ledger and a read-only catalog snapshot.
2. Search trusted backups, Supabase migration artifacts, local development machines, and prior deployment artifacts for original SQL.
3. Verify each recovered file against live object definitions and dependencies.
4. Build a baseline in an isolated environment and validate application behavior before any provider migration or production changes.
5. Never recreate migration SQL from names alone, replay missing migrations against production, or rewrite the live migration history to make it match Git.
