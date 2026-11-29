import { View } from 'react-native';

import { StatBlock } from '@/components/ui/StatBlock';
import { bodyMassIndex } from '@/domain/profile/profile-rules';
import type { Profile } from '@/domain/types/profile';
import { formatDecimal } from '@/lib/format';

/** Weight, height and BMI in three open columns. */
export function BodyStatsGrid({ profile }: { profile: Pick<Profile, 'weightKg' | 'heightCm'> }) {
  const bmi = bodyMassIndex(profile.weightKg, profile.heightCm);
  const weight =
    profile.weightKg === null
      ? '--'
      : formatDecimal(profile.weightKg, Number.isInteger(profile.weightKg) ? 0 : 1);

  return (
    <View className="flex-row">
      <View className="flex-1">
        <StatBlock size="medium" align="left" label="Peso" value={weight} unit="kg" />
      </View>
      <View className="flex-1">
        <StatBlock
          size="medium"
          align="left"
          label="Altura"
          value={profile.heightCm === null ? '--' : String(profile.heightCm)}
          unit="cm"
        />
      </View>
      <View className="flex-1">
        <StatBlock size="medium" align="left" label="IMC" value={formatDecimal(bmi)} />
      </View>
    </View>
  );
}
