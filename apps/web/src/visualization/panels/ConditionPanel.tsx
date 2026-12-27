import { motion } from 'motion/react';
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { ConditionCardView, PlaybackSpeed } from '../types/execution.types';
import { scaleDurationSeconds } from '../core/AnimationEngine';

/**
 * Live condition evaluation panel displaying symbolic expression, evaluated operands,
 * TRUE / FALSE indicator with icon + border, and control-flow explanation.
 */
export function ConditionPanel({
  conditions,
  speed,
  reducedMotion,
}: {
  conditions: ConditionCardView[];
  speed: PlaybackSpeed;
  reducedMotion: boolean;
}) {
  const dur = scaleDurationSeconds('comparisonHighlight', speed, reducedMotion);

  if (conditions.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card/70 px-3 py-2 text-xs text-muted-foreground">
        <HelpCircle className="h-3.5 w-3.5 shrink-0" />
        <span>No loop or branch condition evaluated yet.</span>
      </div>
    );
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {conditions.map((cond) => {
        const cardStyle = cond.result
          ? cond.isCurrentStep
            ? 'border-2 border-emerald-500 bg-emerald-500/10'
            : 'border border-emerald-500/40 bg-card'
          : cond.isCurrentStep
            ? 'border-2 border-rose-500 bg-rose-500/10'
            : 'border border-rose-500/40 bg-card';

        return (
          <motion.div
            key={cond.id}
            layout={!reducedMotion}
            animate={cond.isCurrentStep && !reducedMotion ? { scale: [1, 1.015, 1] } : { scale: 1 }}
            transition={{ duration: dur }}
            className={`rounded-lg p-2.5 text-xs ${cardStyle}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">{cond.scopeLabel}</span>
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  cond.result
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                {cond.result ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <XCircle className="h-3 w-3" />
                )}
                {cond.result ? 'TRUE' : 'FALSE'}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between font-mono text-[11px]">
              <span className="text-muted-foreground">{cond.expression}</span>
              <span className="font-bold text-foreground">{cond.evaluatedExpression}</span>
            </div>

            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              {cond.explanation}
            </p>
          </motion.div>
        );
      })}
    </div>
  );
}
