import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { config } from '@/config/env';
import type { ModuleKey } from '@/shared/subscription/modules';

export type SubscriptionState = 'active' | 'trial' | 'expired' | 'suspended' | 'cancelled' | 'none';

export interface Entitlements {
    tenantId: string | null;
    unrestricted: boolean;
    state: SubscriptionState;
    isActive: boolean;
    plan: {
        id: string;
        name: string;
        packageType: string;
        moduleSelection: string;
        moduleCount: number | null;
    } | null;
    planInterval: string | null;
    currentPeriodEnd: string | null;
    modules: ModuleKey[];
    pendingRemoval: ModuleKey[];
    users: { included: number | null; extra: number; limit: number | null; used: number };
    enforcement: boolean;
}

export interface CatalogModule {
    id: string;
    key: ModuleKey;
    name: string;
    description: string | null;
    priceMonthly: number;
    priceYearly: number | null;
    isActive: boolean;
    sortOrder: number;
    tenantCount?: number;
    planCount?: number;
}

export interface QuoteLine {
    kind: 'base' | 'module' | 'extra_users';
    label: string;
    moduleKey?: ModuleKey;
    unitAmount: number;
    quantity: number;
    amount: number;
}

export interface PackageQuote {
    planId: string;
    planName: string;
    interval: 'monthly' | 'yearly';
    moduleKeys: ModuleKey[];
    extraUsers: number;
    includedUsers: number | null;
    userLimit: number | null;
    lines: QuoteLine[];
    total: number;
}

export interface SelectionInput {
    planId?: string;
    interval?: 'monthly' | 'yearly';
    moduleKeys?: ModuleKey[];
    extraUsers?: number;
}

export interface ChangePreview {
    current: { planId: string; interval: string; moduleKeys: ModuleKey[]; extraUsers: number; amount: number };
    target: PackageQuote;
    addedModules: ModuleKey[];
    removedModules: ModuleKey[];
    timing: 'immediate' | 'period_end';
    effectiveAt: string | null;
    dueNow: number | null;
}

const unwrap = <T,>(response: any): T => (response?.data ?? response) as T;

export const subscriptionApi = createApi({
    reducerPath: 'subscriptionApi',
    baseQuery: fetchBaseQuery({
        baseUrl: config.apiBaseUrl,
        prepareHeaders: (headers) => {
            const token = localStorage.getItem('auth_token');
            if (token) headers.set('Authorization', `Bearer ${token}`);
            return headers;
        },
    }),
    tagTypes: ['Entitlements', 'Modules', 'Tenant'],
    endpoints: (builder) => ({
        getEntitlements: builder.query<Entitlements, void>({
            query: () => '/me/entitlements',
            transformResponse: (r: any) => unwrap<Entitlements>(r),
            providesTags: ['Entitlements'],
        }),
        getPublicModules: builder.query<CatalogModule[], void>({
            query: () => '/public/modules',
            transformResponse: (r: any) => unwrap<{ modules: CatalogModule[] }>(r)?.modules ?? [],
            providesTags: ['Modules'],
        }),
        getAllModules: builder.query<CatalogModule[], void>({
            query: () => '/super-admin/modules',
            transformResponse: (r: any) => unwrap<{ modules: CatalogModule[] }>(r)?.modules ?? [],
            providesTags: ['Modules'],
        }),
        updateModule: builder.mutation<CatalogModule, { id: string } & Partial<CatalogModule>>({
            query: ({ id, ...body }) => ({ url: `/super-admin/modules/${id}`, method: 'PUT', body }),
            invalidatesTags: ['Modules', 'Entitlements'],
        }),
        setModuleStatus: builder.mutation<CatalogModule, { id: string; isActive: boolean }>({
            query: ({ id, isActive }) => ({
                url: `/super-admin/modules/${id}/status`,
                method: 'PATCH',
                body: { isActive },
            }),
            invalidatesTags: ['Modules', 'Entitlements'],
        }),
        quote: builder.mutation<PackageQuote, Required<Pick<SelectionInput, 'planId' | 'interval'>> & SelectionInput>({
            query: (body) => ({ url: '/subscription/quote', method: 'POST', body }),
            transformResponse: (r: any) => unwrap<PackageQuote>(r),
        }),
        previewChange: builder.mutation<ChangePreview, SelectionInput>({
            query: (body) => ({ url: '/admin/subscription/change/preview', method: 'POST', body }),
            transformResponse: (r: any) => unwrap<ChangePreview>(r),
        }),
        applyChange: builder.mutation<unknown, SelectionInput>({
            query: (body) => ({ url: '/admin/subscription/change', method: 'POST', body }),
            invalidatesTags: ['Entitlements'],
        }),
        cancelSubscription: builder.mutation<unknown, void>({
            query: () => ({ url: '/admin/subscription/cancel', method: 'POST' }),
            invalidatesTags: ['Entitlements'],
        }),
        renewSubscription: builder.mutation<
            { requiresCheckout: boolean; planId?: string; interval?: 'monthly' | 'yearly'; moduleKeys?: ModuleKey[]; extraUsers?: number },
            void
        >({
            query: () => ({ url: '/admin/subscription/renew', method: 'POST' }),
            transformResponse: (r: any) => unwrap(r),
            invalidatesTags: ['Entitlements'],
        }),
        setTenantModule: builder.mutation<unknown, { tenantId: string; key: ModuleKey; enabled: boolean }>({
            query: ({ tenantId, key, enabled }) => ({
                url: `/super-admin/subscriptions/tenants/${tenantId}/modules/${key}`,
                method: 'PATCH',
                body: { enabled },
            }),
            invalidatesTags: ['Tenant', 'Entitlements'],
        }),
        setTenantExtraUsers: builder.mutation<unknown, { tenantId: string; extraUsers: number }>({
            query: ({ tenantId, extraUsers }) => ({
                url: `/super-admin/subscriptions/tenants/${tenantId}/extra-users`,
                method: 'PATCH',
                body: { extraUsers },
            }),
            invalidatesTags: ['Tenant', 'Entitlements'],
        }),
        getDashboardWidgets: builder.query<{ modules: ModuleKey[]; widgets: Record<string, any> }, void>({
            query: () => '/admin/dashboard/widgets',
            transformResponse: (r: any) => unwrap(r),
            providesTags: ['Entitlements'],
        }),
    }),
});

export const {
    useGetEntitlementsQuery,
    useGetPublicModulesQuery,
    useGetAllModulesQuery,
    useUpdateModuleMutation,
    useSetModuleStatusMutation,
    useQuoteMutation,
    usePreviewChangeMutation,
    useApplyChangeMutation,
    useCancelSubscriptionMutation,
    useRenewSubscriptionMutation,
    useSetTenantModuleMutation,
    useSetTenantExtraUsersMutation,
    useGetDashboardWidgetsQuery,
} = subscriptionApi;
