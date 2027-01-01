# NEXORA owner cross-platform campaign analytics contract

Status: **contract and validator only**. This is not a deployed campaign connector, ad buyer, scheduler, or dashboard.

## Purpose
Define a safe, normalized evidence contract for owner-only campaign reporting across connected social platforms. Platform coverage is capability-based: a platform is reportable only after its official integration, account connection, scopes, and metric mapping have been verified. No metric may be fabricated or inferred from another metric.

## Data rules
- Every snapshot is tied to a campaign, platform, connected account, capture time, and source.
- External metrics must originate from an official platform API and identify the platform metric name. NEXORA first-party events must be labeled separately.
- Each metric is either `available`, `not_supported`, `permission_missing`, or `not_connected`. A numeric value is required only for `available`; all other states must omit it.
- Missing metrics are displayed as unavailable, never as zero.
- Spend and cost-per-result are only reportable from verified billing/spend data; estimates must be explicitly marked as estimates by a future presentation layer.
- Cross-platform comparisons must retain the platform and source for every value and compare only equivalent metric definitions and time windows.
- Paid publishing, boosting, or spend requires a separate explicit owner approval. This validator blocks those actions unless the approval flag is true.
- Owner authorization must be established server-side. Client booleans are not an authorization mechanism; the contract field is only a test fixture.

## Current non-goals
No OAuth credentials, token storage, API calls, scheduled sync, campaign creation, spend, publishing, dashboard UI, alerting, or production deployment are included. Platform API eligibility and scopes must be verified against current official documentation before implementing each connector.

## Validate locally
```bash
python -m unittest discover -s campaign-analytics/tests -v
python -m py_compile campaign-analytics/validate_snapshot.py
```
