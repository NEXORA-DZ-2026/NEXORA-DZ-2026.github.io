'use strict';

// Owner-only natural-language query planner. It never accesses a database directly.
// A trusted server adapter must enforce owner identity and provide read-only module data.

const MODULES = Object.freeze({
  aqdili: Object.freeze({
    label: 'اقضيلي',
    aliases: ['اقضيلي', 'اقضلي', 'قضيلي', 'aqdili', 'aqdili orders'],
    allowedFields: ['id', 'orderNumber', 'status', 'createdAt', 'updatedAt', 'category', 'total', 'currency', 'paymentStatus', 'deliveryStatus'],
  }),
  delivery: Object.freeze({
    label: 'التوصيل',
    aliases: ['التوصيل', 'الطرد', 'الطرود', 'delivery', 'parcel'],
    allowedFields: ['id', 'orderNumber', 'status', 'createdAt', 'updatedAt', 'distanceKm', 'total', 'currency', 'paymentStatus', 'deliveryStatus'],
  }),
  stores: Object.freeze({
    label: 'المتاجر',
    aliases: ['المتاجر', 'المتجر', 'المنتجات', 'stores', 'store'],
    allowedFields: ['id', 'name', 'status', 'createdAt', 'category', 'price', 'currency', 'stock'],
  }),
  jobs: Object.freeze({
    label: 'الوظائف',
    aliases: ['الوظائف', 'عمل', 'وظائف', 'jobs', 'job'],
    allowedFields: ['id', 'title', 'status', 'createdAt', 'category', 'type'],
  }),
});

const STATUS_LABELS = Object.freeze({
  new: 'جديد', under_review: 'قيد المراجعة', accepted: 'مقبول', assigned: 'تم تعيين مندوب',
  picked_up: 'تم الاستلام', in_transit: 'في الطريق', delivery_reported: 'تم التبليغ بالتسليم',
  delivered: 'تم التسليم', refused: 'مرفوض من المستلم', returned: 'مرتجع',
  rejected: 'مرفوض', cancelled: 'ملغى', pending: 'قيد الانتظار', paid: 'مدفوع', unpaid: 'غير مدفوع',
});

function normalizeArabic(value) {
  return String(value || '').toLowerCase().normalize('NFKC')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/[؟?!.,،]/g, ' ').replace(/\\s+/g, ' ').trim();
}

function resolveModule(query) {
  const q = normalizeArabic(query);
  for (const [key, config] of Object.entries(MODULES)) {
    if (config.aliases.some(alias => q.includes(normalizeArabic(alias)))) return key;
  }
  return null;
}

function planOwnerQuery(query) {
  if (typeof query !== 'string' || !query.trim()) throw new TypeError('query_required');
  const musicPlan = require('./music-library').planMusicLibraryCommand(query);
  if (musicPlan.supported) return Object.freeze({
    supported: true, module: 'music_library', operation: 'upload',
    readOnly: false, ownerOnly: true, destination: 'music-library',
  });
  const moduleKey = resolveModule(query);
  if (!moduleKey) return Object.freeze({ supported: false, reason: 'module_not_recognized', readOnly: true });
  const q = normalizeArabic(query);
  const asksCount = /كم|عدد|احصاء|احصائيات|count|how many|total/.test(q);
  const asksDetails = /تفاصيل|ملف|قائمه|اعرض|اظهر|كل|details|list|show/.test(q);
  return Object.freeze({
    supported: true,
    module: moduleKey,
    operation: asksDetails ? 'list' : asksCount ? 'count' : 'summary',
    readOnly: true,
    allowedFields: MODULES[moduleKey].allowedFields,
  });
}

function sanitizeRecord(record, allowedFields) {
  const out = {};
  for (const field of allowedFields) {
    if (record && Object.prototype.hasOwnProperty.call(record, field)) {
      const value = record[field];
      out[field] = field.toLowerCase().includes('status') && typeof value === 'string'
        ? (STATUS_LABELS[value] || value) : value;
    }
  }
  return out;
}

async function executeOwnerQuery({ actor, query, readModule, limit = 100, musicSource, addToLibrary } = {}) {
  if (!actor || actor.role !== 'owner' || actor.authenticated !== true) {
    return Object.freeze({ ok: false, error: 'owner_only', readOnly: true });
  }
  const plan = planOwnerQuery(query);
  if (!plan.supported) return Object.freeze({ ok: false, error: plan.reason, readOnly: true });
  if (plan.module === 'music_library') {
    return require('./music-library').executeMusicLibraryCommand({
      actor, query, source: musicSource, addToLibrary,
    });
  }
  if (typeof readModule !== 'function') throw new TypeError('readModule_adapter_required');
  const safeLimit = Math.max(1, Math.min(Number.isInteger(limit) ? limit : 100, 500));
  // Adapter contract: read-only fetch of the selected module; no SQL or table name comes from the user.
  const response = await readModule({ module: plan.module, limit: safeLimit, readOnly: true });
  if (!response || response.readOnly !== true || !Array.isArray(response.records)) {
    return Object.freeze({ ok: false, error: 'invalid_read_adapter_response', readOnly: true });
  }
  const records = response.records.map(record => sanitizeRecord(record, plan.allowedFields));
  const countsByStatus = {};
  for (const record of response.records) {
    const status = String(record.status || 'unknown');
    countsByStatus[STATUS_LABELS[status] || status] = (countsByStatus[STATUS_LABELS[status] || status] || 0) + 1;
  }
  const base = {
    ok: true, module: plan.module, moduleLabel: MODULES[plan.module].label,
    operation: plan.operation, total: Number.isInteger(response.total) ? response.total : records.length,
    countsByStatus, readOnly: true, source: response.source || 'configured_read_adapter',
    truncated: records.length < (Number.isInteger(response.total) ? response.total : records.length),
  };
  if (plan.operation === 'list' || plan.operation === 'summary') base.records = records;
  return Object.freeze(base);
}

module.exports = { MODULES, normalizeArabic, resolveModule, planOwnerQuery, executeOwnerQuery };
