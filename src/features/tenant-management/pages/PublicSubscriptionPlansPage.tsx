import { useEffect, useState, useCallback } from 'react';
import { Check, ShieldCheck, Rocket, Building2, CreditCard } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Badge } from '@/shared/components/ui/Badge';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { selectAuthToken, selectAuthUser } from '@/store/authSlice';
import { useAppSelector } from '@/store/hooks';
import {
  getMySubscription,
  getPublicPlans,
  type PublicModuleApi,
  type SubscriptionPlanApi,
} from '../services/subscriptionApi';
import { StripePaymentModal } from '../components/StripePaymentModal';
import { PackageConfigurator, type PackageSelection } from '../components/PackageConfigurator';
import { MODULE_LABELS, PACKAGE_TYPE_LABELS, type ModuleKey } from '@/shared/subscription/modules';
import { useModuleAccess } from '@/shared/subscription/useModuleAccess';
import { useCancelSubscriptionMutation, useRenewSubscriptionMutation } from '@/store/subscriptionApi';

function packageText(plan: SubscriptionPlanApi) {
  const type = plan.packageType ?? 'full';
  if (type === 'full') return 'All modules included';
  const keys = (plan.moduleKeys ?? []) as ModuleKey[];
  if (plan.moduleSelection === 'fixed') return keys.map((k) => MODULE_LABELS[k] ?? k).join(', ');
  if (type === 'custom') return 'Pick the modules you need';
  return `Choose any ${plan.moduleCount ?? (type === 'single' ? 1 : type === 'bundle_3' ? 3 : 5)} module(s)`;
}

function featureText(plan: SubscriptionPlanApi) {
  const users = plan.includedUsers ?? plan.maxUsers;
  return [
    `${PACKAGE_TYPE_LABELS[plan.packageType ?? 'full'] ?? 'Package'}: ${packageText(plan)}`,
    plan.maxCompanies === null || plan.maxCompanies === undefined ? 'Unlimited companies' : `Up to ${plan.maxCompanies} companies`,
    plan.maxProjects === null || plan.maxProjects === undefined ? 'Unlimited projects' : `Up to ${plan.maxProjects} projects`,
    users === null || users === undefined ? 'Unlimited users' : `${users} users included`,
    ...(plan.extraUserPriceMonthly != null ? [`Extra users: $${plan.extraUserPriceMonthly}/user/month`] : []),
  ];
}

interface PublicSubscriptionPlansPageProps {
  isDashboardView?: boolean;
}

interface AdminSubscriptionStatus {
  tenantId: string | null;
  plan: {
    id: string;
    name: string;
    priceMonthly?: number | null;
    priceYearly?: number | null;
    visibility?: 'public' | 'private';
    maxCompanies?: number | null;
    maxProjects?: number | null;
    maxUsers?: number | null;
    hasGeofencing?: boolean;
    hasAdvancedReporting?: boolean;
    hasCustomReporting?: boolean;
    hasWhiteLabel?: boolean;
    supportLevel?: string | null;
  } | null;
  subscriptionStatus: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  planInterval?: string | null;
  isActive: boolean;
  isExpired: boolean;
}

export function PublicSubscriptionPlansPage({ isDashboardView = false }: PublicSubscriptionPlansPageProps = {}) {
  const authToken = useAppSelector(selectAuthToken);
  const authUser = useAppSelector(selectAuthUser);
  const isSuperAdmin = authUser?.role === 'super_admin';
  const [plans, setPlans] = useState<SubscriptionPlanApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [subscriptionStatus, setSubscriptionStatus] = useState<AdminSubscriptionStatus | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanApi | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [email, setEmail] = useState('');
  const [modules, setModules] = useState<PublicModuleApi[]>([]);
  const [configOpen, setConfigOpen] = useState(false);
  const [configMode, setConfigMode] = useState<'purchase' | 'change'>('purchase');
  const [selection, setSelection] = useState<PackageSelection | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const { entitlements, refresh: refreshEntitlements } = useModuleAccess();
  const [cancelSubscription, { isLoading: cancelling }] = useCancelSubscriptionMutation();
  const [renewSubscription, { isLoading: renewing }] = useRenewSubscriptionMutation();
  const isCompanyAdmin = authUser?.role === 'admin';

  const applyStatus = (status: Omit<AdminSubscriptionStatus, 'isActive'> & { isActive?: boolean }) => {
    const isActive = status.isActive ?? (status.subscriptionStatus === 'active' && !status.isExpired);
    setSubscriptionStatus({ ...status, isActive });
  };

  const loadStatus = useCallback(async () => {
    if (!authToken) return;
    try {
      // This endpoint supports both admin and super_admin and returns the
      // currently authenticated user's tenant, avoiding cross-controller URL
      // composition and preventing another tenant's plan from being shown.
      const response = await getMySubscription(authToken);
      const responseData = response?.data as unknown as AdminSubscriptionStatus & { data?: AdminSubscriptionStatus };
      const status = responseData?.data ?? responseData ?? response;
      if (status?.tenantId !== undefined) applyStatus(status);
    } catch {
      // ignore status fetch failure
    }
  }, [authToken, isSuperAdmin]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const response = await getPublicPlans();
        setPlans(response.data.plans.filter((plan) => plan.isActive !== false));
        setModules(response.data.modules ?? []);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  // Derive the cards from both responses so a later public-plan response cannot
  // overwrite an active private plan that was loaded with the subscription.
  const currentPlan = subscriptionStatus?.isActive ? subscriptionStatus.plan : null;
  const displayedPlans = currentPlan && !plans.some((plan) => plan.id === currentPlan.id)
    ? [...plans, currentPlan as SubscriptionPlanApi]
    : plans;

  const hasActiveSubscription = Boolean(
    !isSuperAdmin && subscriptionStatus?.subscriptionStatus === 'active' && !subscriptionStatus.isExpired,
  );

  const refreshAll = () => {
    void loadStatus();
    void refreshEntitlements();
  };

  /** Purchase (new subscription) or change (upgrade/downgrade the active one). */
  const openBuyModal = (plan: SubscriptionPlanApi, nextInterval: 'monthly' | 'yearly') => {
    if (hasActiveSubscription && !isCompanyAdmin) return;
    setSelectedPlan(plan);
    setInterval(nextInterval);
    setEmail(authUser?.email || '');
    setConfigMode(hasActiveSubscription ? 'change' : 'purchase');
    setConfigOpen(true);
  };

  const handleCancel = async () => {
    if (!window.confirm('Cancel at the end of the current period? Your data is kept.')) return;
    try {
      await cancelSubscription().unwrap();
      setActionMessage('Your subscription will end at the close of the current period.');
      refreshAll();
    } catch (e: any) {
      setActionMessage(e?.data?.message ?? 'Unable to cancel subscription');
    }
  };

  const handleRenew = async () => {
    try {
      const result = await renewSubscription().unwrap();
      if (result?.requiresCheckout) {
        const plan = plans.find((p) => p.id === result.planId) ?? null;
        if (plan) {
          setSelectedPlan(plan);
          setInterval(result.interval ?? 'monthly');
          setSelection({
            plan,
            interval: result.interval ?? 'monthly',
            moduleKeys: result.moduleKeys ?? [],
            extraUsers: result.extraUsers ?? 0,
            quote: null,
          });
          setConfigMode('purchase');
          setConfigOpen(true);
        } else {
          setActionMessage('Please choose a plan below to renew.');
        }
      } else {
        setActionMessage('Subscription renewed.');
        refreshAll();
      }
    } catch (e: any) {
      setActionMessage(e?.data?.message ?? 'Unable to renew subscription');
    }
  };

  return (
    <div className={isDashboardView ? "space-y-6 pb-12" : "min-h-screen bg-[radial-gradient(circle_at_top,_rgba(29,79,109,0.14),_transparent_28%),linear-gradient(180deg,_#f8fbfe_0%,_#eef4f8_100%)] text-gray-900"}>
      <div className={isDashboardView ? "space-y-6" : "mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8"}>
        {isDashboardView ? (
          <PageHeader
            title="My Subscription"
            description="Choose a subscription plan to activate and manage your workspace"
            icon={CreditCard}
          />
        ) : (
          <header className="rounded-[24px] border border-white/60 bg-white/80 px-5 py-4 shadow-[0_18px_60px_-28px_rgba(15,23,42,0.22)] backdrop-blur">
            <h1 className="text-2xl font-black tracking-tight text-gray-900 sm:text-3xl">Subscription Plans</h1>
          </header>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[300px] space-y-4">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#1D4F6D] border-t-transparent" />
            <p className="text-sm font-medium text-gray-500">Loading plans...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {subscriptionStatus?.isActive && subscriptionStatus?.plan && (
              <div className="rounded-[24px] border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-emerald-50/40 to-white p-6 shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-900/10 shrink-0">
                      <ShieldCheck className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-xl font-black text-gray-900">{subscriptionStatus.plan.name} Plan</h3>
                          <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider font-bold">
                          Current Plan
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 font-medium mt-1">
                        Billed {subscriptionStatus.planInterval || 'monthly'} • Next renewal:{' '}
                        <span className="font-semibold text-gray-700">
                          {subscriptionStatus.currentPeriodEnd
                            ? new Date(subscriptionStatus.currentPeriodEnd).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                            : 'Active'}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-2xl font-black text-gray-900">
                        ${subscriptionStatus.planInterval === 'yearly' ? subscriptionStatus.plan.priceYearly : subscriptionStatus.plan.priceMonthly}
                      </span>
                      <span className="text-xs font-semibold text-gray-400 block">
                        /{subscriptionStatus.planInterval === 'yearly' ? 'year' : 'month'}
                      </span>
                    </div>
                  </div>
                </div>
                {entitlements && (
                  <div className="mt-4 space-y-3 border-t border-emerald-100 pt-4">
                    <div className="flex flex-wrap gap-2">
                      {entitlements.modules.map((k) => (
                        <span
                          key={k}
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            entitlements.pendingRemoval.includes(k)
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                          title={entitlements.pendingRemoval.includes(k) ? 'Ends with the current period' : undefined}
                        >
                          {MODULE_LABELS[k] ?? k}
                          {entitlements.pendingRemoval.includes(k) ? ' (ending)' : ''}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-gray-600">
                        Users: {entitlements.users.used} / {entitlements.users.limit ?? '∞'}
                        {entitlements.users.extra ? ` (incl. ${entitlements.users.extra} extra)` : ''}
                      </span>
                      {isCompanyAdmin && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="bg-[#1D4F6D] text-white hover:bg-[#153a50]"
                            onClick={() => {
                              const plan = displayedPlans.find((p) => p.id === subscriptionStatus.plan?.id);
                              if (plan) {
                                setSelectedPlan(plan);
                                setInterval((subscriptionStatus.planInterval as 'monthly' | 'yearly') || 'monthly');
                                setConfigMode('change');
                                setConfigOpen(true);
                              }
                            }}
                          >
                            Manage modules & users
                          </Button>
                          <Button size="sm" variant="outline" onClick={handleRenew} disabled={renewing}>
                            Renew
                          </Button>
                          <Button size="sm" variant="outline" onClick={handleCancel} disabled={cancelling}>
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {actionMessage && (
              <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">{actionMessage}</div>
            )}

            {isCompanyAdmin && subscriptionStatus && !subscriptionStatus.isActive && subscriptionStatus.plan && (
              <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <span className="text-sm font-medium text-amber-800">
                  Your subscription is inactive. Renew to restore access — your data is safe.
                </span>
                <Button size="sm" onClick={handleRenew} disabled={renewing}>Renew now</Button>
              </div>
            )}

            {displayedPlans.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[260px] rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center shadow-sm">
                <CreditCard className="h-10 w-10 text-gray-300 mb-3" />
                <h3 className="text-base font-bold text-gray-900">No Subscription Plans Available</h3>
                <p className="text-sm text-gray-500 mt-1 max-w-sm">There are currently no active subscription plans configured.</p>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {displayedPlans.map((plan, index) => {
                  const isCurrentPlan = Boolean(
                    subscriptionStatus?.isActive &&
                    (subscriptionStatus?.plan?.id === plan.id ||
                      subscriptionStatus?.plan?.name?.trim().toLowerCase() === plan.name.trim().toLowerCase())
                  );

                  return (
                    <Card
                      key={plan.id}
                      className={
                        isCurrentPlan
                          ? "relative overflow-hidden rounded-[24px] border-2 border-emerald-500 bg-white p-6 shadow-md transition-all duration-200 flex flex-col justify-between"
                          : isDashboardView
                          ? "relative overflow-hidden rounded-[24px] border border-gray-100 bg-white p-6 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between"
                          : "relative overflow-hidden rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_18px_60px_-18px_rgba(15,23,42,0.18)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_90px_-20px_rgba(15,23,42,0.26)] flex flex-col justify-between"
                      }
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${isCurrentPlan ? 'bg-emerald-100 text-emerald-700' : 'bg-[#1D4F6D]/10 text-[#1D4F6D]'}`}>
                              {index === 0 ? <ShieldCheck className="h-5 w-5" /> : index === 1 ? <Rocket className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-2xl font-black tracking-tight text-gray-900">{plan.name}</h3>
                                {isCurrentPlan && (
                                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                                    Current
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400">Monthly billing</p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-6">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-4xl font-black tracking-tight text-gray-900">${plan.priceMonthly}</span>
                            <span className="text-sm font-semibold text-gray-500">/ month</span>
                          </div>
                          <p className="mt-1.5 text-xs font-medium text-gray-500">
                            Yearly: <span className="font-bold text-gray-900">${plan.priceYearly ?? 0}</span>
                          </p>
                        </div>

                        <div className="mt-6 space-y-2.5 rounded-2xl bg-gray-50/70 p-4">
                          {featureText(plan).map((feature) => (
                            <div key={feature} className="flex items-start gap-2.5 text-xs font-medium text-gray-700">
                              <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                                <Check className="h-3 w-3" />
                              </div>
                              <span>{feature}</span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs font-semibold text-gray-500">
                          <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5">
                            <div className="text-[10px] uppercase tracking-[0.16em] text-gray-400">Companies</div>
                            <div className="mt-1 text-base font-black text-gray-900">
                              {plan.maxCompanies === null || plan.maxCompanies === undefined ? '∞' : plan.maxCompanies}
                            </div>
                          </div>
                          <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5">
                            <div className="text-[10px] uppercase tracking-[0.16em] text-gray-400">Projects</div>
                            <div className="mt-1 text-base font-black text-gray-900">
                              {plan.maxProjects === null || plan.maxProjects === undefined ? '∞' : plan.maxProjects}
                            </div>
                          </div>
                          <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5">
                            <div className="text-[10px] uppercase tracking-[0.16em] text-gray-400">Users</div>
                            <div className="mt-1 text-base font-black text-gray-900">
                              {plan.maxUsers === null || plan.maxUsers === undefined ? '∞' : plan.maxUsers}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 pt-2">
                        {isCurrentPlan ? (
                          <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2.5 text-center text-xs font-bold text-emerald-700">
                            Current Plan
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-3">
                            <Button
                              className="h-11 rounded-xl bg-[#1D4F6D] text-white hover:bg-[#153a50] font-semibold text-xs shadow-sm transition-all"
                              disabled={hasActiveSubscription && !isCompanyAdmin}
                              onClick={() => openBuyModal(plan, 'monthly')}
                            >
                              {hasActiveSubscription ? 'Switch (Monthly)' : 'Buy Monthly'}
                            </Button>
                            <Button
                              variant="outline"
                              className="h-11 rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50 font-semibold text-xs transition-all"
                              disabled={hasActiveSubscription && !isCompanyAdmin}
                              onClick={() => openBuyModal(plan, 'yearly')}
                            >
                              {hasActiveSubscription ? 'Switch (Yearly)' : 'Buy Yearly'}
                            </Button>
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <PackageConfigurator
        isOpen={configOpen}
        onClose={() => setConfigOpen(false)}
        plan={selectedPlan}
        modules={modules}
        initialInterval={interval}
        mode={configMode}
        initialModules={
          selection?.plan.id === selectedPlan?.id
            ? selection?.moduleKeys
            : configMode === 'change'
              ? entitlements?.modules
              : []
        }
        initialExtraUsers={
          selection?.plan.id === selectedPlan?.id
            ? selection?.extraUsers
            : configMode === 'change'
              ? entitlements?.users.extra ?? 0
              : 0
        }
        usersInUse={entitlements?.users.used}
        onContinue={(next) => {
          setSelection(next);
          setInterval(next.interval);
          setConfigOpen(false);
          setBuyOpen(true);
        }}
        onChanged={() => {
          setActionMessage('Subscription updated.');
          refreshAll();
        }}
      />

      <StripePaymentModal
        isOpen={buyOpen}
        onClose={() => setBuyOpen(false)}
        plan={selectedPlan}
        interval={interval}
        moduleKeys={selection?.moduleKeys}
        extraUsers={selection?.extraUsers}
        total={selection?.quote?.total ?? null}
        email={authUser?.email || email}
        onSuccess={() => {
          refreshAll();
        }}
      />
    </div>
  );
}
