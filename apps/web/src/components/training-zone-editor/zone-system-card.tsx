import {
  useGetAthleteSettingsQuery,
  useUpdateAthleteSettingsMutation,
} from '@/api/athlete';
import {
  useCreateMetricMutation,
  useGetLatestMetricsQuery,
} from '@/api/metric';
import { trainingZoneKeys } from '@/api/training-zone/training-zone.keys';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { m } from '@/paraglide/messages';
import client from '@/utils/axios';
import { cn } from '@/utils/shadcn';
import {
  SettingsPanel,
  SettingsRow,
  SettingsSection,
} from '@/views/dashboard/settings-view/settings-section';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useState } from 'react';
import { toast } from 'sonner';

import { METRIC_TYPE, type ZoneSystem } from '@openathlete/shared';

const chip = (active: boolean) =>
  cn(
    'min-h-11 rounded-full border px-4 text-sm font-medium transition-colors md:min-h-9',
    active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:text-foreground',
  );

/**
 * Coggan or ESIE for an athlete, and their PMA (ESIE fork). With ESIE, a new
 * PMA or maximal heart rate rewrites the zones I1-I7 at once: the coach
 * enters the result of a test here.
 */
export function ZoneSystemCard({ athleteId }: { athleteId: number }) {
  const queryClient = useQueryClient();
  const { data: settings } = useGetAthleteSettingsQuery(athleteId);
  const updateSettings = useUpdateAthleteSettingsMutation(athleteId);
  const { data: metrics } = useGetLatestMetricsQuery(athleteId);
  const createMetric = useCreateMetricMutation();
  const [pma, setPma] = useState('');
  const [testDate, setTestDate] = useState(() =>
    format(new Date(), 'yyyy-MM-dd'),
  );
  const system: ZoneSystem =
    settings?.zoneSystem === 'esie' ? 'esie' : 'coggan';
  const latestPma = metrics?.[METRIC_TYPE.PMA_CYCLING];
  const latestHrMax = metrics?.[METRIC_TYPE.HR_MAX];

  /** The background job does it too: this shows the zones at once */
  const recalculate = async () => {
    await client.post(`/athlete/${athleteId}/esie-zones/recalculate`);
    await queryClient.invalidateQueries({
      queryKey: [trainingZoneKeys.getAllForAthlete, athleteId],
    });
  };

  const choose = (next: ZoneSystem) =>
    updateSettings.mutate(
      { zoneSystem: next },
      {
        onSuccess: async () => {
          if (next === 'esie') await recalculate();
          toast.success(m.zone_system_saved());
        },
        onError: () => toast.error(m.zone_system_failed()),
      },
    );

  const pmaValue = Number(pma.replace(',', '.'));
  const savePma = () =>
    createMetric.mutate(
      {
        athleteId,
        body: {
          type: METRIC_TYPE.PMA_CYCLING,
          value: Math.round(pmaValue),
          date: new Date(`${testDate}T00:00:00.000Z`),
        },
      },
      {
        onSuccess: async () => {
          setPma('');
          await recalculate();
          toast.success(m.zone_system_pma_saved());
        },
        onError: () => toast.error(m.zone_system_failed()),
      },
    );

  return (
    <SettingsSection
      title={m.zone_system_title()}
      description={m.zone_system_description()}
    >
      <SettingsPanel>
        <SettingsRow title={m.zone_system_label()}>
          <div className="flex gap-2" role="group" data-zone-system>
            {(['coggan', 'esie'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={system === item}
                disabled={updateSettings.isPending}
                className={chip(system === item)}
                onClick={() => item !== system && choose(item)}
              >
                {item === 'esie'
                  ? m.zone_system_esie()
                  : m.zone_system_coggan()}
              </button>
            ))}
          </div>
        </SettingsRow>
        {system === 'esie' && (
          <>
            <SettingsRow
              title={m.zone_system_references()}
              description={m.zone_system_references_hint()}
            >
              <div className="text-sm tabular-nums" data-esie-references>
                <div>
                  {m.metric_pma_cycling()} :{' '}
                  {latestPma
                    ? `${Math.round(latestPma.value)} W (${format(new Date(latestPma.date), 'dd/MM/yyyy')})`
                    : '—'}
                </div>
                <div>
                  {m.zones_threshold_hr_max_label()} :{' '}
                  {latestHrMax ? `${Math.round(latestHrMax.value)}` : '—'}
                </div>
              </div>
            </SettingsRow>
            <SettingsRow
              title={m.zone_system_new_pma()}
              description={m.zone_system_new_pma_hint()}
              stacked
            >
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="esie-pma">
                    {m.zones_threshold_pma_label()}
                  </Label>
                  <Input
                    id="esie-pma"
                    inputMode="numeric"
                    className="w-32"
                    value={pma}
                    onChange={(e) => setPma(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="esie-pma-date">
                    {m.zone_system_test_date()}
                  </Label>
                  <Input
                    id="esie-pma-date"
                    type="date"
                    className="w-40"
                    value={testDate}
                    max={format(new Date(), 'yyyy-MM-dd')}
                    onChange={(e) => setTestDate(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  disabled={!(pmaValue > 0) || !testDate}
                  isLoading={createMetric.isPending}
                  onClick={savePma}
                >
                  {m.zone_system_save_pma()}
                </Button>
              </div>
            </SettingsRow>
          </>
        )}
      </SettingsPanel>
    </SettingsSection>
  );
}
