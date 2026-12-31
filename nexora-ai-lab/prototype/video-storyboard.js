'use strict';

// Deterministic storyboard planner. Rendering/capture is intentionally a later phase.
const SAFE_STATUSES = new Set(['passed', 'verified', 'implemented_and_tested']);

function buildVideoStoryboard({ inventory, title = 'NEXORA — منصة واحدة لخدمات متعددة', language = 'ar', includeUnverifiedAsPlanned = false } = {}) {
  if (!Array.isArray(inventory)) throw new TypeError('inventory must be an array.');
  const scenes = [
    { id: 'brand-open', kind: 'brand', title: 'التعريف بمنصة NEXORA', narration: 'مرحباً بكم في NEXORA، منصة تجمع التواصل والخدمات في مكان واحد.', durationSeconds: 6, featureId: 'platform.brand', route: '/', factualStatus: 'planned_not_captured' },
    { id: 'app-launch', kind: 'app', title: 'فتح التطبيق', narration: 'نبدأ بفتح تطبيق NEXORA والتعرف على واجهته الرئيسية.', durationSeconds: 5, featureId: 'platform.launch', route: '/', factualStatus: 'planned_not_captured' },
    { id: 'demo-sign-in', kind: 'account', title: 'التسجيل والدخول التجريبي', narration: 'نتعرف على خطوات إنشاء حساب تجريبي وتسجيل الدخول، دون عرض أي كلمة مرور أو رمز تحقق.', durationSeconds: 8, featureId: 'account.demo-auth', route: '/login', factualStatus: 'demo_flow_only', privacy: 'credentials_and_otp_never_recorded' },
    { id: 'home-overview', kind: 'navigation', title: 'الصفحة الرئيسية', narration: 'من الصفحة الرئيسية يمكن الوصول بسهولة إلى أقسام المنصة.', durationSeconds: 7, featureId: 'platform.home', route: '/', factualStatus: 'planned_not_captured' },
  ];
  const seen = new Set();
  for (const item of inventory) {
    if (!item || !item.id || !item.title || !item.route) continue;
    if (seen.has(String(item.id))) throw new Error('duplicate_feature_id:' + item.id);
    seen.add(String(item.id));
    const verified = SAFE_STATUSES.has(item.status);
    if (!verified && !includeUnverifiedAsPlanned) continue;
    scenes.push({
      id: 'feature-' + String(item.id).replace(/[^a-zA-Z0-9_-]/g, '-'),
      kind: 'feature',
      title: String(item.title),
      narration: verified
        ? String(item.description || ('نستعرض قسم ' + item.title + ' وطريقة استخدامه.'))
        : ('هذا القسم ضمن خطة التطوير ولم يتم التحقق من جاهزيته بعد: ' + item.title + '.'),
      durationSeconds: Math.max(5, Math.min(18, Number(item.durationSeconds) || 9)),
      featureId: String(item.id),
      route: String(item.route),
      factualStatus: verified ? 'verified' : 'planned_not_verified',
      coverAssetRef: item.coverAssetRef ? String(item.coverAssetRef) : null,
    });
  }
  scenes.push(
    { id: 'safe-sign-out', kind: 'account', title: 'تسجيل الخروج', narration: 'وفي النهاية، نتعرف على طريقة تسجيل الخروج بأمان.', durationSeconds: 5, featureId: 'account.sign-out', route: '/settings', factualStatus: 'demo_flow_only', privacy: 'session_invalidated_no_secrets_shown' },
    { id: 'brand-close', kind: 'closing', title: 'NEXORA — كل ما تحتاجه في مكان واحد', narration: 'NEXORA، تواصل وشارك واكتشف.', durationSeconds: 6, featureId: 'platform.brand', route: '/', factualStatus: 'planned_not_captured' }
  );
  const totalSeconds = scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  return Object.freeze({
    schemaVersion: 1,
    title,
    language,
    status: 'storyboard_only_not_rendered',
    aspectRatios: ['16:9', '9:16'],
    targetResolution: '1080p_if_local_hardware_supports',
    totalSeconds,
    scenes,
    privacyRules: ['Synthetic demo account and synthetic data only.', 'Never capture passwords, OTPs, tokens, private messages, real customer records, phone numbers, or addresses.'],
    approvalRequired: ['storyboard', 'preview', 'final_export'],
  });
}

module.exports = { buildVideoStoryboard };
