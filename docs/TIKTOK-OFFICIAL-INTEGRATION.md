# TikTok official integration for NEXORA

Status: implementation/application preparation only. No TikTok developer account, app approval, advertiser authorization, OAuth connection, campaign, or live posting is claimed.

## Two different TikTok products — do not confuse them

### A. Organic publishing and account connection

Use TikTok for Developers Login Kit + Content Posting API when a customer wants NEXORA to prepare and publish content to the customer's own TikTok profile with that customer's explicit authorization.

Supported flow:
1. Customer selects Connect TikTok in NEXORA.
2. NEXORA redirects to TikTok's official authorization screen (OAuth); never ask for or store the customer's TikTok password.
3. Customer grants only the requested scopes.
4. NEXORA stores access/refresh tokens encrypted server-side, linked to that customer and the TikTok open ID; never expose tokens to the browser or logs.
5. Before a Direct Post, NEXORA calls Query Creator Info and displays the creator's allowed privacy options and interaction settings for the customer's confirmation.
6. NEXORA initializes the post, uploads media using an approved transfer method, tracks the publish ID/status, and records the outcome.
7. If Direct Post is not approved or unavailable, use Upload as Draft and let the customer finish publishing inside TikTok.

Important limitations:
- The app must be registered in TikTok for Developers, have Content Posting API enabled, and receive approval for the required scopes (video.publish for Direct Post or video.upload for drafts).
- Each customer must authorize NEXORA. Authorization to publish is not authorization to run paid ads or manage an ad account.
- Until the app passes TikTok's Content Posting API audit, Direct Posts are restricted to private viewing. Public posting must not be advertised as available before audit approval.
- Respect per-user and per-app publishing caps, creator-selected privacy settings, media constraints, and TikTok's content-sharing guidelines.
- TikTok's Content Sharing Guidelines prohibit adding unwanted app branding, watermarks, logos, links, or promotional text to media shared through this integration. Therefore, the TikTok export profile must omit the NEXORA watermark from the media file where the guideline applies. NEXORA branding can remain in its own UI and customer-facing service materials. Do not override TikTok's rule to satisfy a generic watermark requirement.

Official docs:
- https://developers.tiktok.com/docs/en/content-posting-api-overview
- https://developers.tiktok.com/docs/en/content-posting-api-get-started
- https://developers.tiktok.com/docs/en/content-sharing-guidelines
- https://developers.tiktok.com/docs/en/getting-started-create-an-app

### B. Paid advertising campaign management

Use TikTok for Business Developers / Marketing API only for customer-authorized advertiser accounts and approved Marketing API scopes. This is a separate integration from Content Posting API.

Expected process:
1. Create a TikTok for Business developer account.
2. Register NEXORA as a developer. TikTok's current registration guide says the communication email must be a verified company-domain email and the website must be a company website; personal/temporary email and personal websites are not accepted for this developer registration path.
3. Submit accurate company and product details for review.
4. After the developer profile is approved, create a descriptive NEXORA developer app and request only the scopes needed for the actual use case.
5. Complete any required Accounts API access application if requesting TikTok Accounts permissions.
6. Implement official advertiser authorization/OAuth and obtain each customer's explicit authorization for their advertiser account.
7. Integrate only the approved Marketing API endpoints. Fetch advertiser account/campaign information, prepare a campaign draft, display platform media budget separately from NEXORA service fees, and require the customer's explicit approval before any launch or spend.
8. Reconcile platform-reported delivery, spend, and results. Never guarantee a fixed number of views/followers.

No paid campaign may launch unless all are true:
- TikTok has approved the app and relevant API scopes;
- the advertiser account is authorized and eligible;
- the customer has approved the exact creative, audience, schedule, platform budget, and NEXORA service fee;
- a trusted payment/authorization check has passed;
- server-side campaign launch authorization is explicitly true.

NEXORA must never claim that its own developer registration grants a right to promote any arbitrary TikTok profile. Account ownership/advertiser authorization and TikTok's product policies remain mandatory.

Official docs:
- https://business-api.tiktok.com/portal/docs/create-a-tiktok-for-business-account
- https://business-api.tiktok.com/portal/docs/register-as-a-developer/v2.0
- https://business-api.tiktok.com/portal/docs/get-started-guide/v1.3
- https://business-api.tiktok.com/portal/docs/create-a-developer-app/v1.3

## Application information to prepare

Before submitting, NEXORA needs truthful, consistent details:
- Legal company name and company registration details, if applicable.
- Company website and verified email address on that company domain.
- Developer contact name and company communication email.
- Primary developer location (where the development team is based).
- Accurate explanation of the product: customer-authorized social publishing and/or advertiser-authorized campaign management.
- Privacy policy, terms of service, data retention/deletion process, security contact, and OAuth redirect URLs hosted on a domain NEXORA controls.
- A demo video showing the complete end-to-end customer authorization and feature flow before app review.

Do not invent company credentials, business registration numbers, domain ownership, customer authorizations, or platform approval. If NEXORA does not yet have a verified company-domain email and company website suitable for the developer application, stop at preparation and resolve those prerequisites first.

## Implementation gates in NEXORA

- [ ] TikTok Developer app registered and approved.
- [ ] Content Posting API product and required scopes approved.
- [ ] OAuth state/PKCE, callback validation, encrypted token storage, refresh/revocation, tenant isolation and audit logs implemented.
- [ ] Creator Info and Direct Post/Draft flow implemented and tested with the owner's own account.
- [ ] Content Posting API audit passed before public Direct Post is enabled.
- [ ] Marketing API developer access and relevant scopes approved (separate from Content Posting).
- [ ] Advertiser authorization and customer consent implemented.
- [ ] Campaign draft, budget separation, explicit customer approval, trusted payment verification, launch/stop and reporting tested.
- [ ] Real end-to-end tests completed without spending money until a separately approved test budget exists.

Until these gates pass, TikTok integration status must remain not connected / not approved, and NEXORA must not present paid TikTok promotion as available.
