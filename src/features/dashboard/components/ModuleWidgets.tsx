import { Briefcase, CalendarClock, Clock, DollarSign, MapPin, Package, ScrollText, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/shared/components/ui/Card';
import { useGetDashboardWidgetsQuery } from '@/store/subscriptionApi';
import type { ModuleKey } from '@/shared/subscription/modules';

const money = (n: number | null | undefined) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n ?? 0);

type WidgetDef = {
    key: string;
    module: ModuleKey;
    title: string;
    icon: typeof Clock;
    path: string;
    lines: (w: any) => Array<[string, string | number]>;
};

const WIDGETS: WidgetDef[] = [
    {
        key: 'attendance', module: 'time_tracking', title: 'Attendance today', icon: Clock, path: '/time-tracking',
        lines: (w) => [['Checked in', w.checkedInToday], ['On site now', w.onSiteNow], ['Late', w.late], ['Hours', w.hoursToday]],
    },
    {
        key: 'scheduling', module: 'scheduling', title: 'Scheduling', icon: CalendarClock, path: '/workforce',
        lines: (w) => [['Schedules', w.schedules], ['Pending leave', w.pendingLeaveRequests ?? 0]],
    },
    {
        key: 'projects', module: 'project_management', title: 'Projects', icon: Briefcase, path: '/projects',
        lines: (w) => [['Active', w.active], ['Completed', w.completed], ['Avg progress', `${w.averageProgress}%`]],
    },
    {
        key: 'payroll', module: 'payroll', title: 'Payroll this month', icon: Wallet, path: '/payroll',
        lines: (w) => [['Runs', w.runsThisMonth], ['Awaiting approval', w.pendingApproval], ['Net pay', money(w.netPayThisMonth)]],
    },
    {
        key: 'inventory', module: 'inventory', title: 'Inventory', icon: Package, path: '/inventory',
        lines: (w) => [['Items', w.items], ['Low stock', w.lowStock]],
    },
    {
        key: 'quotations', module: 'quotation_receipts', title: 'Quotations', icon: ScrollText, path: '/quotes-v2',
        lines: (w) => [['Open', w.open], ['Accepted', w.accepted], ['Pipeline', money(w.pipelineValue)]],
    },
    {
        key: 'financial', module: 'financial_reports', title: 'Financials', icon: DollarSign, path: '/reports',
        lines: (w) => [['Contract value', money(w.contractValue)], ['Received', money(w.received)], ['Outstanding', money(w.outstanding)]],
    },
    {
        key: 'geofencing', module: 'geofencing', title: 'Geofencing', icon: MapPin, path: '/geofencing',
        lines: (w) => [['Open violations', w.openViolations]],
    },
];

/** Unified dashboard: one card per subscribed module (the server omits the rest). */
export function ModuleWidgets() {
    const navigate = useNavigate();
    const { data, isLoading, isError } = useGetDashboardWidgetsQuery();
    if (isLoading || isError || !data) return null;

    const cards = WIDGETS.filter((w) => data.modules.includes(w.module) && data.widgets[w.key]);
    if (!cards.length) return null;

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((w) => {
                const Icon = w.icon;
                const values = data.widgets[w.key];
                return (
                    <Card
                        key={w.key}
                        className="cursor-pointer rounded-3xl border-gray-100 shadow-sm transition hover:shadow-md"
                        onClick={() => navigate(w.path)}
                    >
                        <CardContent className="p-5">
                            <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4F6D]/10 text-[#1D4F6D]">
                                    <Icon className="h-4 w-4" />
                                </div>
                                <h3 className="text-sm font-semibold text-gray-900">{w.title}</h3>
                            </div>
                            <dl className="mt-4 space-y-1.5 text-sm">
                                {w.lines(values).map(([label, value]) => (
                                    <div key={label} className="flex justify-between">
                                        <dt className="text-gray-500">{label}</dt>
                                        <dd className="font-semibold text-gray-900">{value ?? 0}</dd>
                                    </div>
                                ))}
                            </dl>
                        </CardContent>
                    </Card>
                );
            })}
        </div>
    );
}
