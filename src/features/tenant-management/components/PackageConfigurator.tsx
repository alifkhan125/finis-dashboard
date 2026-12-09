import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Minus, Plus } from 'lucide-react';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import {
    type ChangePreview,
    type PackageQuote,
    useApplyChangeMutation,
    usePreviewChangeMutation,
    useQuoteMutation,
} from '@/store/subscriptionApi';
import { MODULE_LABELS, type ModuleKey } from '@/shared/subscription/modules';
import type { PublicModuleApi, SubscriptionPlanApi } from '../services/subscriptionApi';

const PACKAGE_COUNT: Record<string, number | null> = {
    single: 1,
    bundle_3: 3,
    bundle_5: 5,
    full: null,
    custom: null,
};

export type PackageSelection = {
    plan: SubscriptionPlanApi;
    interval: 'monthly' | 'yearly';
    moduleKeys: ModuleKey[];
    extraUsers: number;
    quote: PackageQuote | null;
};

interface Props {
    isOpen: boolean;
    onClose: () => void;
    plan: SubscriptionPlanApi | null;
    modules: PublicModuleApi[];
    initialInterval: 'monthly' | 'yearly';
    /** 'purchase' → continue to payment; 'change' → upgrade/downgrade the active subscription. */
    mode: 'purchase' | 'change';
    initialModules?: ModuleKey[];
    initialExtraUsers?: number;
    usersInUse?: number;
    onContinue?: (selection: PackageSelection) => void;
    onChanged?: () => void;
}

const money = (n: number | null | undefined) =>
    `$${(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Lets the customer pick modules + extra users for a package and shows the live price. */
export function PackageConfigurator({
    isOpen,
    onClose,
    plan,
    modules,
    initialInterval,
    mode,
    initialModules = [],
    initialExtraUsers = 0,
    usersInUse,
    onContinue,
    onChanged,
}: Props) {
    const [interval, setIntervalValue] = useState<'monthly' | 'yearly'>(initialInterval);
    const [selected, setSelected] = useState<ModuleKey[]>([]);
    const [extraUsers, setExtraUsers] = useState(0);
    const [error, setError] = useState('');
    const [quote, setQuote] = useState<PackageQuote | null>(null);
    const [preview, setPreview] = useState<ChangePreview | null>(null);

    const [requestQuote, { isLoading: quoting }] = useQuoteMutation();
    const [requestPreview, { isLoading: previewing }] = usePreviewChangeMutation();
    const [applyChange, { isLoading: applying }] = useApplyChangeMutation();

    const packageType = plan?.packageType ?? 'full';
    const choosable = packageType !== 'full' && plan?.moduleSelection !== 'fixed';
    const requiredCount = PACKAGE_COUNT[packageType];
    const allowedModules = useMemo(() => {
        const pool = plan?.moduleKeys ?? [];
        return modules.filter((m) => !pool.length || pool.includes(m.key));
    }, [modules, plan]);
    const offersExtraUsers = plan?.extraUserPriceMonthly != null;

    useEffect(() => {
        if (!isOpen || !plan) return;
        setIntervalValue(initialInterval);
        const allowed = new Set(allowedModules.map((m) => m.key));
        const start = initialModules.filter((k) => allowed.has(k));
        setSelected(requiredCount ? start.slice(0, requiredCount) : start);
        setExtraUsers(initialExtraUsers);
        setError('');
        setQuote(null);
        setPreview(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, plan?.id]);

    const selectionComplete =
        !choosable || (requiredCount ? selected.length === requiredCount : selected.length > 0);

    // Live price / change preview whenever the selection is complete.
    useEffect(() => {
        if (!isOpen || !plan || !selectionComplete) {
            setQuote(null);
            setPreview(null);
            return;
        }
        const body = {
            planId: plan.id,
            interval,
            moduleKeys: choosable ? selected : undefined,
            extraUsers,
        };
        const t = setTimeout(async () => {
            setError('');
            try {
                if (mode === 'change') {
                    const p = await requestPreview(body).unwrap();
                    setPreview(p);
                    setQuote(p.target);
                } else {
                    setQuote(await requestQuote(body).unwrap());
                }
            } catch (e: any) {
                setQuote(null);
                setPreview(null);
                setError(e?.data?.message ?? 'Unable to price this selection');
            }
        }, 250);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, plan?.id, interval, selected.join(','), extraUsers, selectionComplete, mode]);

    if (!plan) return null;

    const toggle = (key: ModuleKey) => {
        setSelected((prev) => {
            if (prev.includes(key)) return prev.filter((k) => k !== key);
            if (requiredCount && prev.length >= requiredCount) {
                return requiredCount === 1 ? [key] : prev;
            }
            return [...prev, key];
        });
    };

    const submit = async () => {
        if (!selectionComplete || !quote) return;
        if (mode === 'purchase') {
            onContinue?.({ plan, interval, moduleKeys: quote.moduleKeys, extraUsers, quote });
            return;
        }
        try {
            await applyChange({
                planId: plan.id,
                interval,
                moduleKeys: choosable ? selected : undefined,
                extraUsers,
            }).unwrap();
            onChanged?.();
            onClose();
        } catch (e: any) {
            setError(e?.data?.message ?? 'Unable to update the subscription');
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`${mode === 'change' ? 'Change to' : 'Configure'} ${plan.name}`} maxWidth="2xl">
            <div className="space-y-5">
                <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1">
                    {(['monthly', 'yearly'] as const).map((v) => (
                        <button
                            key={v}
                            type="button"
                            onClick={() => setIntervalValue(v)}
                            className={`rounded-lg px-4 py-2 text-sm font-semibold ${interval === v ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}
                        >
                            {v === 'monthly' ? 'Monthly' : 'Yearly'}
                        </button>
                    ))}
                </div>

                <div>
                    <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-gray-900">Modules</h4>
                        {choosable && requiredCount && (
                            <span className="text-xs font-medium text-gray-500">
                                {selected.length} / {requiredCount} selected
                            </span>
                        )}
                    </div>
                    {choosable && (
                        <p className="mb-2 text-xs font-medium text-blue-700">
                            {requiredCount === 1
                                ? 'This package includes 1 module — choose the one you need. For more modules, pick a multi-module package.'
                                : requiredCount
                                  ? `Choose exactly ${requiredCount} modules.`
                                  : 'Choose as many modules as you need — you pay for each one.'}
                        </p>
                    )}
                    {!choosable ? (
                        <div className="flex flex-wrap gap-2">
                            {(packageType === 'full' ? modules.map((m) => m.key) : (plan.moduleKeys as ModuleKey[] ?? [])).map((k) => (
                                <span key={k} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                                    <Check className="h-3 w-3" /> {MODULE_LABELS[k as ModuleKey] ?? k}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {allowedModules.map((m) => {
                                const isOn = selected.includes(m.key as ModuleKey);
                                const disabled = !isOn && Boolean(requiredCount && requiredCount > 1 && selected.length >= requiredCount);
                                return (
                                    <button
                                        key={m.key}
                                        type="button"
                                        disabled={disabled}
                                        onClick={() => toggle(m.key as ModuleKey)}
                                        className={`rounded-xl border p-3 text-left transition ${isOn ? 'border-[#1D4F6D] bg-[#1D4F6D]/5' : 'border-gray-200 hover:border-gray-300'} ${disabled ? 'opacity-40' : ''}`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-semibold text-gray-900">{m.name}</span>
                                            {isOn && <Check className="h-4 w-4 text-[#1D4F6D]" />}
                                        </div>
                                        {m.description && <p className="mt-1 text-xs text-gray-500">{m.description}</p>}
                                        {(packageType === 'single' || packageType === 'custom') && (
                                            <p className="mt-1 text-xs font-semibold text-gray-700">
                                                {money(interval === 'yearly' ? m.priceYearly ?? m.priceMonthly * 12 : m.priceMonthly)}
                                                /{interval === 'yearly' ? 'yr' : 'mo'}
                                            </p>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {offersExtraUsers && (
                    <div className="flex items-center justify-between rounded-xl border border-gray-200 p-3">
                        <div>
                            <div className="text-sm font-semibold text-gray-900">Additional users</div>
                            <div className="text-xs text-gray-500">
                                {plan.includedUsers ?? plan.maxUsers ?? '∞'} included
                                {usersInUse != null ? ` · ${usersInUse} in use` : ''}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" size="icon" onClick={() => setExtraUsers((n) => Math.max(0, n - 1))}>
                                <Minus className="h-4 w-4" />
                            </Button>
                            <input
                                type="number"
                                min={0}
                                value={extraUsers}
                                onChange={(e) => setExtraUsers(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                                className="h-10 w-16 rounded-md border border-gray-300 text-center text-sm"
                            />
                            <Button type="button" variant="outline" size="icon" onClick={() => setExtraUsers((n) => n + 1)}>
                                <Plus className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                )}

                {error && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                <div className="rounded-xl bg-gray-50 p-4 text-sm">
                    {!selectionComplete ? (
                        <p className="text-gray-500">
                            Select {requiredCount ? `${requiredCount} module${requiredCount > 1 ? 's' : ''}` : 'at least one module'} to see the price.
                        </p>
                    ) : quoting || previewing || !quote ? (
                        <p className="text-gray-500">Calculating price…</p>
                    ) : (
                        <div className="space-y-1.5">
                            {quote.lines.map((l, i) => (
                                <div key={i} className="flex justify-between text-gray-700">
                                    <span>
                                        {l.label}
                                        {l.quantity > 1 ? ` × ${l.quantity}` : ''}
                                    </span>
                                    <span>{money(l.amount)}</span>
                                </div>
                            ))}
                            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-gray-900">
                                <span>Total</span>
                                <span>
                                    {money(quote.total)} / {interval === 'yearly' ? 'year' : 'month'}
                                </span>
                            </div>
                            {quote.userLimit != null && (
                                <div className="text-xs text-gray-500">User limit: {quote.userLimit}</div>
                            )}
                            {preview && (
                                <div className="mt-2 rounded-lg bg-white p-3 text-xs text-gray-600">
                                    {preview.timing === 'immediate' ? (
                                        <>Upgrade applies now. Due today (prorated): <b>{money(preview.dueNow)}</b>.</>
                                    ) : (
                                        <>
                                            Downgrade: new price starts at your next renewal
                                            {preview.effectiveAt ? ` (${new Date(preview.effectiveAt).toLocaleDateString()})` : ''}.
                                        </>
                                    )}
                                    {preview.removedModules.length > 0 && (
                                        <div className="mt-1">
                                            These modules will be switched off now:{' '}
                                            {preview.removedModules.map((k) => MODULE_LABELS[k]).join(', ')}. Your data is kept and returns if you add them again.
                                        </div>
                                    )}
                                    {preview.addedModules.length > 0 && (
                                        <div className="mt-1">
                                            Added: {preview.addedModules.map((k) => MODULE_LABELS[k]).join(', ')}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-3">
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={submit} disabled={!selectionComplete || !quote || applying}>
                        {mode === 'change' ? (applying ? 'Updating…' : 'Confirm change') : 'Continue to payment'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
