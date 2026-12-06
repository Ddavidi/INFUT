// Opcoes do organizador para mudar a situacao de alguem na lista da pelada
import { ActionSheetItem } from '../ui/ActionSheet';
import { PeladaPlayer, PlayerStatus } from '../../types';

export type ListStatusChoice = { status: PlayerStatus; isGoalkeeper?: boolean };

export function buildListStatusItems(
  player: PeladaPlayer,
  onSelect: (choice: ListStatusChoice) => void
): ActionSheetItem[] {
  const isLine = player.status === 'CONFIRMED' && !player.isGoalkeeper;
  const isGk = player.status === 'CONFIRMED' && player.isGoalkeeper;
  const items: (ActionSheetItem & { hide?: boolean })[] = [
    {
      key: 'line',
      label: 'Confirmar na linha',
      description: 'Entra na lista mesmo com as vagas cheias',
      icon: 'checkmark-circle-outline',
      hide: isLine,
      onPress: () => onSelect({ status: 'CONFIRMED', isGoalkeeper: false }),
    },
    {
      key: 'gk',
      label: 'Confirmar no gol',
      description: 'Goleiro não ocupa vaga de linha',
      icon: 'hand-left-outline',
      hide: isGk,
      onPress: () => onSelect({ status: 'CONFIRMED', isGoalkeeper: true }),
    },
    {
      key: 'wait',
      label: 'Mandar para a lista de espera',
      description: 'Vai para o fim da fila de espera',
      icon: 'time-outline',
      hide: player.status === 'WAITLIST',
      onPress: () => onSelect({ status: 'WAITLIST', isGoalkeeper: false }),
    },
    {
      key: 'declined',
      label: 'Marcar que não vai',
      icon: 'close-circle-outline',
      hide: player.status === 'DECLINED',
      onPress: () => onSelect({ status: 'DECLINED' }),
    },
    {
      key: 'invited',
      label: 'Voltar para sem resposta',
      icon: 'help-circle-outline',
      hide: player.status === 'INVITED',
      onPress: () => onSelect({ status: 'INVITED' }),
    },
  ];
  return items.filter((i) => !i.hide).map(({ hide, ...i }) => i);
}
