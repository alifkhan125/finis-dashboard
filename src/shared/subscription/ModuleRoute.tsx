import type { ReactNode } from 'react';
import type { ModuleKey } from './modules';
import { useModuleAccess } from './useModuleAccess';
import { SubscriptionRequired } from './SubscriptionRequired';

/** Route guard: renders the page only if the company subscribed to `module`. */
export function ModuleRoute({ module, children }: { module: ModuleKey; children: ReactNode }) {
    const { hasModule } = useModuleAccess();
    if (!hasModule(module)) return <SubscriptionRequired module={module} />;
    return <>{children}</>;
}
