import { Button, styled } from 'tamagui'

/**
 * The one main action of a view: club-yellow fill with black text (16.4:1).
 * Use plain `Button variant="outlined"` for secondary actions.
 */
export const PrimaryButton = styled(Button, {
  name: 'PrimaryButton',
  bg: 'club-yellow hover:club-yellow-press press:club-yellow-press',
  color: 'club-black',
  borderWidth: 0,
  rounded: 'sm',
  fontWeight: '700',
})
