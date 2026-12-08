import {
  formatStepGoal,
  formatStepRemaining,
  formatStepSummary,
  formatWorkoutLabel,
  formatStepTarget,
  formatWorkoutDescription,
  formatWorkoutEstimate,
  formatWorkoutStep,
  formatStepTitle,
  spokenStep,
  formatGreeting,
  formatLongDay,
  formatWeekdayInitial,
  formatPaceDiffTrack,
  formatRunStamp,
  formatRest,
  formatDecimal,
  formatMonthYear,
  formatDistanceKm,
  formatDuration,
  formatPace,
  formatRegion,
  formatRelativeDay,
  formatTrainingTime,
  formatRegionIn,
  formatPaceValue,
  formatPaceDelta,
  formatPaceTrack,
  formatRunDate,
  formatShortDistance,
  formatWeightKg,
  spokenCue,
  spokenDuration,
  spokenPace,
  spokenText,
} from '../format';
import { BODY_REGIONS, type BodyRegion, REGION_INFO } from '@/domain/health/body-regions';
import type { RunStep } from '@/domain/run-session/workout-steps';
import { workoutFromTemplate } from '@/domain/training/workout-model';

describe('formatDuration', () => {
  it('formats minutes and seconds under an hour', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(1834)).toBe('30:34');
  });

  it('includes hours when needed', () => {
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('drops fractional seconds', () => {
    expect(formatDuration(59.9)).toBe('00:59');
  });

  it('returns a placeholder for invalid input', () => {
    expect(formatDuration(-1)).toBe('--');
    expect(formatDuration(Number.NaN)).toBe('--');
  });
});

describe('formatPace', () => {
  it(`formats seconds per km in the app's m'ss" style`, () => {
    expect(formatPace(330)).toBe(`5'30" /km`);
    expect(formatPace(305.4)).toBe(`5'05" /km`);
  });

  it('rounds up to the next minute without producing 60 seconds', () => {
    expect(formatPace(359.6)).toBe(`6'00" /km`);
  });

  it('returns a placeholder when pace is unknown', () => {
    expect(formatPace(null)).toBe(`--'-- /km`);
    expect(formatPace(0)).toBe(`--'-- /km`);
    expect(formatPace(Number.POSITIVE_INFINITY)).toBe(`--'-- /km`);
  });
});

describe('formatDistanceKm', () => {
  it('uses a comma as decimal separator', () => {
    expect(formatDistanceKm(5230)).toBe('5,23 km');
  });

  it('truncates instead of rounding up', () => {
    expect(formatDistanceKm(4999)).toBe('4,99 km');
  });

  it('returns a placeholder for invalid input', () => {
    expect(formatDistanceKm(-10)).toBe('-- km');
  });
});

describe('formatPaceValue', () => {
  it('omits the unit (used to prefill inputs)', () => {
    expect(formatPaceValue(330)).toBe('5:30');
    expect(formatPaceValue(null)).toBe('--');
  });
});

describe('formatWeightKg', () => {
  it('uses a comma and at most one decimal', () => {
    expect(formatWeightKg(72.5)).toBe('72,5 kg');
    expect(formatWeightKg(80)).toBe('80 kg');
    expect(formatWeightKg(72.46)).toBe('72,5 kg');
    expect(formatWeightKg(null)).toBe('--');
  });
});

describe('formatRunDate', () => {
  const now = new Date(2026, 10, 25, 20, 0); // 25 Nov 2026, 20:00 local

  it('uses Hoje / Ontem for recent runs', () => {
    expect(formatRunDate(new Date(2026, 10, 25, 9, 5).toISOString(), now)).toBe('Hoje às 09:05');
    expect(formatRunDate(new Date(2026, 10, 24, 18, 30).toISOString(), now)).toBe('Ontem às 18:30');
  });

  it('shows day and month this year, and the year otherwise', () => {
    expect(formatRunDate(new Date(2026, 10, 2, 7, 0).toISOString(), now)).toBe(
      '2 de nov. às 07:00',
    );
    expect(formatRunDate(new Date(2025, 0, 3, 7, 0).toISOString(), now)).toBe('3 de jan. de 2025');
  });

  it('handles invalid input', () => {
    expect(formatRunDate('nope', now)).toBe('--');
  });
});

describe('formatPaceDelta / formatShortDistance', () => {
  it('describes pace differences', () => {
    expect(formatPaceDelta(-15)).toBe('15 s/km mais rápido');
    expect(formatPaceDelta(72)).toBe('1:12 /km mais lento');
  });

  it('switches units at 1 km', () => {
    expect(formatShortDistance(850)).toBe('850 m');
    expect(formatShortDistance(5230)).toBe('5,23 km');
  });
});

describe('formatPaceTrack', () => {
  it('uses the running-watch notation', () => {
    expect(formatPaceTrack(330)).toBe(`5'30"`);
    expect(formatPaceTrack(605)).toBe(`10'05"`);
    expect(formatPaceTrack(null)).toBe("--'--");
  });
});

describe('formatMonthYear / formatDecimal', () => {
  it('formats month and year in pt-BR', () => {
    expect(formatMonthYear(new Date(2026, 10, 3))).toBe('Novembro de 2026');
  });
  it('formats decimals with a comma', () => {
    expect(formatDecimal(22.94)).toBe('22,9');
    expect(formatDecimal(null)).toBe('--');
  });
});

describe('formatRest', () => {
  it('formats rest like a running coach', () => {
    expect(formatRest(45)).toBe('45 s');
    expect(formatRest(90)).toBe('1:30');
    expect(formatRest(120)).toBe('2:00');
  });
});

describe('formatRunStamp / formatPaceDiffTrack', () => {
  const now = new Date(2026, 10, 27, 12);
  it('formats bib-style stamps', () => {
    expect(formatRunStamp(new Date(2026, 10, 27, 7, 2).toISOString(), now)).toBe('HOJE · 07:02');
    expect(formatRunStamp(new Date(2026, 10, 26, 18, 30).toISOString(), now)).toBe('ONTEM · 18:30');
    expect(formatRunStamp(new Date(2026, 10, 22, 6, 45).toISOString(), now)).toBe(
      'DOM 22 NOV · 06:45',
    );
    expect(formatRunStamp(new Date(2025, 0, 3, 7).toISOString(), now)).toBe('3 JAN 2025');
  });
  it('formats lap differences', () => {
    expect(formatPaceDiffTrack(-8)).toBe('−0\'08"');
    expect(formatPaceDiffTrack(65)).toBe('+1\'05"');
    expect(formatPaceDiffTrack(0)).toBe('±0\'00"');
  });
});

describe('spoken text for voice cues', () => {
  it('spells durations and paces out', () => {
    expect(spokenDuration(1520)).toBe('25 minutos e 20 segundos');
    expect(spokenDuration(60)).toBe('1 minuto');
    expect(spokenDuration(45)).toBe('45 segundos');
    expect(spokenDuration(3900)).toBe('1 hora e 5 minutos');
    expect(spokenPace(301)).toBe('5 minutos e 1 segundo por quilômetro');
  });

  it('expands units in step titles', () => {
    expect(spokenText('Tiros de 400 m')).toBe('Tiros de 400 metros');
    expect(spokenText('Tiros de 1 km (VO2máx)')).toBe('Tiros de 1 quilômetro (VO2 máximo)');
    expect(spokenText('Subidas de 60 s')).toBe('Subidas de 60 segundos');
  });

  it('builds the cue sentences', () => {
    expect(spokenCue({ kind: 'lap', km: 3, lapPaceSPerKm: 320, activeTimeS: 960 })).toBe(
      '3 quilômetros. Tempo 16 minutos. Ritmo 5 minutos e 20 segundos por quilômetro.',
    );
    expect(
      spokenCue({ kind: 'step', index: 0, title: 'Aquecimento', minutes: 5, last: false }),
    ).toBe('Aquecimento, 5 minutos.');
    expect(
      spokenCue({ kind: 'step', index: 1, title: 'Tiros de 400 m', minutes: 20, last: false }),
    ).toBe('Agora: Tiros de 400 metros, 20 minutos.');
    expect(spokenCue({ kind: 'workout_done' })).toBe('Treino concluído. Finalize quando quiser.');
  });
});

describe('home header', () => {
  it('formats the long day', () => {
    expect(formatLongDay(new Date(2026, 11, 3))).toBe('quinta-feira, 3 de dezembro');
  });

  it('greets by time of day with the first name', () => {
    expect(formatGreeting(new Date(2026, 11, 3, 7), 'Ana Souza')).toBe('Bom dia, Ana');
    expect(formatGreeting(new Date(2026, 11, 3, 14), '  Ana ')).toBe('Boa tarde, Ana');
    expect(formatGreeting(new Date(2026, 11, 3, 21), null)).toBe('Boa noite');
    expect(formatGreeting(new Date(2026, 11, 3, 2), '')).toBe('Boa noite');
  });

  it('uses one letter per weekday', () => {
    expect(formatWeekdayInitial(new Date(2026, 10, 23))).toBe('S');
    expect(formatWeekdayInitial(new Date(2026, 10, 29))).toBe('D');
  });
});

describe('workout steps', () => {
  const rep = {
    kind: 'work' as const,
    name: 'Tiro',
    rep: { index: 2, count: 6 },
    goal: { type: 'distance' as const, meters: 400 },
    estimateS: 100,
  };
  const recovery = {
    kind: 'recovery' as const,
    name: 'Recuperação',
    how: 'trotando',
    goal: { type: 'time' as const, seconds: 120 },
    estimateS: 120,
  };

  it('titles and summarizes steps', () => {
    expect(formatStepTitle(rep)).toBe('Tiro 2 de 6');
    expect(formatStepSummary(recovery)).toBe('Recuperação · 2 min trotando');
  });

  it('formats goals', () => {
    expect(formatStepGoal({ type: 'distance', meters: 1000 })).toBe('1 km');
    expect(formatStepGoal({ type: 'distance', meters: 1500 })).toBe('1,5 km');
    expect(formatStepGoal({ type: 'time', seconds: 90 })).toBe('1:30');
    expect(formatStepGoal({ type: 'time', seconds: 45 })).toBe('45 s');
    expect(formatStepGoal({ type: 'time', seconds: 840 })).toBe('14 min');
  });

  it('formats what is left as a live number', () => {
    expect(formatStepRemaining({ type: 'time', seconds: 104.2 })).toBe('1:45');
    expect(formatStepRemaining({ type: 'distance', meters: 229.4 })).toBe('230 m');
    expect(formatStepRemaining({ type: 'distance', meters: 1204 })).toBe('1,20 km');
  });

  it('speaks a step', () => {
    expect(spokenStep(rep)).toBe('Tiro 2 de 6. 400 metros.');
    expect(spokenStep(recovery)).toBe('Recuperação. 2 minutos, trotando.');
  });
});

describe('formatWorkoutLabel', () => {
  const work = (count: number, goal: RunStep['goal']): RunStep => ({
    kind: 'work',
    name: 'Tiro',
    rep: { index: 1, count },
    goal,
    estimateS: 90,
  });
  const warmup: RunStep = {
    kind: 'warmup',
    name: 'Aquecimento',
    goal: { type: 'time', seconds: 600 },
    estimateS: 600,
  };

  it('names the repeats', () => {
    expect(formatWorkoutLabel([warmup, work(6, { type: 'distance', meters: 400 })])).toBe(
      '6× 400 m',
    );
    expect(formatWorkoutLabel([work(8, { type: 'time', seconds: 120 })], 'Fartlek')).toBe(
      '8× 2 min',
    );
  });

  it('falls back to the workout title, or nothing', () => {
    expect(formatWorkoutLabel([warmup], 'Rodagem leve')).toBe('Rodagem leve');
    expect(formatWorkoutLabel(undefined, '  ')).toBeNull();
    expect(formatWorkoutLabel(undefined)).toBeNull();
  });
});

describe('workout editor formatting', () => {
  const ids = () => {
    let n = 0;
    return () => `id${++n}`;
  };

  it('formats targets, steps and the live estimate', () => {
    expect(formatStepTarget({ type: 'pace', secPerKm: 300 })).toBe(`5'00" /km`);
    expect(formatStepTarget({ type: 'effort', level: 7 })).toBe('Esforço 7/10');
    expect(
      formatWorkoutStep({
        id: 's',
        kind: 'warmup',
        duration: { type: 'time', seconds: 600 },
        target: { type: 'effort', level: 3 },
      }),
    ).toBe('Aquecimento · 10 min · Esforço 3/10');
    expect(formatWorkoutEstimate({ durationS: 2520, distanceM: 7240 })).toBe('≈ 42 min · 7,2 km');
    expect(formatWorkoutEstimate({ durationS: 5400, distanceM: 15000 })).toBe('≈ 1 h 30 · 15,0 km');
  });

  it('describes a workout from its steps', () => {
    expect(formatWorkoutDescription(workoutFromTemplate('intervals', ids()))).toBe(
      'Aqueça 10 min, depois faça 6 tiros de 400 m em esforço 8/10 com 2 min de recuperação e desaqueça 10 min.',
    );
    expect(formatWorkoutDescription(workoutFromTemplate('long', ids()))).toBe(
      'Corra 60 min em esforço 4/10.',
    );
    expect(
      formatWorkoutDescription({
        id: 'w',
        title: 'Blocos',
        sessionType: null,
        nodes: [
          {
            id: 'r',
            kind: 'repeat',
            count: 3,
            steps: [
              { id: 'a', kind: 'run', duration: { type: 'distance', meters: 1000 } },
              { id: 'b', kind: 'recovery', duration: { type: 'time', seconds: 90 } },
            ],
          },
        ],
      }),
    ).toBe('Repita 3 vezes: corra 1 km e recupere 1:30.');
  });
});

describe('formatRegion', () => {
  // Every region, on its right side when bilateral: "em" + article must agree with the noun.
  const EXPECTED_IN: Record<BodyRegion, string> = {
    neck: 'no pescoço',
    trapezius: 'no trapézio',
    shoulder: 'no ombro direito',
    upper_back: 'na parte superior das costas',
    chest: 'no peito',
    biceps: 'no bíceps direito',
    triceps: 'no tríceps direito',
    elbow: 'no cotovelo direito',
    forearm: 'no antebraço direito',
    wrist: 'no punho e na mão direitos',
    lower_back: 'na lombar',
    abdomen: 'no abdômen',
    obliques: 'no oblíquo direito',
    hip: 'no quadril direito',
    glute: 'no glúteo direito',
    groin: 'na virilha e nos adutores',
    quadriceps: 'na coxa direita (frente)',
    hamstring: 'no posterior da coxa direito',
    it_band: 'na banda iliotibial direita',
    knee: 'no joelho direito',
    shin: 'na canela direita',
    calf: 'na panturrilha direita',
    ankle: 'no tornozelo direito',
    achilles: 'no tendão de Aquiles direito',
    foot: 'no pé direito',
  };

  it.each(BODY_REGIONS.map((region) => [region]))('%s takes the right contraction', (region) => {
    const side = REGION_INFO[region].bilateral ? 'right' : 'center';
    expect(formatRegionIn(region, side)).toBe(EXPECTED_IN[region]);
  });

  it('uses the plain article and the left side', () => {
    expect(formatRegion('knee', 'left')).toBe('o joelho esquerdo');
    expect(formatRegion('calf', 'left')).toBe('a panturrilha esquerda');
    expect(formatRegion('hip', 'center')).toBe('o quadril');
    expect(formatRegion('wrist', 'left')).toBe('o punho e a mão esquerdos');
    expect(formatRegion('groin', 'center')).toBe('a virilha e os adutores');
    expect(formatRegionIn('calf', 'left')).toBe('na panturrilha esquerda');
  });
});

describe('formatRelativeDay', () => {
  const today = new Date(2026, 11, 8, 21, 30); // Tuesday evening
  it('says "amanhã" for the next calendar day', () => {
    expect(formatRelativeDay(new Date(2026, 11, 9), today)).toBe('amanhã');
  });
  it('names the weekday otherwise', () => {
    expect(formatRelativeDay(new Date(2026, 11, 10), today)).toBe('quinta');
    expect(formatRelativeDay(new Date(2026, 11, 13), today)).toBe('domingo');
  });
});

describe('formatTrainingTime', () => {
  it('uses minutes under an hour and h + mm above', () => {
    expect(formatTrainingTime(45)).toBe('45 min');
    expect(formatTrainingTime(60)).toBe('1h');
    expect(formatTrainingTime(135)).toBe('2h15');
    expect(formatTrainingTime(125)).toBe('2h05');
  });
});
