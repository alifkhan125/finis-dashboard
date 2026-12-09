import { Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/ui/Button';
import { useAppSelector } from '@/store/hooks';
import { selectAuthUser } from '@/store/authSlice';
import { MODULE_LABELS, type ModuleKey } from './modules';
import { useModuleAccess } from './useModuleAccess';

interface Props {
    module?: ModuleKey;
}

/** Shown in place of a page whose module is not part of the subscription. */
export function SubscriptionRequired({ module }: Props) {
    const navigate = useNavigate();
    const user = useAppSelector(selectAuthUser);
    const { entitlements } = useModuleAccess();
    const isAdmin = user?.role === 'admin';
    const expired = entitlements && !entitlements.isActive;
    const label = module ? MODULE_LABELS[module] : 'This feature';

    return (
        <div className="flex min-h-[60vh] items-center justify-center">
            <div className="max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                    <Lock className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold text-gray-900">
                    {expired ? 'Subscription inactive' : `${label} is not in your plan`}
                </h2>
                <p className="mt-2 text-sm text-gray-500">
                    {expired
                        ? 'Your subscription has expired or is inactive. Renew it to continue. Your data is safe and will be available again.'
                        : `Add the ${label} module to your subscription to use this page. Your existing data is kept.`}
                </p>
                <div className="mt-6">
                    {isAdmin ? (
                        <Button onClick={() => navigate('/subscription-plans')}>
                            {expired ? 'Renew subscription' : 'Upgrade subscription'}
                        </Button>
                    ) : (
                        <p className="text-sm font-medium text-gray-700">
                            Please contact your company administrator.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
