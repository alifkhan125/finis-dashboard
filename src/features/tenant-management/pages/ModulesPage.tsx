import { useState } from 'react';
import { Boxes, Edit, RefreshCw } from 'lucide-react';
import { Card } from '@/shared/components/ui/Card';
import { Button } from '@/shared/components/ui/Button';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Badge } from '@/shared/components/ui/Badge';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { Switch } from '@/shared/components/ui/Switch';
import { useAppSelector } from '@/store/hooks';
import { selectAuthUser } from '@/store/authSlice';
import {
    type CatalogModule,
    useGetAllModulesQuery,
    useSetModuleStatusMutation,
    useUpdateModuleMutation,
} from '@/store/subscriptionApi';
import { Navigate } from 'react-router-dom';

type FormState = {
    name: string;
    description: string;
    priceMonthly: string;
    priceYearly: string;
    sortOrder: string;
};

/** Super Admin: module catalog (name, description, pricing, active status). */
export function ModulesPage() {
    const user = useAppSelector(selectAuthUser);
    const isSuperAdmin = user?.role === 'super_admin';
    const { data: modules = [], isLoading, refetch } = useGetAllModulesQuery(undefined, { skip: !isSuperAdmin });
    const [updateModule, { isLoading: saving }] = useUpdateModuleMutation();
    const [setStatus] = useSetModuleStatusMutation();
    const [editing, setEditing] = useState<CatalogModule | null>(null);
    const [form, setForm] = useState<FormState | null>(null);
    const [error, setError] = useState('');

    if (!isSuperAdmin) return <Navigate to="/" replace />;

    const openEdit = (m: CatalogModule) => {
        setEditing(m);
        setError('');
        setForm({
            name: m.name,
            description: m.description ?? '',
            priceMonthly: String(m.priceMonthly ?? 0),
            priceYearly: m.priceYearly == null ? '' : String(m.priceYearly),
            sortOrder: String(m.sortOrder ?? 0),
        });
    };

    const save = async () => {
        if (!editing || !form) return;
        setError('');
        try {
            await updateModule({
                id: editing.id,
                name: form.name.trim(),
                description: form.description.trim(),
                priceMonthly: Number(form.priceMonthly || 0),
                priceYearly: form.priceYearly === '' ? null : Number(form.priceYearly),
                sortOrder: Number(form.sortOrder || 0),
            }).unwrap();
            setEditing(null);
        } catch (e: any) {
            setError(e?.data?.message ?? 'Unable to save module');
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Module Catalog"
                description="Modules customers can subscribe to. Prices apply to single-module and custom packages."
                icon={Boxes}
            >
                <Button variant="outline" onClick={() => refetch()}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                </Button>
            </PageHeader>

            {isLoading ? (
                <div className="text-sm text-gray-500">Loading modules...</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {modules.map((m) => (
                        <Card key={m.id} className={`p-6 ${m.isActive ? '' : 'opacity-60'}`}>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-900">{m.name}</h3>
                                    <code className="text-xs text-gray-400">{m.key}</code>
                                </div>
                                <Switch
                                    checked={m.isActive}
                                    onCheckedChange={(checked) => void setStatus({ id: m.id, isActive: checked })}
                                    aria-label={`Toggle ${m.name}`}
                                />
                            </div>
                            <p className="mt-3 min-h-[40px] text-sm text-gray-600">{m.description || '—'}</p>
                            <div className="mt-4 flex items-baseline gap-2">
                                <span className="text-2xl font-bold">${m.priceMonthly}</span>
                                <span className="text-sm text-gray-500">/ month</span>
                                <span className="ml-auto text-sm text-gray-500">
                                    ${m.priceYearly ?? m.priceMonthly * 12} / year
                                </span>
                            </div>
                            <div className="mt-4 flex items-center gap-2 text-xs">
                                <Badge className="bg-blue-50 text-blue-700">{m.tenantCount ?? 0} companies</Badge>
                                <Badge className="bg-gray-100 text-gray-700">{m.planCount ?? 0} packages</Badge>
                                {!m.isActive && <Badge className="bg-gray-100 text-gray-700">Inactive</Badge>}
                            </div>
                            <Button variant="outline" className="mt-4 w-full" onClick={() => openEdit(m)}>
                                <Edit className="w-4 h-4 mr-2" />
                                Edit
                            </Button>
                        </Card>
                    ))}
                </div>
            )}

            <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? 'module'}`} maxWidth="lg">
                {form && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {error && <div className="md:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
                        <div className="space-y-2 md:col-span-2">
                            <label className="text-sm font-medium text-gray-700">Name</label>
                            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                        </div>
                        <div className="space-y-2 md:col-span-2">
                            <label className="text-sm font-medium text-gray-700">Description</label>
                            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700">Monthly price</label>
                            <Input type="number" min={0} value={form.priceMonthly} onChange={(e) => setForm({ ...form, priceMonthly: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700">Yearly price</label>
                            <Input type="number" min={0} placeholder="Monthly × 12" value={form.priceYearly} onChange={(e) => setForm({ ...form, priceYearly: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700">Display order</label>
                            <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
                        </div>
                        <p className="md:col-span-2 text-xs text-gray-500">
                            New prices apply to new purchases and plan changes. Existing subscriptions keep their price until they change.
                        </p>
                    </div>
                )}
                <div className="mt-6 flex justify-end gap-3">
                    <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                    <Button onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
                </div>
            </Modal>
        </div>
    );
}
