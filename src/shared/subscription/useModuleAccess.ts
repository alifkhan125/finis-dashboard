import { useCallback, useMemo } from 'react';
import { useAppSelector } from '@/store/hooks';
import { selectAuthToken, selectAuthUser } from '@/store/authSlice';
import { useGetEntitlementsQuery } from '@/store/subscriptionApi';
import type { ModuleKey } from './modules';

/**
 * Central module-access hook. The backend is the source of truth and enforces
 * access; this only drives menus, route guards and dashboard widgets.
 *
 * While the backend runs in shadow mode (enforcement off) nothing is hidden,
 * so turning the feature on is a single server-side switch.
 */
export function useModuleAccess() {
    const token = useAppSelector(selectAuthToken);
    const user = useAppSelector(selectAuthUser);
    const isPlatformAdmin = user?.role === 'super_admin' && !user?.isSwitched;

    const query = useGetEntitlementsQuery(undefined, {
        skip: !token || isPlatformAdmin,
        refetchOnFocus: true,
        refetchOnReconnect: true,
    });
    const ent = query.data;

    const enforced = Boolean(ent?.enforcement) && !ent?.unrestricted && !isPlatformAdmin;

    const hasModule = useCallback(
        (key: ModuleKey | undefined | null) => {
            if (!key) return true;
            if (!enforced || !ent) return true; // loading, error or shadow mode: let the server decide
            return ent.modules.includes(key);
        },
        [enforced, ent],
    );

    return useMemo(
        () => ({
            entitlements: ent,
            isLoading: query.isLoading,
            enforced,
            hasModule,
            refresh: query.refetch,
        }),
        [ent, query.isLoading, enforced, hasModule, query.refetch],
    );
}
