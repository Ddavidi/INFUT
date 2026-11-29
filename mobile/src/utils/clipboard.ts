// Copia texto: area de transferencia na web, folha de compartilhamento no celular
import { Platform, Share } from 'react-native';
import { showMessage } from './alerts';

export async function copyText(text: string, title: string, successMessage: string) {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      showMessage(title, successMessage);
      return;
    } catch {
      // cai para o compartilhamento abaixo
    }
  }
  try {
    await Share.share({ message: text });
  } catch {
    showMessage(title, text);
  }
}

export function copyPixKey(pixKey: string) {
  return copyText(pixKey, 'Pix copiado!', `Chave Pix: ${pixKey}`);
}

/** Copia o Pix copia e cola (com valor); cole no app do banco em "Pix copia e cola" */
export function copyPixPayload(payload: string) {
  return copyText(
    payload,
    'Pix copia e cola copiado!',
    'Abra o app do seu banco, escolha "Pix copia e cola" e cole. O valor já vai preenchido.'
  );
}
