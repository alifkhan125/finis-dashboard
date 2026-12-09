import { useEffect, useMemo, useState } from 'react';
import { Plus, Edit, Trash2, DollarSign, RefreshCw } from 'lucide-react';
import { Card } from '@/shared/components/ui/Card';
import { Button } from '@/shared/components/ui/Button';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Badge } from '@/shared/components/ui/Badge';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { useAppSelector } from '@/store/hooks';
import { selectAuthToken, selectAuthUser } from '@/store/authSlice';
import { PublicSubscriptionPlansPage } from './PublicSubscriptionPlansPage';
import { useGetAllModulesQuery, useUpdateModuleMutation } from '@/store/subscriptionApi';
import { useToast } from '@/context/ToastContext';
import { MODULE_LABELS, PACKAGE_TYPE_LABELS, type ModuleKey } from '@/shared/subscription/modules';
import {
  createPlan,
  deletePlan,
  getPlans,
  updatePlan,
  type SubscriptionPlanApi,
} from '../services/subscriptionApi';

const PACKAGE_DEFAULT_COUNT: Record<string, number | null> = {
  single: 1,
  bundle_3: 3,
  bundle_5: 5,
  full: null,
  custom: null,
};

function describePackage(plan: SubscriptionPlanApi) {
  const type = plan.packageType ?? 'full';
  if (type === 'full') return 'All modules';
  const keys = (plan.moduleKeys ?? []) as ModuleKey[];
  if (plan.moduleSelection === 'fixed') {
    return keys.map((k) => MODULE_LABELS[k] ?? k).join(', ');
  }
  if (type === 'custom') return 'Customer picks modules (priced per module)';
  return `Customer picks any ${plan.moduleCount ?? PACKAGE_DEFAULT_COUNT[type]}${
    keys.length ? ` of: ${keys.map((k) => MODULE_LABELS[k] ?? k).join(', ')}` : ' modules'
  }`;
}

function normalizeFeatureList(plan: SubscriptionPlanApi) {
  return [
    plan.hasGeofencing ? 'Geofencing' : null,
    plan.hasAdvancedReporting ? 'Advanced reporting' : null,
    plan.hasCustomReporting ? 'Custom reporting' : null,
    plan.hasWhiteLabel ? 'White label' : null,
    plan.supportLevel ? `Support: ${plan.supportLevel}` : null,
  ].filter(Boolean) as string[];
}

type PlanFormState = {
  name: string;
  priceMonthly: string;
  priceYearly: string;
  maxCompanies: string;
  maxProjects: string;
  maxUsers: string;
  supportLevel: string;
  hasGeofencing: boolean;
  hasAdvancedReporting: boolean;
  hasCustomReporting: boolean;
  hasWhiteLabel: boolean;
  isActive: boolean;
  visibility: 'public' | 'private';
  packageType: 'single' | 'bundle_3' | 'bundle_5' | 'full' | 'custom';
  moduleSelection: 'fixed' | 'customer_choice';
  moduleKeys: ModuleKey[];
  extraUserPriceMonthly: string;
  extraUserPriceYearly: string;
};

type PlanVisibility = PlanFormState['visibility'];

const initialForm: PlanFormState = {
  name: '',
  priceMonthly: '0',
  priceYearly: '0',
  maxCompanies: '',
  maxProjects: '',
  maxUsers: '',
  supportLevel: 'standard',
  hasGeofencing: false,
  hasAdvancedReporting: false,
  hasCustomReporting: false,
  hasWhiteLabel: false,
  isActive: true,
  visibility: 'public',
  packageType: 'full',
  moduleSelection: 'customer_choice',
  moduleKeys: [],
  extraUserPriceMonthly: '',
  extraUserPriceYearly: '',
};

export function SubscriptionPlansPage() {
  const token = useAppSelector(selectAuthToken);
  const authUser = useAppSelector(selectAuthUser);
  const isSuperAdmin = authUser?.role === 'super_admin';

  const [plans, setPlans] = useState<SubscriptionPlanApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanApi | null>(null);
  const [form, setForm] = useState<PlanFormState>(initialForm);
  const [activeTab, setActiveTab] = useState<PlanVisibility>('public');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const { toast } = useToast();
  const showError = (message: string) => {
    // Long server messages (e.g. database errors) are trimmed for the UI.
    const short = message.length > 240 ? `${message.slice(0, 240)}…` : message;
    setFormError(short);
    toast.error('Unable to save plan', short);
  };
  const { data: catalogModules = [] } = useGetAllModulesQuery(undefined, { skip: !isSuperAdmin });
  const [updateModule] = useUpdateModuleMutation();
  // Per-module prices edited inside the plan form (single / custom packages).
  const [modulePrices, setModulePrices] = useState<Record<string, { monthly: string; yearly: string }>>({});
  useEffect(() => {
    if (!formOpen) return;
    setModulePrices(
      Object.fromEntries(
        catalogModules.map((m) => [
          m.key,
          { monthly: String(m.priceMonthly ?? 0), yearly: m.priceYearly == null ? '' : String(m.priceYearly) },
        ]),
      ),
    );
  }, [formOpen, catalogModules]);
  const perModulePricing = form.packageType === 'single' || form.packageType === 'custom';

  const loadPlans = async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    try {
      const response = await getPlans(token || undefined);
      setPlans(response.data.plans);
    } catch (error) {
      toast.error('Unable to load plans', error instanceof Error ? error.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      void loadPlans();
    }
  }, [token, isSuperAdmin]);

  const stats = useMemo(() => {
    const active = plans.filter((p) => p.isActive).length;
    const average = plans.length
      ? Math.round(plans.reduce((sum, p) => sum + (p.priceMonthly || 0), 0) / plans.length)
      : 0;
    return { total: plans.length, active, average };
  }, [plans]);

  const planCounts = useMemo(
    () => ({
      public: plans.filter((plan) => (plan.visibility ?? 'public') === 'public').length,
      private: plans.filter((plan) => plan.visibility === 'private').length,
    }),
    [plans],
  );

  const visiblePlans = useMemo(
    () => plans.filter((plan) => (plan.visibility ?? 'public') === activeTab),
    [activeTab, plans],
  );

  if (!isSuperAdmin) {
    return <PublicSubscriptionPlansPage isDashboardView={true} />;
  }

  const openCreate = () => {
    setEditingPlan(null);
    setFormError('');
    setForm(initialForm);
    setFormOpen(true);
  };

  const openEdit = (plan: SubscriptionPlanApi) => {
    setEditingPlan(plan);
    setFormError('');
    setForm({
      name: plan.name,
      priceMonthly: String(plan.priceMonthly ?? 0),
      priceYearly: String(plan.priceYearly ?? 0),
      maxCompanies: plan.maxCompanies === null || plan.maxCompanies === undefined ? '' : String(plan.maxCompanies),
      maxProjects: plan.maxProjects === null || plan.maxProjects === undefined ? '' : String(plan.maxProjects),
      supportLevel: plan.supportLevel ?? 'standard',
      hasGeofencing: Boolean(plan.hasGeofencing),
      hasAdvancedReporting: Boolean(plan.hasAdvancedReporting),
      hasCustomReporting: Boolean(plan.hasCustomReporting),
      hasWhiteLabel: Boolean(plan.hasWhiteLabel),
      isActive: Boolean(plan.isActive),
      visibility: plan.visibility ?? 'public',
      packageType: plan.packageType ?? 'full',
      moduleSelection: plan.moduleSelection ?? 'customer_choice',
      moduleKeys: (plan.moduleKeys ?? []) as ModuleKey[],
      maxUsers:
        plan.includedUsers != null
          ? String(plan.includedUsers)
          : plan.maxUsers == null
            ? ''
            : String(plan.maxUsers),
      extraUserPriceMonthly: plan.extraUserPriceMonthly == null ? '' : String(plan.extraUserPriceMonthly),
      extraUserPriceYearly: plan.extraUserPriceYearly == null ? '' : String(plan.extraUserPriceYearly),
    });
    setFormOpen(true);
  };

  const submitForm = async () => {
    const payload = {
      name: form.name.trim(),
      priceMonthly: Number(form.priceMonthly || 0),
      priceYearly: form.priceYearly === '' ? undefined : Number(form.priceYearly || 0),
      maxCompanies: form.maxCompanies === '' ? undefined : Number(form.maxCompanies),
      maxProjects: form.maxProjects === '' ? undefined : Number(form.maxProjects),
      maxUsers: form.maxUsers === '' ? undefined : Number(form.maxUsers),
      hasGeofencing: form.hasGeofencing,
      hasAdvancedReporting: form.hasAdvancedReporting,
      hasCustomReporting: form.hasCustomReporting,
      hasWhiteLabel: form.hasWhiteLabel,
      supportLevel: form.supportLevel.trim() || undefined,
      isActive: form.isActive,
      visibility: form.visibility,
      packageType: form.packageType,
      moduleSelection: form.packageType === 'full' ? 'fixed' : form.packageType === 'custom' ? 'customer_choice' : form.moduleSelection,
      moduleKeys: form.packageType === 'full' ? [] : form.moduleKeys,
      includedUsers: form.maxUsers === '' ? undefined : Number(form.maxUsers),
      extraUserPriceMonthly: form.extraUserPriceMonthly === '' ? undefined : Number(form.extraUserPriceMonthly),
      extraUserPriceYearly: form.extraUserPriceYearly === '' ? undefined : Number(form.extraUserPriceYearly),
    };

    const requiredCount = PACKAGE_DEFAULT_COUNT[form.packageType];
    if (
      requiredCount &&
      form.moduleSelection === 'fixed' &&
      form.moduleKeys.length !== requiredCount
    ) {
      showError(`Select exactly ${requiredCount} module(s) for this package.`);
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      // Save changed module prices first (they price single / custom packages).
      if (perModulePricing) {
        for (const m of catalogModules) {
          const edit = modulePrices[m.key];
          if (!edit) continue;
          const monthly = Number(edit.monthly || 0);
          const yearly = edit.yearly === '' ? null : Number(edit.yearly);
          if (monthly !== m.priceMonthly || yearly !== (m.priceYearly ?? null)) {
            await updateModule({ id: m.id, priceMonthly: monthly, priceYearly: yearly }).unwrap();
          }
        }
      }
      if (editingPlan) {
        await updatePlan(editingPlan.id, payload, token || undefined);
      } else {
        await createPlan(payload, token || undefined);
      }
      setFormOpen(false);
      setEditingPlan(null);
      setForm(initialForm);
      toast.success(editingPlan ? 'Plan updated' : 'Plan created');
      await loadPlans();
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Unable to save subscription plan');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this plan?')) return;
    try {
      await deletePlan(id, token || undefined);
      toast.success('Plan deleted');
      await loadPlans();
    } catch (error) {
      toast.error('Unable to delete plan', error instanceof Error ? error.message : 'Request failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription Center"
        description="Manage subscription tiers, pricing, and package performance"
        icon={DollarSign}
      >
        <Button variant="outline" onClick={loadPlans}>
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4 mr-2" />
          Create Plan
        </Button>
      </PageHeader>


      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6">
          <div className="text-sm text-gray-600">Total Plans</div>
          <div className="text-3xl font-bold text-gray-900 mt-2">{stats.total}</div>
        </Card>
        <Card className="p-6">
          <div className="text-sm text-gray-600">Active Plans</div>
          <div className="text-3xl font-bold text-green-600 mt-2">{stats.active}</div>
        </Card>
        <Card className="p-6">
          <div className="text-sm text-gray-600">Average Monthly Price</div>
          <div className="text-3xl font-bold text-purple-600 mt-2">${stats.average}</div>
        </Card>
      </div>

      <div
        role="tablist"
        aria-label="Subscription plan visibility"
        className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1"
      >
        {(['public', 'private'] as const).map((visibility) => {
          const isActive = activeTab === visibility;
          const label = visibility === 'public' ? 'Public' : 'Private';

          return (
            <button
              key={visibility}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(visibility)}
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {label}
              <span
                className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'bg-gray-200 text-gray-600'
                }`}
              >
                {planCounts[visibility]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {loading ? (
          <div className="text-sm text-gray-500">Loading plans...</div>
        ) : visiblePlans.length === 0 ? (
          <Card className="p-8 text-center md:col-span-2 xl:col-span-3">
            <div className="text-base font-semibold text-gray-900">
              No {activeTab} plans yet
            </div>
            <div className="mt-1 text-sm text-gray-500">
              Create a plan or change an existing plan's visibility to see it here.
            </div>
          </Card>
        ) : (
          visiblePlans.map((plan) => (
            <Card key={plan.id} className={`p-6 ${!plan.isActive ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-2xl font-bold">{plan.name}</h3>
                <Badge className={plan.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                  {plan.isActive ? 'Active' : 'Inactive'}
                </Badge>
                <Badge className={plan.visibility === 'private' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}>
                  {plan.visibility === 'private' ? 'Private' : 'Public'}
                </Badge>
              </div>
              <div className="mb-6">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold">${plan.priceMonthly}</span>
                  <span className="text-gray-600">/ monthly</span>
                </div>
                <div className="text-sm text-gray-500 mt-1">
                  Yearly: ${plan.priceYearly ?? 0}
                </div>
              </div>
              <div className="mb-4 rounded-lg bg-gray-50 p-3 text-sm">
                <div className="font-semibold text-gray-900">
                  {PACKAGE_TYPE_LABELS[plan.packageType ?? 'full'] ?? plan.packageType}
                </div>
                <div className="mt-1 text-gray-600">{describePackage(plan)}</div>
                {plan.extraUserPriceMonthly != null && (
                  <div className="mt-1 text-gray-500">
                    Extra user: ${plan.extraUserPriceMonthly}/mo
                    {plan.extraUserPriceYearly != null ? ` · $${plan.extraUserPriceYearly}/yr` : ''}
                  </div>
                )}
              </div>
              <div className="space-y-2 mb-6 text-sm">
                {normalizeFeatureList(plan).length > 0 ? (
                  normalizeFeatureList(plan).map((feature) => (
                    <div key={feature} className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                      <span>{feature}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-gray-400">No extra features configured</div>
                )}
              </div>
              <div className="border-t pt-4 mb-6 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Companies:</span>
                  <span className="font-semibold">
                    {plan.maxCompanies === null || plan.maxCompanies === undefined ? 'Unlimited' : plan.maxCompanies}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Projects:</span>
                  <span className="font-semibold">
                    {plan.maxProjects === null || plan.maxProjects === undefined ? 'Unlimited' : plan.maxProjects}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Users:</span>
                  <span className="font-semibold">
                    {plan.maxUsers === null || plan.maxUsers === undefined ? 'Unlimited' : plan.maxUsers}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => openEdit(plan)}>
                  <Edit className="w-4 h-4 mr-2" />
                  Edit
                </Button>
                <Button variant="outline" onClick={() => handleDelete(plan.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingPlan ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
        maxWidth="2xl"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {formError && <div className="md:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
          <div className="space-y-2 md:col-span-2">
            <label className="text-sm font-medium text-gray-700">Plan Name</label>
            <Input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Visibility *</label>
            <select
              required
              value={form.visibility}
              onChange={(e) => setForm((prev) => ({ ...prev, visibility: e.target.value as 'public' | 'private' }))}
              className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm"
            >
              <option value="public">Public </option>
              <option value="private">Private </option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">{perModulePricing ? 'Base fee / month (added to module prices)' : 'Monthly Price'}</label>
            <Input type="number" value={form.priceMonthly} onChange={(e) => setForm((prev) => ({ ...prev, priceMonthly: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">{perModulePricing ? 'Base fee / year' : 'Yearly Price'}</label>
            <Input type="number" value={form.priceYearly} onChange={(e) => setForm((prev) => ({ ...prev, priceYearly: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Max Companies</label>
            <Input type="number" value={form.maxCompanies} onChange={(e) => setForm((prev) => ({ ...prev, maxCompanies: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Max Projects</label>
            <Input type="number" value={form.maxProjects} onChange={(e) => setForm((prev) => ({ ...prev, maxProjects: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Included Users</label>
            <Input type="number" value={form.maxUsers} onChange={(e) => setForm((prev) => ({ ...prev, maxUsers: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Extra User Price (monthly)</label>
            <Input type="number" placeholder="Not offered" value={form.extraUserPriceMonthly} onChange={(e) => setForm((prev) => ({ ...prev, extraUserPriceMonthly: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Extra User Price (yearly)</label>
            <Input type="number" placeholder="Monthly × 12" value={form.extraUserPriceYearly} onChange={(e) => setForm((prev) => ({ ...prev, extraUserPriceYearly: e.target.value }))} />
          </div>

          <div className="md:col-span-2 rounded-xl border border-gray-200 p-4 space-y-3">
            <div className="text-sm font-semibold text-gray-900">Modules in this package</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Package Type</label>
                <select
                  value={form.packageType}
                  onChange={(e) => setForm((prev) => ({ ...prev, packageType: e.target.value as PlanFormState['packageType'] }))}
                  className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm"
                >
                  {Object.entries(PACKAGE_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              {form.packageType !== 'full' && form.packageType !== 'custom' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Who chooses the modules?</label>
                  <select
                    value={form.moduleSelection}
                    onChange={(e) => setForm((prev) => ({ ...prev, moduleSelection: e.target.value as PlanFormState['moduleSelection'] }))}
                    className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm"
                  >
                    <option value="customer_choice">Customer picks at checkout</option>
                    <option value="fixed">Fixed by admin</option>
                  </select>
                </div>
              )}
            </div>
            {form.packageType === 'full' ? (
              <p className="text-sm text-gray-500">Includes every active module, including modules added in the future.</p>
            ) : (
              <>
                <p className="text-sm text-gray-500">
                  {form.packageType === 'custom'
                    ? 'Customer pays for each module they pick (module prices from the Modules page). Optionally restrict which modules can be picked.'
                    : form.moduleSelection === 'fixed'
                      ? `Select exactly ${PACKAGE_DEFAULT_COUNT[form.packageType]} module(s).`
                      : 'Optionally restrict which modules the customer can pick (leave empty to allow any).'}
                </p>
                {perModulePricing && (
                  <p className="text-xs font-medium text-blue-700">
                    Set each module's price below. Monthly × 12 is used when the yearly price is empty.
                  </p>
                )}
                <div className={`grid gap-2 ${perModulePricing ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
                  {catalogModules.map((m) => {
                    const checked = form.moduleKeys.includes(m.key);
                    const price = modulePrices[m.key] ?? { monthly: '0', yearly: '' };
                    return (
                      <div key={m.key} className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm ${m.isActive ? 'border-gray-100' : 'border-gray-100 opacity-50'}`}>
                        <label className="flex flex-1 min-w-[160px] items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                moduleKeys: e.target.checked
                                  ? [...prev.moduleKeys, m.key]
                                  : prev.moduleKeys.filter((k) => k !== m.key),
                              }))
                            }
                          />
                          <span>{m.name}</span>
                        </label>
                        {perModulePricing && (
                          <>
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-gray-500">$/mo</span>
                              <Input
                                type="number"
                                min={0}
                                className="h-8 w-24"
                                value={price.monthly}
                                onChange={(e) =>
                                  setModulePrices((prev) => ({ ...prev, [m.key]: { ...price, monthly: e.target.value } }))
                                }
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-gray-500">$/yr</span>
                              <Input
                                type="number"
                                min={0}
                                className="h-8 w-24"
                                placeholder="×12"
                                value={price.yearly}
                                onChange={(e) =>
                                  setModulePrices((prev) => ({ ...prev, [m.key]: { ...price, yearly: e.target.value } }))
                                }
                              />
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Support Level</label>
            <Input value={form.supportLevel} onChange={(e) => setForm((prev) => ({ ...prev, supportLevel: e.target.value }))} />
          </div>
          <label className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
            <input type="checkbox" checked={form.hasGeofencing} onChange={(e) => setForm((prev) => ({ ...prev, hasGeofencing: e.target.checked }))} />
            <span className="text-sm font-medium">Geofencing</span>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
            <input type="checkbox" checked={form.hasAdvancedReporting} onChange={(e) => setForm((prev) => ({ ...prev, hasAdvancedReporting: e.target.checked }))} />
            <span className="text-sm font-medium">Advanced Reporting</span>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
            <input type="checkbox" checked={form.hasCustomReporting} onChange={(e) => setForm((prev) => ({ ...prev, hasCustomReporting: e.target.checked }))} />
            <span className="text-sm font-medium">Custom Reporting</span>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
            <input type="checkbox" checked={form.hasWhiteLabel} onChange={(e) => setForm((prev) => ({ ...prev, hasWhiteLabel: e.target.checked }))} />
            <span className="text-sm font-medium">White Label</span>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-gray-100 p-3 md:col-span-2">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))} />
            <span className="text-sm font-medium">Active</span>
          </label>
        </div>
        {formError && (
          <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button onClick={submitForm} disabled={isSaving}>{isSaving ? 'Saving...' : editingPlan ? 'Save Changes' : 'Create Plan'}</Button>
        </div>
      </Modal>
    </div>
  );
}
