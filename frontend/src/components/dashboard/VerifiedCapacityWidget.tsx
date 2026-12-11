import { useEffect, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { ShieldCheck } from 'lucide-react';
import { apiGet } from '../../lib/apiClient';

interface PublicStats {
    nodes_online?: number;
    nodes_heartbeat?: number;
    nodes_unroutable?: number;
}

/**
 * Routable capacity, not a dollar estimate. The previous widget multiplied an
 * assumed task duration by an assumed AWS hourly rate and presented the result
 * as measured savings, which the platform has no data to support.
 */
export default function VerifiedCapacityWidget() {
    const { t } = useTranslation('common');
    const [stats, setStats] = useState<PublicStats | null>(null);

    useEffect(() => {
        apiGet<PublicStats>('/stats/public')
            .then(setStats)
            .catch(() => setStats(null));
    }, []);

    const online = stats?.nodes_online;
    const heartbeat = stats?.nodes_heartbeat;

    return (
        <div className="glass-card p-6 relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-linear-to-br from-amber-500/10 to-transparent rounded-full blur-2xl group-hover:opacity-100 opacity-50 transition-opacity" />

            <div className="relative z-10 flex flex-col justify-between h-full">
                <div>
                    <h3 className="text-sm font-medium text-gray-400 mb-1 flex items-center gap-2">
                        <ShieldCheck size={14} className="text-[#D4AF37]" />
                        {t('verified_capacity', 'Verified capacity')}
                    </h3>
                    <p className="text-xs text-gray-500 mb-3">
                        {t('verified_capacity_hint', 'A public URL plus a fresh signed endpoint proof')}
                    </p>

                    <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-white tracking-tight">
                            {typeof online === 'number' ? online : '-'}
                        </span>
                        <span className="text-gray-400 text-sm">
                            {t('routable_nodes', 'routable nodes')}
                        </span>
                    </div>
                </div>

                <div className="mt-4 pt-4 border-t border-white/5">
                    <div className="text-xs text-gray-400 flex justify-between">
                        <span>{t('heartbeat_nodes', 'Heartbeat nodes')}</span>
                        <span className="text-gray-300">{typeof heartbeat === 'number' ? heartbeat : '-'}</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-2">
                        {t('capacity_note', 'Heartbeat alone does not make a node reachable; the difference stays out of routing.')}
                    </div>
                </div>
            </div>
        </div>
    );
}
