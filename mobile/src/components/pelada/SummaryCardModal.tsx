// Previa do card do dia (imagem) com botao para mandar no WhatsApp ou baixar
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Image, ActivityIndicator, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { DaySummary } from '../../utils/daySummary';
import { renderSummaryImage, shareOrDownloadImage } from '../../utils/summaryCard';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { showMessage } from '../../utils/alerts';

interface Props {
  visible: boolean;
  summary: DaySummary | null;
  shareText: string;
  onClose: () => void;
}

function canShareFiles(): boolean {
  try {
    const nav: any = navigator;
    if (!nav?.canShare || typeof File === 'undefined') return false;
    return nav.canShare({ files: [new File([new Blob(['x'])], 'a.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export function SummaryCardModal({ visible, summary, shareText, onClose }: Props) {
  const [image, setImage] = useState<{ dataUrl: string; blob: Blob | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEscapeKey(visible, onClose);

  useEffect(() => {
    if (!visible || !summary) return;
    let active = true;
    setImage(null);
    renderSummaryImage(summary)
      .then((img) => active && setImage(img))
      .catch(() => {
        if (active) {
          showMessage('Card do dia', 'Não foi possível gerar a imagem neste navegador.');
          closeRef.current();
        }
      });
    return () => {
      active = false;
    };
  }, [visible, summary]);

  const share = canShareFiles();

  async function handleShare() {
    if (!image || !summary) return;
    setBusy(true);
    try {
      const slug = summary.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const result = await shareOrDownloadImage(image.blob, image.dataUrl, `infut-${slug || 'resumo'}.png`, shareText);
      if (result === 'downloaded') {
        showMessage('Imagem salva', 'O card foi baixado. Agora é só anexar no grupo do WhatsApp.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.headRow}>
            <Text style={styles.title}>Card do dia</Text>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.preview}>
            {image ? (
              <Image source={{ uri: image.dataUrl }} style={styles.image} resizeMode="contain" accessibilityLabel="Prévia do card do dia" />
            ) : (
              <ActivityIndicator color={colors.primary} />
            )}
          </View>
          <TouchableOpacity
            style={[styles.primary, (!image || busy) && { opacity: 0.6 }]}
            disabled={!image || busy}
            onPress={handleShare}
            accessibilityRole="button"
          >
            <Ionicons name={share ? 'logo-whatsapp' : 'download-outline'} size={18} color={colors.textInverse} />
            <Text style={styles.primaryText}>{share ? 'Mandar no grupo' : 'Baixar imagem'}</Text>
          </TouchableOpacity>
          <Text style={styles.hint}>
            {share ? 'Escolha o WhatsApp e o grupo da pelada.' : 'Depois de baixar, anexe a imagem no grupo do WhatsApp.'}
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
    sheet: {
      width: '100%',
      maxWidth: 440,
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm + 4,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    preview: {
      width: '100%',
      aspectRatio: 1080 / 1920,
      maxHeight: 520,
      alignSelf: 'center',
      borderRadius: borderRadius.md,
      overflow: 'hidden',
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    image: { width: '100%', height: '100%' },
    primary: {
      minHeight: 48,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md },
    hint: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, textAlign: 'center' },
  })
);
