import { useGetMyAthleteQuery } from '@/api/athlete';
import { LoadingScreen } from '@/components/loading-screen';
import { TrainingZoneEditor } from '@/components/training-zone-editor';
import { ZoneSystemCard } from '@/components/training-zone-editor/zone-system-card';

export function TrainingZonesTab() {
  const { data: athlete, isLoading: athleteLoading } = useGetMyAthleteQuery();
  const athleteId = athlete?.athleteId;

  if (athleteLoading || !athlete || !athleteId) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <ZoneSystemCard athleteId={athleteId} />
      <TrainingZoneEditor athleteId={athleteId} showHeading={false} />
    </div>
  );
}
