import { YStack, styled } from 'tamagui'

/**
 * Basic surface used for list items (news, trainings, players).
 * Exported as SgCard because `tamagui` already exports a `Card`.
 *
 * Note: the v6 Tamagui config only allows shorthands (`p`, `bg`, `rounded`…)
 * and token values are written without `$` (`'4'`, `'background'`).
 */
export const SgCard = styled(YStack, {
  name: 'SgCard',
  bg: 'background',
  borderColor: 'border-color',
  borderWidth: 1,
  rounded: 'sm',
  p: '4',
  gap: '2',
})
