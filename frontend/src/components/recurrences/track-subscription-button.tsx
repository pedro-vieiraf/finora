import { useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { Pressable } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { layout, radius, space } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';
import { useFeedback } from '@/contexts/feedback-context';
import { ApiError } from '@/services/api';
import { trackSubscription, type SubscriptionCharge } from '@/services/tracked-subscriptions-api';

export function TrackSubscriptionButton({ charge, description }: {
  charge: SubscriptionCharge;
  description: string;
}) {
  const { showToast } = useFeedback();
  const { colors } = useAppTheme();
  const [status, setStatus] = useState<'idle' | 'saving' | 'tracked'>('idle');

  async function save() {
    if (status !== 'idle') return;
    setStatus('saving');
    try {
      await trackSubscription(charge);
      setStatus('tracked');
      showToast({ variant: 'success', title: 'Adicionado aos fixos', message: description });
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Não foi possível adicionar aos fixos',
        message: error instanceof ApiError && error.status === 404
          ? 'Esta cobrança não está disponível. Atualize a lista e tente novamente.'
          : 'Tente novamente.',
      });
      setStatus('idle');
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={status === 'tracked'
        ? `${description} está nos fixos`
        : `Adicionar ${description} aos fixos`}
      accessibilityState={{ busy: status === 'saving', disabled: status !== 'idle' }}
      disabled={status !== 'idle'}
      onPress={() => void save()}
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: layout.touchTarget - 4,
        paddingHorizontal: space.md,
        borderRadius: radius.md,
        backgroundColor: colors.primarySoft,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <SymbolView
        name={status === 'tracked'
          ? { ios: 'checkmark', android: 'check', web: 'check' }
          : { ios: 'repeat', android: 'repeat', web: 'repeat' }}
        size={16}
        tintColor={colors.primary}
      />
      <AppText variant="labelStrong" tone="primary">
        {status === 'saving' ? 'Salvando…'
          : status === 'tracked' ? 'Está nos fixos' : 'Adicionar aos fixos'}
      </AppText>
    </Pressable>
  );
}
