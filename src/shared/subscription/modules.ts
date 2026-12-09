/** Module keys must match the backend `ModuleKey` enum. */
export type ModuleKey =
    | 'scheduling'
    | 'time_tracking'
    | 'geofencing'
    | 'payroll'
    | 'inventory'
    | 'project_management'
    | 'quotation_receipts'
    | 'financial_reports'
    | 'messaging';

export const MODULE_KEYS: ModuleKey[] = [
    'scheduling',
    'time_tracking',
    'geofencing',
    'payroll',
    'inventory',
    'project_management',
    'quotation_receipts',
    'financial_reports',
    'messaging',
];

export const MODULE_LABELS: Record<ModuleKey, string> = {
    scheduling: 'Scheduling',
    time_tracking: 'Time Tracking',
    geofencing: 'Geofencing',
    payroll: 'Payroll',
    inventory: 'Inventory',
    project_management: 'Project Management',
    quotation_receipts: 'Quotation & Receipts',
    financial_reports: 'Financial Reports',
    messaging: 'Messaging',
};

/**
 * Sidebar paths that belong to one module. Paths not listed (dashboard,
 * companies, team, settings, subscription…) are always available.
 */
export const PATH_MODULE: Record<string, ModuleKey> = {
    '/time-tracking': 'time_tracking',
    '/time-tracking/attendance': 'time_tracking',
    '/time-tracking/adjustments': 'time_tracking',
    '/geofencing': 'geofencing',
    '/payroll': 'payroll',
    '/inventory': 'inventory',
    '/quotes': 'quotation_receipts',
    '/quotes-v2': 'quotation_receipts',
    '/expenses': 'quotation_receipts',
    '/reports': 'financial_reports',
    '/chat': 'messaging',
};

export const PACKAGE_TYPE_LABELS: Record<string, string> = {
    single: 'Single module',
    bundle_3: 'Any 3 modules',
    bundle_5: 'Any 5 modules',
    full: 'Full access',
    custom: 'Custom (pay per module)',
};

export const MODULE_ERROR_CODES = [
    'MODULE_NOT_SUBSCRIBED',
    'SUBSCRIPTION_REQUIRED',
    'SUBSCRIPTION_EXPIRED',
    'SUBSCRIPTION_SUSPENDED',
] as const;
