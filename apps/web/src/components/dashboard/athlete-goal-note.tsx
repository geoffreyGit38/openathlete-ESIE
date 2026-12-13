import { useAthleteInfo } from '@/hooks/use-athlete-info';
import { m } from '@/paraglide/messages';
import { Target } from 'lucide-react';

/** The goal a coached athlete wrote in their own words, above their calendar */
export function AthleteGoalNote({ athleteId }: { athleteId: number }) {
  const { athlete, isCurrentUser } = useAthleteInfo({ athleteId });
  const goal = athlete?.user?.trainingGoalText;
  if (isCurrentUser || !goal) return null;
  return (
    <p
      className="text-muted-foreground mb-2 flex items-start gap-2 px-4 text-sm md:px-0"
      data-testid="athlete-goal-note"
    >
      <Target className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <span className="text-foreground font-medium">
          {m.athlete_goal_note_label()}
        </span>{' '}
        {goal}
      </span>
    </p>
  );
}
